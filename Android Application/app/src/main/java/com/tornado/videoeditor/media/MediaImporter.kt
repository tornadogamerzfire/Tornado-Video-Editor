package com.tornado.videoeditor.media

import android.content.Context
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.provider.OpenableColumns
import com.tornado.videoeditor.model.MediaAsset
import com.tornado.videoeditor.model.MediaType
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Media importing through the Storage Access Framework (no broad storage
 * permissions). Reads metadata and returns stable MediaAsset records that the
 * composition renderer can play by content URI.
 */
object MediaImporter {

    data class ImportResult(
        val asset: MediaAsset?,
        val error: String?,
    )

    suspend fun import(context: Context, uri: Uri): ImportResult = withContext(Dispatchers.IO) {
        try {
            val resolver = context.contentResolver
            val mime = resolver.getType(uri) ?: ""
            val name = queryDisplayName(context, uri)
            val size = querySize(context, uri)

            val type = when {
                mime.startsWith("image/") -> MediaType.IMAGE
                mime.startsWith("video/") -> MediaType.VIDEO
                mime.startsWith("audio/") -> MediaType.AUDIO
                else -> return@withContext ImportResult(null, "Unsupported media type (${mime.ifBlank { "unknown" }})")
            }

            var durationMs = 0L
            var width = 0
            var height = 0
            if (type == MediaType.VIDEO || type == MediaType.AUDIO) {
                runCatching {
                    val retriever = MediaMetadataRetriever()
                    retriever.setDataSource(context, uri)
                    durationMs = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLong() ?: 0
                    if (type == MediaType.VIDEO) {
                        width = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toInt() ?: 0
                        height = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toInt() ?: 0
                    }
                    retriever.release()
                }
            }

            val asset = MediaAsset(
                id = "asset-" + System.currentTimeMillis() + "-" + uri.hashCode().toUInt(),
                label = "", // assigned by caller (per-type counter)
                type = type,
                uri = uri.toString(),
                displayName = name,
                sizeBytes = size,
                durationMs = durationMs,
                width = width,
                height = height,
                mimeType = mime,
            )
            ImportResult(asset, null)
        } catch (e: Exception) {
            ImportResult(null, "Import failed: ${e.message}")
        }
    }

    private fun queryDisplayName(context: Context, uri: Uri): String {
        return try {
            context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                if (c.moveToFirst()) c.getString(0) else uri.lastPathSegment ?: "media"
            } ?: uri.lastPathSegment ?: "media"
        } catch (e: Exception) {
            uri.lastPathSegment ?: "media"
        }
    }

    private fun querySize(context: Context, uri: Uri): Long {
        return try {
            context.contentResolver.query(uri, arrayOf(OpenableColumns.SIZE), null, null, null)?.use { c ->
                if (c.moveToFirst()) c.getLong(0) else 0L
            } ?: 0L
        } catch (e: Exception) {
            0L
        }
    }

    /**
     * Best-effort thumbnail for a media asset (image decode via content URI;
     * video frame at t=0 via MediaMetadataRetriever). Returns null on failure.
     */
    fun thumbnail(context: Context, asset: MediaAsset, width: Int = 96, height: Int = 96): android.graphics.Bitmap? {
        return try {
            when (asset.type) {
                MediaType.IMAGE -> {
                    val bmp = android.provider.MediaStore.Images.Media.getBitmap(context.contentResolver, Uri.parse(asset.uri))
                    android.graphics.Bitmap.createScaledBitmap(bmp, width, height, true).also { if (bmp !== it) bmp.recycle() }
                }
                MediaType.VIDEO -> {
                    val r = android.media.MediaMetadataRetriever()
                    r.setDataSource(context, Uri.parse(asset.uri))
                    val frame = r.getFrameAtTime(0L, android.media.MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
                    r.release()
                    frame?.let { android.graphics.Bitmap.createScaledBitmap(it, width, height, true) }
                }
                else -> null
            }
        } catch (e: Exception) {
            null
        }
    }

    fun assignLabels(assets: List<MediaAsset>): List<MediaAsset> {
        var img = 1
        var vid = 1
        var aud = 1
        return assets.map { a ->
            val label = when (a.type) {
                MediaType.IMAGE -> "Image $img".also { img++ }
                MediaType.VIDEO -> "Video $vid".also { vid++ }
                MediaType.AUDIO -> "Audio $aud".also { aud++ }
            }
            a.copy(label = label)
        }
    }
}
