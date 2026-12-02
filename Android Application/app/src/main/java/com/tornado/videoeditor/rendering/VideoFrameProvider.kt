package com.tornado.videoeditor.rendering

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Matrix
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import android.util.Log
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.nio.ByteBuffer

/**
 * Decodes frames from imported video clips on demand using Android platform
 * codecs (MediaExtractor + MediaCodec). One provider per video asset; frames
 * are decoded sequentially and cached only for the current timeline window,
 * so memory stays bounded. Source rotation is applied. This is the native
 * moving-video layer for the final renderer.
 */
class VideoFrameProvider(private val context: Context, private val uri: Uri, private val maxWidth: Int = 1280) {

    private val tag = "VideoFrameProvider"

    data class VideoInfo(
        val durationUs: Long,
        val rotationDegrees: Int,
        val width: Int,
        val height: Int,
    )

    private var extractor: MediaExtractor? = null
    private var codec: MediaCodec? = null
    private var trackIndex = -1
    private var info: VideoInfo? = null
    private var inputFormat: MediaFormat? = null

    // Position tracking for seeking
    private var currentPositionUs = 0L
    private var primed = false

    /** Open the source and query metadata (also used for thumbnails). */
    suspend fun open(): VideoInfo? = withContext(Dispatchers.IO) {
        try {
            val ex = MediaExtractor()
            ex.setDataSource(context, uri, null)
            for (i in 0 until ex.trackCount) {
                val fmt = ex.getTrackFormat(i)
                if (fmt.getString(MediaFormat.KEY_MIME)?.startsWith("video/") == true) {
                    trackIndex = i
                    ex.selectTrack(i)
                    inputFormat = fmt
                    val dur = if (fmt.containsKey(MediaFormat.KEY_DURATION)) fmt.getLong(MediaFormat.KEY_DURATION) else 0L
                    var rot = 0
                    if (fmt.containsKey(MediaFormat.KEY_ROTATION)) rot = fmt.getInteger(MediaFormat.KEY_ROTATION)
                    val w = if (fmt.containsKey(MediaFormat.KEY_WIDTH)) fmt.getInteger(MediaFormat.KEY_WIDTH) else 0
                    val h = if (fmt.containsKey(MediaFormat.KEY_HEIGHT)) fmt.getInteger(MediaFormat.KEY_HEIGHT) else 0
                    val videoInfo = VideoInfo(dur, rot, w, h)
                    info = videoInfo
                    extractor = ex
                    return@withContext videoInfo
                }
            }
            ex.release()
            null
        } catch (e: Exception) {
            Log.w(tag, "open failed: ${e.message}")
            null
        }
    }

    private fun ensureCodec(): Boolean {
        if (codec != null) return true
        val fmt = inputFormat ?: return false
        return try {
            val c = MediaCodec.createDecoderByType(fmt.getString(MediaFormat.KEY_MIME) ?: "video/avc")
            c.configure(fmt, null, null, 0)
            c.start()
            codec = c
            currentPositionUs = 0L
            primed = false
            true
        } catch (e: Exception) {
            Log.w(tag, "codec configure failed: ${e.message}")
            false
        }
    }

    /**
     * Seek to the video's nearest keyframe before the given time then decode
     * forward until we reach it, normalizing rotation. Returns the decoded
     * frame bitmap or null if unavailable.
     */
    suspend fun frameAt(targetUs: Long): Bitmap? = withContext(Dispatchers.IO) {
        val ex = extractor ?: return@withContext null
        val vi = info ?: return@withContext null
        if (!ensureCodec()) return@withContext null

        val dec = codec!!
        // If target moved backwards, restart to a keyframe before target.
        if (targetUs < currentPositionUs - 500_000) {
            releaseCodec()
            if (!ensureCodec()) return@withContext null
        }
        // Seek extractor to a safe point (500ms before target) to land on a keyframe.
        val seekTo = (targetUs - 500_000).coerceAtLeast(0L)
        ex.seekTo(seekTo, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
        currentPositionUs = seekTo

        var result: Bitmap? = null
        val bufferInfo = MediaCodec.BufferInfo()
        var done = false
        var guard = 0

        while (!done && guard < 400) {
            // feed
            val inIdx = dec.dequeueInputBuffer(5_000)
            if (inIdx >= 0) {
                val inputBuf = dec.getInputBuffer(inIdx)!!
                val sampleSize = ex.readSampleData(inputBuf, 0)
                if (sampleSize > 0) {
                    dec.queueInputBuffer(inIdx, 0, sampleSize, ex.sampleTime, ex.sampleFlags)
                    ex.advance()
                } else {
                    dec.queueInputBuffer(inIdx, 0, 0, -1, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                }
            }

            // drain
            val outIdx = dec.dequeueOutputBuffer(bufferInfo, 5_000)
            when {
                outIdx == MediaCodec.INFO_TRY_AGAIN_LATER -> Unit
                outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> Unit
                outIdx >= 0 -> {
                    if (bufferInfo.size > 0 && bufferInfo.presentationTimeUs >= targetUs) {
                        val outBuf = dec.getOutputBuffer(outIdx)!!
                        val bmp = Bitmap.createBitmap(vi.width, vi.height, Bitmap.Config.ARGB_8888)
                        outBuf.position(bufferInfo.offset)
                        outBuf.limit(bufferInfo.offset + bufferInfo.size)
                        bmp.copyPixelsFromBuffer(outBuf)
                        // apply rotation
                        result = if (vi.rotationDegrees != 0) {
                            val m = Matrix().apply { postRotate(vi.rotationDegrees.toFloat()) }
                            Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true)
                        } else bmp
                        done = true
                    }
                    dec.releaseOutputBuffer(outIdx, false)
                    currentPositionUs = bufferInfo.presentationTimeUs
                }
            }
            guard++
        }
        result
    }

    private fun releaseCodec() {
        try { codec?.stop() } catch (_: Exception) {}
        try { codec?.release() } catch (_: Exception) {}
        codec = null
        primed = false
    }

    fun release() {
        releaseCodec()
        try { extractor?.release() } catch (_: Exception) {}
        extractor = null
    }
}
