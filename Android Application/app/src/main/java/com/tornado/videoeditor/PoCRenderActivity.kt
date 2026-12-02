package com.tornado.videoeditor

import android.os.Bundle
import android.os.Environment
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.tornado.videoeditor.databinding.ActivityPocRenderBinding
import com.tornado.videoeditor.rendering.HyperFramesComposition
import com.tornado.videoeditor.rendering.RenderPipeline
import kotlinx.coroutines.launch
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Isolated HyperFrames-on-Android rendering proof of concept.
 *
 * Renders a 3-second, 720x1280, 30 fps composition (sample media + text +
 * animated zoom/fade) locally through WebView → MediaCodec → MediaMuxer and
 * writes an MP4 into the app's external files directory.
 */
class PoCRenderActivity : AppCompatActivity() {

    private lateinit var binding: ActivityPocRenderBinding
    private var rendering = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityPocRenderBinding.inflate(layoutInflater)
        setContentView(binding.root)

        binding.btnStartRender.setOnClickListener {
            if (!rendering) startRender()
        }
        binding.btnClose.setOnClickListener { finish() }
    }

    private fun startRender() {
        rendering = true
        binding.btnStartRender.isEnabled = false
        binding.status.text = "Building composition…"
        binding.progress.max = 1000
        binding.progress.progress = 0

        val spec = HyperFramesComposition.BuildSpec(
            width = 720,
            height = 1280,
            fps = 30,
            durationSeconds = 3.0,
        )
        val html = HyperFramesComposition.build(spec)
        val outFile = outputFile()

        lifecycleScope.launch {
            val outcome = RenderPipeline(this@PoCRenderActivity).renderHtmlToMp4(
                activity = this@PoCRenderActivity,
                html = html,
                width = spec.width,
                height = spec.height,
                fps = spec.fps,
                durationSec = spec.durationSeconds,
                outFile = outFile,
                withAudio = true,
                onProgress = { p ->
                    binding.progress.progress = (p * 1000).toInt()
                    binding.status.text = "Rendering ${(p * 100).toInt()}%…"
                },
            )
            rendering = false
            binding.btnStartRender.isEnabled = true

            if (outcome.success) {
                binding.status.text = buildString {
                    append("SUCCESS — MP4 saved\n")
                    append("File: ${outcome.outputPath}\n")
                    append("Size: ${outcome.sizeBytes} bytes\n")
                    append("Resolution: ${outcome.width}x${outcome.height} @ ${outcome.frameRate} fps\n")
                    append("Duration: ${outcome.durationMs} ms\n")
                    append("Video codec: ${outcome.videoCodec}\n")
                    append("Audio: ${if (outcome.hasAudio) "yes" else "no"}\n")
                    append("Frames rendered: ${outcome.framesRendered}")
                }
            } else {
                binding.status.text = "FAILED — ${outcome.message}"
            }
        }
    }

    private fun outputFile(): File {
        val dir = getExternalFilesDir(Environment.DIRECTORY_MOVIES) ?: filesDir
        val stamp = SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(Date())
        return File(dir, "tornado-poc-$stamp.mp4")
    }
}
