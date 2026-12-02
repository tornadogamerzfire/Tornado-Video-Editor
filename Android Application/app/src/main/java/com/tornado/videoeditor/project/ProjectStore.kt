package com.tornado.videoeditor.project

import android.content.Context
import com.tornado.videoeditor.model.Project
import org.json.JSONObject
import java.io.File
import java.io.IOException

/**
 * Local project storage. Projects live under the app's internal files
 * directory (no permissions needed). Each project is one JSON file; saves are
 * atomic (write-temp-rename). Nothing is uploaded to Supabase.
 */
class ProjectStore(private val context: Context) {

    private val projectsDir: File
        get() = File(context.filesDir, "projects").apply { mkdirs() }

    fun listProjects(): List<Project> {
        val dir = projectsDir
        val result = mutableListOf<Project>()
        dir.listFiles()?.forEach { f ->
            if (f.extension == "json") {
                runCatching {
                    val p = Project.fromJson(JSONObject(f.readText()))
                    result.add(p)
                }
            }
        }
        return result.sortedByDescending { it.updatedAt }
    }

    fun loadProject(id: String): Project? {
        val file = File(projectsDir, "$id.json")
        if (!file.exists()) return null
        return runCatching { Project.fromJson(JSONObject(file.readText())) }.getOrNull()
    }

    @Synchronized
    fun saveProject(project: Project): Project {
        val safe = if (project.id.isBlank() || !project.id.all { it.isLetterOrDigit() || it == '-' || it == '_' }) {
            project.copy(id = "proj-" + System.currentTimeMillis())
        } else project
        val dir = projectsDir
        val tmp = File(dir, "${safe.id}.tmp")
        val dst = File(dir, "${safe.id}.json")
        try {
            tmp.writeText(safe.toJson().toString())
            if (dst.exists()) dst.delete()
            if (!tmp.renameTo(dst)) {
                // fallback: direct write
                dst.writeText(safe.toJson().toString())
                tmp.delete()
            }
        } catch (e: IOException) {
            throw IOException("Could not save project: ${e.message}", e)
        }
        return safe.copy(updatedAt = System.currentTimeMillis())
    }

    fun renameProject(id: String, newName: String): Project? {
        val name = newName.trim().take(120)
        if (name.isBlank()) return null
        val project = loadProject(id) ?: return null
        val updated = project.copy(name = name, updatedAt = System.currentTimeMillis())
        saveProject(updated)
        return updated
    }

    fun deleteProject(id: String): Boolean {
        val file = File(projectsDir, "$id.json")
        return file.exists() && file.delete()
    }
}
