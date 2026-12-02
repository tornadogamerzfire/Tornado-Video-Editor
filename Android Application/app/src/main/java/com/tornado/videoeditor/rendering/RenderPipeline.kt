package com.tornado.videoeditor.rendering

import android.app.Activity
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.media.MediaMuxer
import android.net.Uri
import android.util.Log
import android.view.ViewGroup
import android.webkit.WebView
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import kotlin.math.sin

data class VideoLayerInput(
    val uri: String,
    val startUs: Long,
    val durationUs: Long,
)

data class RenderOutcome(
    val success: Boolean,
    val outputPath: String? = null,
    val sizeBytes: Long = 0,
    val width: Int = 0,
    val height: Int = 0,
    val frameRate: Int = 0,
    val durationMs: Long = 0,
    val videoCodec: String? = null,
    val hasAudio: Boolean = false,
    val framesRendered: Int = 0,
    val message: String = "",
)

/**
 * Local, offline MP4 renderer for HyperFrames-style HTML compositions.
 *
 * Pipeline:
 *  1. The composition HTML is loaded into a system WebView (Chromium).
 *  2. Per frame, `window.__seek(t)` is invoked on the main thread, then the
 *     WebView is drawn into a Bitmap (software capture).
 *  3. The Bitmap is posted to a MediaCodec H.264 encoder input Surface.
 *  4. Optional PCM tone audio is encoded with an AAC encoder.
 *  5. MediaMuxer muxes both elementary streams into a local MP4 file.
 *
 * No Node.js, Puppeteer, FFmpeg, or network service is used. This is the
 * "custom Android adapter for HyperFrames compositions" feasibility proof.
 */
class RenderPipeline(private val context: Context) {

    private val tag = "RenderPipeline"
    private val videoBufferInfo = MediaCodec.BufferInfo()
    private val audioBufferInfo = MediaCodec.BufferInfo()

    suspend fun renderHtmlToMp4(
        activity: Activity,
        html: String,
        width: Int,
        height: Int,
        fps: Int,
        durationSec: Double,
        outFile: File,
        withAudio: Boolean = true,
        videoLayers: List<VideoLayerInput> = emptyList(),
        audioTracks: List<AudioMixer.AudioTrackInput> = emptyList(),
        onProgress: (Float) -> Unit = {},
    ): RenderOutcome = withContext(Dispatchers.IO) {
        val result = runCatching {
            val totalFrames = maxOf(1, (durationSec * fps).toInt())
            val frameDurationUs = 1_000_000L / fps

            // ---------- video encoder ----------
            val videoCodec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_VIDEO_AVC)
            val videoFormat = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, width, height).apply {
                setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface)
                setInteger(MediaFormat.KEY_BIT_RATE, 4_000_000)
                setInteger(MediaFormat.KEY_FRAME_RATE, fps)
                setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 1)
                setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, width * height * 4)
            }
            videoCodec.configure(videoFormat, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
            val inputSurface = videoCodec.createInputSurface()
            videoCodec.start()

            // ---------- real audio decode + mix (replaces generated tone) ----------
            val sampleRate = AudioMixer.OUTPUT_SAMPLE_RATE
            val audioChunkSamples = 1024
            val audioChunkUs = audioChunkSamples * 1_000_000L / sampleRate

            val decodedTracks = ArrayList<AudioMixer.Mixer.MixTrackEntry>()
            if (withAudio) {
                for (input in audioTracks) {
                    val decoded = AudioMixer.decode(context, input.uri) ?: continue
                    val resampled = AudioMixer.resampleToOutput(decoded)
                    if (resampled.isNotEmpty()) {
                        decodedTracks.add(
                            AudioMixer.Mixer.MixTrackEntry(
                                samples = resampled,
                                startUs = input.startUs,
                                volume = input.volume,
                                fadeInUs = input.fadeInUs,
                                fadeOutUs = input.fadeOutUs,
                            ),
                        )
                    }
                }
            }
            val mixer = AudioMixer.Mixer(decodedTracks)
            val hasRealAudio = decodedTracks.isNotEmpty()

            val audioCodec = if (hasRealAudio) {
                MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC).apply {
                    val fmt = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, sampleRate, 2).apply {
                        setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
                        setInteger(MediaFormat.KEY_BIT_RATE, 128_000)
                        setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16 * 1024)
                    }
                    configure(fmt, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
                    start()
                }
            } else null

            // ---------- muxer ----------
            val muxer = MediaMuxer(outFile.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
            var videoTrack = -1
            var audioTrack = -1
            var started = false

            fun maybeStartMuxer() {
                if (!started && videoTrack >= 0 && (audioCodec == null || audioTrack >= 0)) {
                    muxer.start()
                    started = true
                }
            }

            var audioPtsUs = 0L

            fun feedAudioChunk(ptsUs: Long) {
                val codec = audioCodec ?: return
                val chunk = mixer.nextChunk(ptsUs)
                val bytes = ByteArray(chunk.size * 2)
                for (i in chunk.indices) {
                    bytes[i * 2] = (chunk[i].toInt() and 0xFF).toByte()
                    bytes[i * 2 + 1] = ((chunk[i].toInt() shr 8) and 0xFF).toByte()
                }
                val idx = codec.dequeueInputBuffer(10_000)
                if (idx >= 0) {
                    val buf = codec.getInputBuffer(idx)!!
                    buf.clear()
                    buf.put(bytes)
                    codec.queueInputBuffer(idx, 0, bytes.size, ptsUs, 0)
                }
            }

            fun drainEncoder(codec: MediaCodec, info: MediaCodec.BufferInfo, trackKind: Int) {
                while (true) {
                    val outIdx = codec.dequeueOutputBuffer(info, 10_000)
                    when {
                        outIdx == MediaCodec.INFO_TRY_AGAIN_LATER -> return
                        outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
                            val t = muxer.addTrack(codec.outputFormat)
                            if (trackKind == 0) videoTrack = t else audioTrack = t
                            maybeStartMuxer()
                        }
                        outIdx >= 0 -> {
                            val outBuf = codec.getOutputBuffer(outIdx) ?: return
                            if (info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG != 0) {
                                info.size = 0
                            }
                            if (info.size > 0 && started) {
                                val dst = if (trackKind == 0) videoTrack else audioTrack
                                if (dst >= 0) {
                                    outBuf.position(info.offset)
                                    outBuf.limit(info.offset + info.size)
                                    muxer.writeSampleData(dst, outBuf, info)
                                }
                            }
                            codec.releaseOutputBuffer(outIdx, false)
                            if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) return
                        }
                    }
                }
            }

            // ---------- native video decode providers (per layer) ----------
            val videoProviders = ArrayList<Pair<VideoFrameProvider, VideoLayerInput>>()
            if (videoLayers.isNotEmpty()) {
                for (layer in videoLayers) {
                    val provider = VideoFrameProvider(context, Uri.parse(layer.uri))
                    if (provider.open() != null) videoProviders.add(provider to layer)
                    else provider.release()
                }
            }

            // ---------- WebView composition rendering ----------
            val webView = withContext(Dispatchers.Main) {
                val wv = WebView(context).apply {
                    settings.javaScriptEnabled = true
                    settings.domStorageEnabled = true
                    setBackgroundColor(Color.BLACK)
                }
                val lp = ViewGroup.LayoutParams(width, height)
                activity.addContentView(wv, lp)
                wv.layout(0, 0, width, height)
                var loaded = false
                wv.webViewClient = object : android.webkit.WebViewClient() {
                    override fun onPageFinished(view: WebView?, url: String?) {
                        loaded = true
                    }
                }
                wv.loadDataWithBaseURL(null, html, "text/html", "utf-8", null)
                repeat(200) {
                    if (loaded) return@repeat
                    Thread.sleep(25)
                }
                Thread.sleep(400) // allow first paint
                wv
            }

            val frameBitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            val captureCanvas = Canvas(frameBitmap)
            var framesRendered = 0

            for (frame in 0 until totalFrames) {
                val t = frame.toDouble() / fps
                val ptsUs = frame * frameDurationUs

                withContext(Dispatchers.Main) {
                    webView.evaluateJavascript("window.__seek($t)", null)
                    Thread.sleep(4)
                    webView.invalidate()
                }

                // 1) draw native video layer(s) for this timestamp (source motion)
                captureCanvas.drawColor(Color.BLACK)
                if (videoProviders.isNotEmpty()) {
                    for ((provider, layer) in videoProviders) {
                        val local = ptsUs - layer.startUs
                        if (local in 0L until layer.durationUs) {
                            val frame = provider.frameAt(local)
                            if (frame != null) {
                                val srcRect = android.graphics.Rect(0, 0, frame.width, frame.height)
                                val dstRect = android.graphics.Rect(0, 0, width, height)
                                captureCanvas.drawBitmap(frame, srcRect, dstRect, null)
                            }
                            break // first active layer wins as background
                        }
                    }
                }
                // 2) draw the WebView composition (text/images/animations) on top
                withContext(Dispatchers.Main) {
                    webView.draw(captureCanvas)
                }

                val surfaceCanvas = inputSurface.lockCanvas(null)
                surfaceCanvas.drawBitmap(frameBitmap, 0f, 0f, null)
                inputSurface.unlockCanvasAndPost(surfaceCanvas)

                drainEncoder(videoCodec, videoBufferInfo, 0)

                if (audioCodec != null) {
                    while (audioPtsUs <= ptsUs + frameDurationUs) {
                        feedAudioChunk(audioPtsUs)
                        drainEncoder(audioCodec, audioBufferInfo, 1)
                        audioPtsUs += audioChunkUs
                    }
                }

                framesRendered++
                onProgress(frame.toFloat() / totalFrames)
            }

            // EOS
            videoCodec.signalEndOfInputStream()
            drainAll(videoCodec, videoBufferInfo, 0)
            if (audioCodec != null) {
                val ai = audioCodec.dequeueInputBuffer(10_000)
                if (ai >= 0) {
                    audioCodec.getInputBuffer(ai)?.clear()
                    audioCodec.queueInputBuffer(ai, 0, 0, audioPtsUs, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                }
                drainAll(audioCodec, audioBufferInfo, 1)
            }

            if (started) {
                muxer.stop()
            }
            muxer.release()
            runCatching { videoCodec.stop() }
            videoCodec.release()
            audioCodec?.let {
                runCatching { it.stop() }
                it.release()
            }
            inputSurface.release()

            withContext(Dispatchers.Main) {
                (webView.parent as? ViewGroup)?.removeView(webView)
            }
            videoProviders.forEach { it.first.release() }

            // ---------- verify output on device ----------
            var durationMs = 0L
            var vCodec: String? = null
            var vWidth = 0
            var vHeight = 0
            var vFps = 0
            var hasAudio = false
            runCatching {
                val r = MediaMetadataRetriever()
                r.setDataSource(outFile.absolutePath)
                durationMs = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLong() ?: 0
                vCodec = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_MIMETYPE)
                vWidth = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toInt() ?: width
                vHeight = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toInt() ?: height
                vFps = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_CAPTURE_FRAMERATE)?.toInt() ?: fps
                hasAudio = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO) == "yes"
                r.release()
            }

            val size = outFile.length()
            RenderOutcome(
                success = started && size > 0,
                outputPath = outFile.absolutePath,
                sizeBytes = size,
                width = vWidth,
                height = vHeight,
                frameRate = vFps,
                durationMs = durationMs,
                videoCodec = vCodec,
                hasAudio = hasAudio,
                framesRendered = framesRendered,
                message = "MP4 written (${framesRendered} frames)",
            )
        }.getOrElse { e ->
            Log.e(tag, "render failed", e)
            RenderOutcome(success = false, message = e.message ?: "render failed")
        }
        result
    }

    private fun drainAll(codec: MediaCodec, info: MediaCodec.BufferInfo, trackKind: Int) {
        var done = false
        var guard = 0
        while (!done && guard < 200) {
            val idx = codec.dequeueOutputBuffer(info, 10_000)
            when {
                idx == MediaCodec.INFO_TRY_AGAIN_LATER -> Thread.sleep(5)
                idx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> Unit
                idx >= 0 -> {
                    if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) done = true
                    codec.releaseOutputBuffer(idx, false)
                }
            }
            guard++
        }
    }
}
