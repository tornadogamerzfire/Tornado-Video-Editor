package com.tornado.videoeditor.rendering

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Shader
import android.util.Base64
import java.io.ByteArrayOutputStream

/**
 * Builds a HyperFrames-style composition document (HTML/CSS + timeline seek).
 *
 * HyperFrames composition contract (preserved):
 * - root carries `data-composition-id`, `data-start`, `data-duration`,
 *   `data-width`, `data-height`;
 * - timed layers carry `data-track-index` (higher = on top);
 * - the engine seeks a timeline per frame; we expose `window.__seek(t)` which
 *   applies the same seek semantics (the PoC's vanilla-JS equivalent of the
 *   GSAP timeline contract `window.__timelines.main.seek(t)`).
 *
 * This keeps the composition model compatible with HyperFrames' HTML documents
 * while replacing the Node/Chromium capture pipeline with Android WebView +
 * MediaCodec capture/encoding.
 */
object HyperFramesComposition {

    data class BuildSpec(
        val width: Int = 720,
        val height: Int = 1280,
        val fps: Int = 30,
        val durationSeconds: Double = 3.0,
        val title: String = "Tornado POC",
        val caption: String = "Local render · MediaCodec",
    )

    private const val MAX_DURATION = 3600.0
    private const val MAX_DIMENSION = 3840
    private const val MIN_DIMENSION = 160

    fun clampSpec(spec: BuildSpec): BuildSpec {
        val w = spec.width.coerceIn(MIN_DIMENSION, MAX_DIMENSION)
        val h = spec.height.coerceIn(MIN_DIMENSION, MAX_DIMENSION)
        val fps = spec.fps.coerceIn(1, 60)
        val d = spec.durationSeconds.coerceIn(0.5, MAX_DURATION)
        val title = spec.title.trim().take(120)
        val caption = spec.caption.trim().take(200)
        return spec.copy(width = w, height = h, fps = fps, durationSeconds = d, title = title, caption = caption)
    }

    /** Generate a sample portrait image asset and return it as a data URI. */
    fun sampleImageDataUri(): String {
        val bmp = Bitmap.createBitmap(480, 720, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        val shader = LinearGradient(
            0f, 0f, 480f, 720f,
            intArrayOf(Color.rgb(99, 102, 241), Color.rgb(236, 72, 153), Color.rgb(251, 146, 60)),
            floatArrayOf(0f, 0.5f, 1f),
            Shader.TileMode.CLAMP,
        )
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.shader = shader }
        canvas.drawRect(0f, 0f, 480f, 720f, paint)
        val ring = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 24f
            color = Color.WHITE
        }
        canvas.drawCircle(240f, 360f, 150f, ring)
        val out = ByteArrayOutputStream()
        bmp.compress(Bitmap.CompressFormat.PNG, 90, out)
        val b64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        bmp.recycle()
        return "data:image/png;base64,$b64"
    }

    /**
     * Build the full HTML composition.
     * `imageDataUri` can be null to render text-only.
     */
    fun build(specArg: BuildSpec, imageDataUri: String? = sampleImageDataUri()): String {
        val spec = clampSpec(specArg)
        val w = spec.width
        val h = spec.height
        val d = spec.durationSeconds
        val title = escapeHtml(spec.title)
        val caption = escapeHtml(spec.caption)
        val imageTag = if (imageDataUri != null) {
            """<div class="layer" data-track-index="0" id="bg"><img id="photo" src="$imageDataUri" alt="Sample media"></div>"""
        } else {
            """<div class="layer" data-track-index="0" id="bg"><div id="solidbg"></div></div>"""
        }
        return """<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
html,body{margin:0;padding:0;width:${w}px;height:${h}px;overflow:hidden;background:#0b0d14}
#root{position:relative;width:${w}px;height:${h}px;background:#0b0d14}
.layer{position:absolute;inset:0}
#bg{overflow:hidden}
#photo{width:100%;height:100%;object-fit:cover;transform-origin:center center;will-change:transform}
#solidbg{width:100%;height:100%;background:linear-gradient(160deg,#111827,#1e1b4b)}
#titlewrap{display:flex;align-items:center;justify-content:center;top:10%;height:30%}
#title{font-family:system-ui,Roboto,Arial,sans-serif;font-weight:800;font-size:${Math.round(h * 0.07)}px;color:#ffffff;text-align:center;text-shadow:0 4px 24px rgba(0,0,0,0.85);will-change:transform,opacity}
#caption{position:absolute;left:0;right:0;bottom:9%;text-align:center;font-family:system-ui,Roboto,Arial,sans-serif;font-size:${Math.round(h * 0.035)}px;color:#ffe08a;opacity:0;text-shadow:0 2px 12px rgba(0,0,0,0.9);will-change:opacity}
#badge{position:absolute;top:4%;right:4%;font-family:monospace;font-size:${Math.round(h * 0.022)}px;color:#94a3b8;background:rgba(15,23,42,0.7);padding:6px 12px;border-radius:999px}
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${d}" data-width="${w}" data-height="${h}">
  $imageTag
  <div class="layer" data-track-index="1" id="titlewrap"><div id="title">$title</div></div>
  <div id="caption" data-track-index="2">$caption</div>
  <div id="badge" data-track-index="3">HF-style composition · ${spec.fps} fps</div>
</div>
<script>
window.__timelines = window.__timelines || {};
window.__timelines.main = { seek: function (t) { applyFrame(t); } };
function applyFrame(t) {
  var D = ${d};
  var g = Math.min(1, Math.max(0, t / D));
  // image: slow zoom (pan-style scale)
  var s = 1.0 + 0.08 * g;
  var photo = document.getElementById('photo');
  if (photo) photo.style.transform = 'scale(' + s.toFixed(4) + ')';
  // title: fade+scale in over 0.5s, hold, fade out in the last 0.4s
  var in_ = Math.min(1, t / 0.5);
  var out = t > (D - 0.4) ? Math.max(0, 1 - (t - (D - 0.4)) / 0.4) : 1;
  var op = Math.min(in_, out);
  var title = document.getElementById('title');
  if (title) {
    title.style.opacity = op.toFixed(4);
    title.style.transform = 'scale(' + (1.18 - 0.18 * in_).toFixed(4) + ')';
  }
  // caption: appears at 35% duration, leaves at 80%
  var c0 = D * 0.35, c1 = D * 0.80;
  var cap = 0;
  if (t >= c0 && t <= c1) cap = Math.min(1, (t - c0) / 0.25);
  if (t > c1) cap = Math.max(0, 1 - (t - c1) / 0.4);
  var caption = document.getElementById('caption');
  if (caption) caption.style.opacity = cap.toFixed(4);
}
window.__seek = applyFrame;
applyFrame(0);
</script>
</body>
</html>"""
    }

    private fun escapeHtml(value: String): String {
        return value
            .replace("&", "&amp;")
            .replace("<", "&lt;")
            .replace(">", "&gt;")
            .replace("\"", "&quot;")
            .replace("'", "&#39;")
    }

    // =====================================================================
    // Real planar composition (from a validated EditingPlan + project assets)
    // =====================================================================

    /**
     * Build a composition from a validated editing plan. Each visual clip is a
     * timed layer whose visibility is driven by `window.__seek(t)`; imported
     * images are referenced by content URI (images load fine in WebView).
     * Video assets are NOT embedded as <video> elements (WebView capture does
     * not reliably include video frames) — video decoding/encoding is handled
     * natively in a later stage; for now video assets render as their poster
     * frame via a decoded bitmap data-URI (see MediaFrameExtractor).
     */
    fun buildForPlan(
        plan: com.tornado.videoeditor.model.EditingPlan,
        assets: List<com.tornado.videoeditor.model.MediaAsset>,
        assetFrames: Map<String, String> = emptyMap(), // uri -> base64 png
    ): String {
        val w = plan.width
        val h = plan.height
        val d = plan.durationSeconds

        val assetById = assets.associateBy { it.id }

        // Build one layer per clip.
        val clipLayers = StringBuilder()
        plan.clips.forEachIndexed { index, clip ->
            val asset = assetById[clip.assetId] ?: return@forEachIndexed
            val frameUri = when (asset.type) {
                com.tornado.videoeditor.model.MediaType.IMAGE -> asset.uri
                com.tornado.videoeditor.model.MediaType.VIDEO ->
                    assetFrames[asset.uri]?.let { "data:image/png;base64,$it" } ?: asset.uri
                com.tornado.videoeditor.model.MediaType.AUDIO -> null
            }
            if (frameUri != null) {
                clipLayers.append(
                    """
                    <div class="layer clip" data-track-index="${clip.layer}" id="clip-$index" data-start="${clip.start}" data-duration="${clip.duration}">
                      <img class="clipmedia" data-plan-anim="${clip.animation}" data-plan-fit="${clip.fit}" data-plan-scale="${clip.scale}"
                           src="$frameUri" alt="${escapeHtml(asset.label)}">
                    </div>
                    """.trimIndent(),
                )
            }
        }

        val textLayers = StringBuilder()
        plan.texts.forEachIndexed { index, text ->
            val placement = when (text.alignment) {
                "top" -> "top:8%; align-items:flex-start;"
                "bottom" -> "bottom:12%; align-items:flex-end;"
                else -> "top:0; align-items:center;"
            }
            textLayers.append(
                """
                <div class="layer textlayer clip" data-track-index="${text.layer}" id="text-$index" data-start="${text.start}" data-duration="${text.duration}" style="$placement">
                  <div class="textbox" data-plan-anim="${text.animation}">${escapeHtml(text.text)}</div>
                </div>
                """.trimIndent(),
            )
        }

        // Audio is handled natively by the pipeline (not in HTML).
        val cssTextSize = (h * 0.05).toInt()

        return """<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
html,body{margin:0;padding:0;width:${w}px;height:${h}px;overflow:hidden;background:${plan.background}}
#root{position:relative;width:${w}px;height:${h}px;background:${plan.background}}
.layer{position:absolute;inset:0;visibility:hidden;opacity:0;will-change:transform,opacity}
.clipmedia{width:100%;height:100%;object-fit:cover;transform-origin:center center}
.textlayer{display:flex;justify-content:center;align-items:center}
.textbox{font-family:system-ui,Roboto,Arial,sans-serif;font-weight:800;font-size:${cssTextSize}px;color:#fff;text-align:center;text-shadow:0 4px 24px rgba(0,0,0,0.85);padding:0 8%;white-space:pre-wrap}
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${d}" data-width="${w}" data-height="${h}">
$clipLayers
$textLayers
</div>
<script>
window.__timelines = window.__timelines || {};
window.__timelines.main = { seek: function (t) { applyFrame(t); } };
function setLayer(id, on, t, clipDuration) {
  var el = document.getElementById(id);
  if (!el) return;
  if (!on) { el.style.visibility = 'hidden'; el.style.opacity = '0'; return; }
  el.style.visibility = 'visible';
  // fade in/out at clip edges
  var fadeIn = Math.min(1, t / 0.25);
  var fadeOut = t > (clipDuration - 0.25) ? Math.max(0, 1 - (t - (clipDuration - 0.25)) / 0.25) : 1;
  el.style.opacity = Math.min(fadeIn, fadeOut).toFixed(4);
  var anim = el.getAttribute('data-plan-anim') || 'fade';
  if (anim === 'zoom') {
    var sc = (1.0 + 0.06 * (t / clipDuration)).toFixed(4);
    var media = el.querySelector('.clipmedia');
    if (media) media.style.transform = 'scale(' + sc + ')';
  } else if (anim === 'slide-left') {
    var x = ((1 - Math.min(1, t / 0.35)) * 8).toFixed(3);
    el.style.transform = 'translateX(-' + x + '%)';
  } else if (anim === 'slide-right') {
    var x2 = ((1 - Math.min(1, t / 0.35)) * 8).toFixed(3);
    el.style.transform = 'translateX(' + x2 + '%)';
  } else if (anim === 'none') {
    var m = el.querySelector('.clipmedia');
    if (m) m.style.transform = 'scale(1)';
  } else {
    var m2 = el.querySelector('.clipmedia');
    if (m2) m2.style.transform = 'scale(1)';
  }
}
function applyFrame(t) {
  var D = ${d};
  var g = Math.min(1, Math.max(0, t / D));
  // clips
  var clips = document.querySelectorAll('.clip[data-start]');
  for (var i = 0; i < clips.length; i++) {
    var el = clips[i];
    var s = parseFloat(el.getAttribute('data-start'));
    var dur = parseFloat(el.getAttribute('data-duration'));
    if (t >= s && t < s + dur) setLayer(el.id, true, t - s, dur);
    else setLayer(el.id, false, t - s, dur);
  }
  // texts
  var texts = document.querySelectorAll('.textlayer[data-start]');
  for (var j = 0; j < texts.length; j++) {
    var el2 = texts[j];
    var s2 = parseFloat(el2.getAttribute('data-start'));
    var dur2 = parseFloat(el2.getAttribute('data-duration'));
    if (t >= s2 && t < s2 + dur2) setLayer(el2.id, true, t - s2, dur2);
    else setLayer(el2.id, false, t - s2, dur2);
  }
}
window.__seek = applyFrame;
applyFrame(0);
</script>
</body>
</html>"""
    }
}
