package com.tornado.videoeditor.rendering

import android.content.Context
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import android.util.Log
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.max
import kotlin.math.min

/**
 * Decodes imported audio (files or audio tracks inside videos) to PCM, then
 * mixes multiple tracks into a single 44.1 kHz stereo stream synchronized to
 * the composition timeline.
 *
 * - Supports per-track timeline placement (startUs).
 * - Supports per-track volume plus automatic short fade-in/out at track edges.
 * - Resamples source audio to 44100 Hz by linear interpolation.
 * - Converts any channel layout to stereo (mono duplicated; >2 downmixed).
 * - Clamps mixed samples to avoid clipping.
 */
object AudioMixer {

    private const val TAG = "AudioMixer"
    const val OUTPUT_SAMPLE_RATE = 44100

    data class AudioTrackInput(
        val uri: String,
        val startUs: Long = 0L,
        val volume: Double = 1.0,
        val fadeInUs: Long = 400_000L,
        val fadeOutUs: Long = 400_000L,
    )

    class DecodedTrack(
        val samples: ShortArray,      // interleaved stereo
        val sampleRate: Int,
        val durationUs: Long,
    )

    /** Decode one audio source to PCM. Returns null if not decodable. */
    suspend fun decode(context: Context, uri: String): DecodedTrack? = withContext(Dispatchers.IO) {
        try {
            val extractor = MediaExtractor()
            extractor.setDataSource(context, Uri.parse(uri), null)
            var trackIndex = -1
            var format: MediaFormat? = null
            for (i in 0 until extractor.trackCount) {
                val f = extractor.getTrackFormat(i)
                val mime = f.getString(MediaFormat.KEY_MIME) ?: ""
                if (mime.startsWith("audio/")) {
                    trackIndex = i
                    format = f
                    break
                }
            }
            if (trackIndex < 0 || format == null) {
                extractor.release()
                return@withContext null
            }
            extractor.selectTrack(trackIndex)

            val mime = format!!.getString(MediaFormat.KEY_MIME)!!
            val codec = MediaCodec.createDecoderByType(mime)
            codec.configure(format, null, null, 0)
            codec.start()

            val pcmShorts = ArrayList<Short>()
            val bufferInfo = MediaCodec.BufferInfo()
            var inputDone = false
            var outputDone = false
            var guard = 0

            while (!outputDone && guard < 5000) {
                if (!inputDone) {
                    val inIdx = codec.dequeueInputBuffer(5_000)
                    if (inIdx >= 0) {
                        val buf = codec.getInputBuffer(inIdx)!!
                        val size = extractor.readSampleData(buf, 0)
                        if (size > 0) {
                            codec.queueInputBuffer(inIdx, 0, size, extractor.sampleTime, extractor.sampleFlags)
                            extractor.advance()
                        } else {
                            codec.queueInputBuffer(inIdx, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                            inputDone = true
                        }
                    }
                }
                val outIdx = codec.dequeueOutputBuffer(bufferInfo, 5_000)
                when {
                    outIdx == MediaCodec.INFO_TRY_AGAIN_LATER -> Unit
                    outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> Unit
                    outIdx >= 0 -> {
                        if (bufferInfo.size > 0) {
                            val outBuf = codec.getOutputBuffer(outIdx)!!
                            outBuf.position(bufferInfo.offset)
                            outBuf.limit(bufferInfo.offset + bufferInfo.size)
                            val bytes = ByteArray(bufferInfo.size)
                            outBuf.get(bytes)
                            // interpreter PCM (16-bit LE) as shorts
                            if (bytes.isNotEmpty() && bytes.size % 2 == 0) {
                                val shorts = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
                                while (shorts.hasRemaining()) pcmShorts.add(shorts.get())
                            }
                        }
                        codec.releaseOutputBuffer(outIdx, false)
                        if (bufferInfo.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) outputDone = true
                    }
                }
                guard++
            }

            codec.stop()
            codec.release()
            extractor.release()

            if (pcmShorts.isEmpty()) return@withContext null

            val channels = if (format!!.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) format!!.getInteger(MediaFormat.KEY_CHANNEL_COUNT) else 1
            val sampleRate = if (format!!.containsKey(MediaFormat.KEY_SAMPLE_RATE)) format!!.getInteger(MediaFormat.KEY_SAMPLE_RATE) else OUTPUT_SAMPLE_RATE

            // Convert to stereo (interleaved)
            val stereo = when {
                channels <= 1 -> ShortArray(pcmShorts.size * 2).also {
                    for (i in pcmShorts.indices) {
                        it[i * 2] = pcmShorts[i]
                        it[i * 2 + 1] = pcmShorts[i]
                    }
                }
                channels == 2 -> pcmShorts.toShortArray()
                else -> ShortArray(pcmShorts.size / channels * 2).also { out ->
                    var o = 0
                    var i = 0
                    while (i + 1 < pcmShorts.size) {
                        val l = pcmShorts[i]
                        val r = pcmShorts[i + 1]
                        out[o++] = l
                        out[o++] = r
                        i += channels
                    }
                }
            }
            val durationUs = if (sampleRate > 0) stereo.size / 2L * 1_000_000L / sampleRate else 0L
            DecodedTrack(stereo, sampleRate, durationUs)
        } catch (e: Exception) {
            Log.w(TAG, "decode failed: ${e.message}")
            null
        }
    }

    /**
     * Resample stereo shorts from sourceRate to OUTPUT_SAMPLE_RATE.
     * Linear-interpolated per channel.
     */
    fun resampleToOutput(track: DecodedTrack): ShortArray {
        if (track.sampleRate == OUTPUT_SAMPLE_RATE) return track.samples
        val ratio = track.sampleRate.toDouble() / OUTPUT_SAMPLE_RATE
        val outFrames = (track.samples.size / 2 / ratio).toInt()
        val out = ShortArray(outFrames * 2)
        for (f in 0 until outFrames) {
            val srcPos = f * ratio
            val i0 = min(srcPos.toInt(), track.samples.size / 2 - 1)
            val i1 = min(i0 + 1, track.samples.size / 2 - 1)
            val frac = srcPos - i0
            val l = track.samples[i0 * 2] * (1 - frac) + track.samples[i1 * 2] * frac
            val r = track.samples[i0 * 2 + 1] * (1 - frac) + track.samples[i1 * 2 + 1] * frac
            out[f * 2] = l.toInt().toShort()
            out[f * 2 + 1] = r.toInt().toShort()
        }
        return out
    }

    /**
     * Mixer that, for any output PTS, produces a chunk of 1024 stereo frames at
     * OUTPUT_SAMPLE_RATE. All tracks are rendered once at start; memory grows
     * with total decoded audio (bounded per-project).
     */
    class Mixer(
        val tracks: List<MixTrackEntry>,
        val outputSampleRate: Int = OUTPUT_SAMPLE_RATE,
        val chunkFrames: Int = 1024,
    ) {
        class MixTrackEntry(
            val samples: ShortArray,   // stereo 44.1k
            val startUs: Long,
            val volume: Double,
            val fadeInUs: Long,
            val fadeOutUs: Long,
        )

        private val totalFrames = if (tracks.isEmpty()) 0 else tracks.maxOf { (it.samples.size / 2) + (it.startUs * outputSampleRate / 1_000_000L).toInt() }

        fun totalDurationUs(): Long = totalFrames * 1_000_000L / outputSampleRate

        /** Produce the next chunk starting at outputPtsUs, clamped to 16-bit. */
        fun nextChunk(outputPtsUs: Long): ShortArray {
            val accumulate = IntArray(chunkFrames * 2)
            if (tracks.isEmpty()) return ShortArray(chunkFrames * 2)

            val outStartFrame = (outputPtsUs * outputSampleRate / 1_000_000L).toLong()
            val outEndFrame = outStartFrame + chunkFrames

            for (track in tracks) {
                val trackStartFrame = track.startUs * outputSampleRate / 1_000_000L
                val trackEndFrame = trackStartFrame + track.samples.size / 2
                if (outEndFrame <= trackStartFrame || outStartFrame >= trackEndFrame) continue

                val overlapStart = max(outStartFrame, trackStartFrame)
                val overlapEnd = min(outEndFrame, trackEndFrame)

                val totalFramesTrack = track.samples.size / 2
                for (f in overlapStart until overlapEnd) {
                    val srcFrame = (f - trackStartFrame).toInt()
                    val ti = (f - outStartFrame).toInt()
                    if (ti !in 0 until chunkFrames) continue

                    // volume envelope
                    var gain = track.volume
                    if (track.fadeInUs > 0) {
                        val fadeInFrames = track.fadeInUs * outputSampleRate / 1_000_000L
                        if (f - trackStartFrame < fadeInFrames) {
                            gain *= (f - trackStartFrame).toDouble() / fadeInFrames
                        }
                    }
                    if (track.fadeOutUs > 0) {
                        val fadeOutFrames = track.fadeOutUs * outputSampleRate / 1_000_000L
                        val remaining = totalFramesTrack - srcFrame
                        if (remaining < fadeOutFrames) {
                            gain *= remaining.toDouble() / fadeOutFrames
                        }
                    }

                    val sL = track.samples[srcFrame * 2].toInt()
                    val sR = track.samples[srcFrame * 2 + 1].toInt()
                    accumulate[ti * 2] += (sL * gain).toInt()
                    accumulate[ti * 2 + 1] += (sR * gain).toInt()
                }
            }
            val chunk = ShortArray(chunkFrames * 2)
            for (i in accumulate.indices) {
                val v = accumulate[i]
                chunk[i] = when {
                    v > 32767 -> 32767
                    v < -32768 -> -32768
                    else -> v.toShort()
                }
            }
            return chunk
        }
    }
}
