package com.tornado.videoeditor

/**
 * Android render adapter interface.
 *
 * Native rendering on Android is not implemented yet. Implement this with
 * either a local Android-native renderer or a documented cloud-rendering path
 * once feasibility is tested.
 */
interface RenderAdapter {
    fun compose(project: Any): String
    fun render(composition: String, outputPath: String): Boolean
    fun cancel()
    fun diagnostics(): String
}

/**
 * Stub adapter that reports the limitation rather than pretending to render.
 */
class UnsupportedRenderAdapter : RenderAdapter {
    override fun compose(project: Any): String = ""
    override fun render(composition: String, outputPath: String): Boolean {
        throw IllegalStateException("Local Android rendering not yet implemented. See docs/engineering/HYPERFRAMES_RESEARCH.md.")
    }
    override fun cancel() {}
    override fun diagnostics(): String = "Android rendering: not implemented (feasibility assessment pending)."
}
