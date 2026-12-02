package com.tornado.videoeditor

import android.app.Activity
import android.content.Intent
import android.media.MediaPlayer
import android.net.Uri
import android.os.Bundle
import android.provider.MediaStore
import android.view.View
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.tornado.videoeditor.ads.AdsInitializer
import com.tornado.videoeditor.ads.RewardEvent
import com.tornado.videoeditor.ads.RewardFlowMachine
import com.tornado.videoeditor.ads.RewardStage
import com.tornado.videoeditor.ads.RewardUiState
import com.tornado.videoeditor.ads.RewardedAdManager
import com.tornado.videoeditor.ai.GeminiClient
import com.tornado.videoeditor.ai.GeminiResult
import com.tornado.videoeditor.ai.agentMessage
import com.tornado.videoeditor.ai.userMessage
import com.tornado.videoeditor.databinding.ActivityMainBinding
import com.tornado.videoeditor.media.MediaImporter
import com.tornado.videoeditor.model.ChatMessage
import com.tornado.videoeditor.model.EditingPlan
import com.tornado.videoeditor.model.EditingPlanValidator
import com.tornado.videoeditor.model.MediaAsset
import com.tornado.videoeditor.model.MediaType
import com.tornado.videoeditor.model.Project
import com.tornado.videoeditor.net.SupabaseApi
import com.tornado.videoeditor.project.ProjectStore
import com.tornado.videoeditor.rendering.HyperFramesComposition
import com.tornado.videoeditor.rendering.RenderPipeline
import com.tornado.videoeditor.rendering.RenderOutcome
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class MainActivity : AppCompatActivity(), RewardedAdManager.Listener {

    private lateinit var binding: ActivityMainBinding
    private lateinit var store: ProjectStore
    private val projectStore get() = store

    private var projects: List<Project> = emptyList()
    private var currentProject: Project? = null

    private enum class AuthMode { SIGN_IN, SIGN_UP, FORGOT }
    private var authMode = AuthMode.SIGN_IN

    private var uiState = RewardUiState()
    private var currentAttemptId: String? = null
    private var signingIn = false
    private var adFlowBusy = false
    private var polling = false
    private var rendering = false
    private var renderJob: kotlinx.coroutines.Job? = null
    private var geminiBusy = false
    private var previewPlayer: MediaPlayer? = null

    private val pickMedia = registerForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
        if (!uris.isNullOrEmpty()) importMedia(uris)
    }
    private val exportShareLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {}

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)
        store = ProjectStore(applicationContext)

        RewardedAdManager.setListener(this)
        AdsInitializer.ensureReady(this)

        binding.btnSignIn.setOnClickListener { performSignIn() }
        binding.btnAuthModeSignIn.setOnClickListener {
            authMode = AuthMode.SIGN_IN
            renderAuthMode()
        }
        binding.btnAuthModeSignUp.setOnClickListener {
            authMode = AuthMode.SIGN_UP
            renderAuthMode()
        }
        binding.btnForgot.setOnClickListener {
            authMode = AuthMode.FORGOT
            renderAuthMode()
        }
        binding.btnSendReset.setOnClickListener { sendPasswordReset() }
        binding.btnSignOut.setOnClickListener {
            SupabaseApi.clearSession(applicationContext)
            currentAttemptId = null
            uiState = RewardUiState()
            refreshAll()
        }
        binding.btnRefresh.setOnClickListener { refreshAll() }
        binding.btnWatchAd.setOnClickListener { startRewardedAdFlow() }
        binding.btnNewProject.setOnClickListener { createProject() }
        binding.btnImportMedia.setOnClickListener { pickMedia.launch(arrayOf("image/*", "video/*", "audio/*")) }
        binding.btnSendChat.setOnClickListener { sendChat() }
        binding.btnPreview.setOnClickListener { showPreview() }
        binding.btnExport.setOnClickListener { startExport() }
        binding.btnCancelRender.setOnClickListener { cancelRender() }
        binding.btnSaveGeminiKey.setOnClickListener { saveGeminiKey() }

        refreshAll()
        loadProjects()
    }

    override fun onResume() {
        super.onResume()
        refreshAll()
        loadProjects()
    }

    override fun onDestroy() {
        RewardedAdManager.destroy()
        previewPlayer?.release()
        super.onDestroy()
    }

    // ------------------------------------------------------------------
    // Projects
    // ------------------------------------------------------------------

    private fun loadProjects() {
        lifecycleScope.launch {
            projects = withContext(Dispatchers.IO) { projectStore.listProjects() }
            renderProjectList()
        }
    }

    private fun renderProjectList() {
        val container = binding.projectList
        container.removeAllViews()
        if (projects.isEmpty()) {
            binding.projectListHint.text = "No projects yet. Create one to start."
            return
        }
        binding.projectListHint.text = "${projects.size} project(s)"
        projects.forEach { p ->
            val row = layoutInflater.inflate(R.layout.item_project_row, container, false)
            row.findViewById<android.widget.TextView>(R.id.projectName).text = p.name
            row.findViewById<android.widget.TextView>(R.id.projectMeta).text =
                "${p.assets.size} assets · ${p.chat.size} messages"
            row.setOnClickListener { openProject(p.id) }
            row.findViewById<android.widget.ImageButton>(R.id.projectRename).setOnClickListener {
                renameProjectDialog(p.id)
            }
            row.findViewById<android.widget.ImageButton>(R.id.projectDelete).setOnClickListener {
                deleteProjectDialog(p.id)
            }
            container.addView(row)
        }
    }

    private fun createProject() {
        lifecycleScope.launch {
            val p = withContext(Dispatchers.IO) { projectStore.saveProject(Project()) }
            projects = listOf(p) + projects.filter { it.id != p.id }
            currentProject = p
            renderProjectList()
            renderWorkspace()
            binding.status.text = "Project created: ${p.name}"
        }
    }

    private fun openProject(id: String) {
        lifecycleScope.launch {
            val p = withContext(Dispatchers.IO) { projectStore.loadProject(id) }
            if (p == null) {
                binding.status.text = "Could not open project."
            } else {
                currentProject = p
                renderWorkspace()
                binding.status.text = "Opened ${p.name}"
            }
        }
    }

    private fun renameProjectDialog(id: String) {
        val input = android.widget.EditText(this).apply {
            hint = "New project name"
            setText(currentProject?.takeIf { it.id == id }?.name ?: "")
        }
        android.app.AlertDialog.Builder(this)
            .setTitle("Rename project")
            .setView(input)
            .setPositiveButton("Rename") { _, _ ->
                val name = input.text.toString()
                lifecycleScope.launch {
                    val updated = withContext(Dispatchers.IO) { projectStore.renameProject(id, name) }
                    if (updated != null) {
                        projects = projects.map { if (it.id == id) updated else it }
                        if (currentProject?.id == id) currentProject = updated
                        renderProjectList()
                        renderWorkspace()
                    }
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun deleteProjectDialog(id: String) {
        android.app.AlertDialog.Builder(this)
            .setTitle("Delete project?")
            .setMessage("The project file will be removed. Source media on the device is not deleted.")
            .setPositiveButton("Delete") { _, _ ->
                lifecycleScope.launch {
                    withContext(Dispatchers.IO) { projectStore.deleteProject(id) }
                    projects = projects.filter { it.id != id }
                    if (currentProject?.id == id) {
                        currentProject = null
                        renderWorkspace()
                    }
                    renderProjectList()
                    binding.status.text = "Project deleted."
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    // ------------------------------------------------------------------
    // Media import
    // ------------------------------------------------------------------

    private fun importMedia(uris: List<Uri>) {
        val p = currentProject ?: run {
            binding.status.text = "Open or create a project first."
            return
        }
        binding.status.text = "Importing ${uris.size} file(s)…"
        lifecycleScope.launch {
            val imported = mutableListOf<MediaAsset>()
            var failed = 0
            for (uri in uris) {
                // Persist read access across app restarts (best effort).
                runCatching {
                    contentResolver.takePersistableUriPermission(
                        uri,
                        android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION,
                    )
                }
                val result = MediaImporter.import(this@MainActivity, uri)
                if (result.asset != null) imported.add(result.asset) else failed++
            }
            val all = p.assets + imported
            val labeled = MediaImporter.assignLabels(all)
            val updated = p.copy(assets = labeled, updatedAt = System.currentTimeMillis())
            val saved = withContext(Dispatchers.IO) { projectStore.saveProject(updated) }
            currentProject = saved
            projects = projects.map { if (it.id == saved.id) saved else it }
            renderWorkspace()
            binding.status.text = if (failed == 0) "Imported ${imported.size} media file(s)." else "Imported ${imported.size}; $failed failed."
        }
    }

    private fun removeAsset(assetId: String) {
        val p = currentProject ?: return
        val updated = p.copy(assets = p.assets.filter { it.id != assetId }, updatedAt = System.currentTimeMillis())
        lifecycleScope.launch {
            val saved = withContext(Dispatchers.IO) { projectStore.saveProject(updated) }
            currentProject = saved
            renderWorkspace()
        }
    }

    // ------------------------------------------------------------------
    // Workspace rendering
    // ------------------------------------------------------------------

    private fun renderWorkspace() {
        val p = currentProject
        binding.workspaceScroll.visibility = if (p == null) View.GONE else View.VISIBLE
        binding.homePanel.visibility = if (p == null) View.VISIBLE else View.GONE

        if (p == null) {
            renderProjectList()
            return
        }

        binding.projectTitle.text = p.name
        val counts = p.assets.groupBy { it.type }
        binding.assetSummary.text = "Image ${counts[MediaType.IMAGE]?.size ?: 0} · Video ${counts[MediaType.VIDEO]?.size ?: 0} · Audio ${counts[MediaType.AUDIO]?.size ?: 0}"

        // asset list
        val assetList = binding.assetList
        assetList.removeAllViews()
        p.assets.forEach { a ->
            val row = layoutInflater.inflate(R.layout.item_asset_row, assetList, false)
            row.findViewById<android.widget.TextView>(R.id.assetLabel).text = a.label
            val sub = buildString {
                append(a.displayName)
                if (a.durationMs > 0) append(" · ${a.durationMs / 1000}s")
                if (a.width > 0) append(" · ${a.width}x${a.height}")
            }
            row.findViewById<android.widget.TextView>(R.id.assetMeta).text = sub
            val thumbView = row.findViewById<android.widget.ImageView>(R.id.assetThumb)
            lifecycleScope.launch {
                val thumb = withContext(Dispatchers.IO) { MediaImporter.thumbnail(this@MainActivity, a) }
                if (thumb != null) thumbView.setImageBitmap(thumb)
            }
            row.setOnClickListener { toast("${a.label}: ${a.uri}") }
            row.findViewById<android.widget.ImageButton>(R.id.assetRemove).setOnClickListener { removeAsset(a.id) }
            assetList.addView(row)
        }
        if (p.assets.isEmpty()) {
            binding.assetListHint.text = "No media imported yet."
        } else {
            binding.assetListHint.text = ""
        }

        // chat
        val chatList = binding.chatList
        chatList.removeAllViews()
        p.chat.forEach { m ->
            val row = layoutInflater.inflate(R.layout.item_chat_row, chatList, false)
            val tv = row.findViewById<android.widget.TextView>(R.id.chatText)
            tv.text = (if (m.role == "user") "You: " else "Tornado: ") + m.content
            chatList.addView(row)
        }
        if (p.chat.isEmpty()) binding.chatListHint.text = "Describe the video you want to create." else binding.chatListHint.text = ""

        // plan summary
        if (p.plan != null) {
            binding.planSummary.text = "Plan: ${p.plan.title} · ${p.plan.durationSeconds}s · ${p.plan.width}x${p.plan.height}"
            binding.btnPreview.isEnabled = true
            binding.btnExport.isEnabled = true
        } else {
            binding.planSummary.text = "No editing plan yet."
            binding.btnPreview.isEnabled = false
            binding.btnExport.isEnabled = false
        }
    }

    // ------------------------------------------------------------------
    // Gemini chat
    // ------------------------------------------------------------------

    private fun sendChat() {
        val text = binding.chatInput.text.toString().trim()
        if (text.isEmpty()) return
        val p = currentProject ?: return
        val api = SupabaseApi.get(applicationContext) ?: run { binding.status.text = "Supabase is not configured."; return }
        val session = SupabaseApi.session(applicationContext) ?: run { binding.status.text = "Sign in to use AI editing."; return }
        if (geminiBusy) return
        if (p.assets.isEmpty()) {
            binding.status.text = "Import media before asking for an editing plan."
            return
        }

        geminiBusy = true
        binding.btnSendChat.isEnabled = false
        val userMsg = userMessage(text)
        val withUser = p.copy(chat = p.chat + userMsg)
        persistProject(withUser)
        binding.chatInput.text.clear()
        renderWorkspace()

        val tier = GeminiClient.BrainTier.BALANCED
        lifecycleScope.launch {
            val result = GeminiClient(this@MainActivity).requestEditingPlan(api, session, withUser, text, tier)
            geminiBusy = false
            binding.btnSendChat.isEnabled = true
            when (result) {
                is GeminiResult.PlanResult -> {
                    val agent = agentMessage(
                        "Plan ready: ${result.plan.title} (${result.plan.durationSeconds}s, " +
                            "${result.plan.width}x${result.plan.height}). Clips: ${result.plan.clips.size}, " +
                            "text: ${result.plan.texts.size}, audio tracks: ${result.plan.audio.size}. " +
                            "Credits charged: ${result.creditsCharged}. Preview or export to render.",
                    )
                    val saved = persistProject(withUser.copy(chat = withUser.chat + agent, plan = result.plan))
                    currentProject = saved
                    renderWorkspace()
                    result.balanceAfter?.let { binding.creditText.text = "Credits: $it" }
                }
                is GeminiResult.Error -> {
                    binding.status.text = result.message
                    val agent = agentMessage("Could not create a plan: ${result.message}")
                    persistProject(withUser.copy(chat = withUser.chat + agent))
                    renderWorkspace()
                }
            }
        }
    }

    private fun persistProject(p: Project): Project {
        var saved = p
        lifecycleScope.launch {
            saved = withContext(Dispatchers.IO) { projectStore.saveProject(p) }
            currentProject = saved
            projects = projects.map { if (it.id == saved.id) saved else it }
        }
        return saved
    }

    private fun saveGeminiKey() {
        val key = binding.geminiKeyInput.text.toString().trim()
        if (key.isEmpty()) { binding.status.text = "Enter a Gemini API key."; return }
        val api = SupabaseApi.get(applicationContext) ?: return
        val session = SupabaseApi.session(applicationContext) ?: run { binding.status.text = "Sign in first."; return }
        lifecycleScope.launch {
            val body = org.json.JSONObject().put("provider", "gemini").put("apiKey", key)
            val res = api.functionCall("user-api-key", body, session)
            if (res.ok) {
                binding.geminiKeyInput.text.clear()
                binding.status.text = "Gemini key saved (encrypted server-side)."
            } else {
                binding.status.text = res.error ?: "Could not save key."
            }
        }
    }

    // ------------------------------------------------------------------
    // Preview via MediaPlayer (from a rendered export or asset)
    // ------------------------------------------------------------------

    private fun showPreview() {
        val p = currentProject ?: return
        val uri = p.lastExportPath?.let { Uri.fromFile(File(it)) } ?: run {
            binding.status.text = "Export first to preview the rendered video."
            return
        }
        try {
            previewPlayer?.release()
            binding.previewSurface.visibility = View.VISIBLE
            binding.previewControls.visibility = View.VISIBLE
            previewPlayer = MediaPlayer().apply {
                setDataSource(this@MainActivity, uri)
                setDisplay(binding.previewSurface.holder)
                setOnPreparedListener {
                    binding.btnPlayPause.text = getString(R.string.pause)
                    it.start()
                    binding.previewSeek.max = it.duration
                }
                setOnCompletionListener {
                    binding.btnPlayPause.text = getString(R.string.play)
                }
                setOnErrorListener { mp, _, _ ->
                    binding.status.text = "Preview playback error."
                    binding.btnPlayPause.text = getString(R.string.play)
                    true
                }
                prepareAsync()
            }
            binding.btnPlayPause.setOnClickListener {
                val mp = previewPlayer ?: return@setOnClickListener
                if (mp.isPlaying) { mp.pause(); binding.btnPlayPause.text = getString(R.string.play) }
                else { mp.start(); binding.btnPlayPause.text = getString(R.string.pause) }
            }
            binding.previewSeek.setOnSeekBarChangeListener(object : android.widget.SeekBar.OnSeekBarChangeListener {
                override fun onProgressChanged(seekBar: android.widget.SeekBar?, progress: Int, fromUser: Boolean) {
                    if (fromUser) previewPlayer?.seekTo(progress)
                    val mp = previewPlayer
                    if (mp != null) {
                        val total = mp.duration / 1000
                        val cur = mp.currentPosition / 1000
                        binding.previewTime.text = "$cur:00 / $total:00"
                    }
                }
                override fun onStartTrackingTouch(seekBar: android.widget.SeekBar?) {}
                override fun onStopTrackingTouch(seekBar: android.widget.SeekBar?) {}
            })
            binding.status.text = "Preview loaded."
        } catch (e: Exception) {
            binding.status.text = "Preview failed: ${e.message}"
        }
    }

    // ------------------------------------------------------------------
    // Export / render
    // ------------------------------------------------------------------

    private fun startExport() {
        val p = currentProject ?: return
        val plan = p.plan ?: run { binding.status.text = "No plan to export."; return }
        if (rendering) return

        val width = plan.width.coerceIn(160, 1920)
        val height = plan.height.coerceIn(160, 1920)
        val fps = 30
        val html = HyperFramesComposition.buildForPlan(plan, p.assets)

        // map plan assets -> render input
        val assetByUri = p.assets.associateBy { it.uri }
        val videoLayers = plan.clips
            .filter { clip -> p.assets.find { it.id == clip.assetId }?.type == MediaType.VIDEO }
            .mapNotNull { clip ->
                val asset = p.assets.find { it.id == clip.assetId } ?: return@mapNotNull null
                com.tornado.videoeditor.rendering.VideoLayerInput(
                    uri = asset.uri,
                    startUs = (clip.start * 1_000_000L).toLong(),
                    durationUs = (clip.duration * 1_000_000L).toLong(),
                )
            }
        val audioTracks = plan.audio.mapNotNull { a ->
            val asset = p.assets.find { it.id == a.assetId } ?: return@mapNotNull null
            com.tornado.videoeditor.rendering.AudioMixer.AudioTrackInput(
                uri = asset.uri,
                startUs = (a.start * 1_000_000L).toLong(),
                volume = a.volume,
            )
        }

        val outFile = File(getExternalFilesDir(android.os.Environment.DIRECTORY_MOVIES), "tornado-${p.name.replace(Regex("[^A-Za-z0-9_-]"), "_")}-${System.currentTimeMillis()}.mp4")

        rendering = true
        binding.btnExport.isEnabled = false
        binding.btnCancelRender.visibility = View.VISIBLE
        binding.progressBar.visibility = View.VISIBLE
        binding.status.text = "Rendering…"

        renderJob = lifecycleScope.launch {
            val outcome = RenderPipeline(this@MainActivity).renderHtmlToMp4(
                activity = this@MainActivity,
                html = html,
                width = width,
                height = height,
                fps = fps,
                durationSec = plan.durationSeconds,
                outFile = outFile,
                withAudio = audioTracks.isNotEmpty(),
                videoLayers = videoLayers,
                audioTracks = audioTracks,
                onProgress = { pr -> binding.progressBar.progress = (pr * 1000).toInt() },
            )
            rendering = false
            binding.btnExport.isEnabled = true
            binding.btnCancelRender.visibility = View.GONE
            binding.progressBar.visibility = View.GONE
            if (outcome.success) {
                val updated = p.copy(lastExportPath = outcome.outputPath, updatedAt = System.currentTimeMillis())
                currentProject = updated
                lifecycleScope.launch { withContext(Dispatchers.IO) { projectStore.saveProject(updated) } }
                binding.status.text = "Export verified: ${outcome.sizeBytes} bytes, " +
                    "${outcome.width}x${outcome.height} @ ${outcome.frameRate}fps, " +
                    "${outcome.durationMs}ms, codec ${outcome.videoCodec}, audio ${outcome.hasAudio}."
                showExportActions(outFile)
            } else {
                binding.status.text = "Export failed: ${outcome.message}"
            }
        }
    }

    private fun cancelRender() {
        renderJob?.cancel()
        rendering = false
        binding.btnExport.isEnabled = true
        binding.btnCancelRender.visibility = View.GONE
        binding.progressBar.visibility = View.GONE
        binding.status.text = "Render cancelled. No output was reported as successful."
    }

    private fun showExportActions(file: File) {
        val save = android.widget.Button(this).apply { text = "Save to Gallery" }
        val share = android.widget.Button(this).apply { text = "Share" }
        val layout = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.VERTICAL
            addView(save)
            addView(share)
        }
        val dialog = android.app.AlertDialog.Builder(this)
            .setTitle("Export complete")
            .setView(layout)
            .setNegativeButton("Close", null)
            .show()
        save.setOnClickListener {
            runCatching {
                val values = android.content.ContentValues().apply {
                    put(MediaStore.Video.Media.DISPLAY_NAME, file.name)
                    put(MediaStore.Video.Media.MIME_TYPE, "video/mp4")
                }
                val resolver = contentResolver
                val uri = resolver.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, values)
                if (uri != null) {
                    resolver.openOutputStream(uri)?.use { out -> file.inputStream().use { it.copyTo(out) } }
                    toast("Saved to Gallery")
                } else toast("Save failed")
            }.onFailure { toast("Save failed: ${it.message}") }
            dialog.dismiss()
        }
        share.setOnClickListener {
            val uri = androidx.core.content.FileProvider.getUriForFile(this, "$packageName.fileprovider", file)
            val intent = Intent(Intent.ACTION_SEND).apply {
                type = "video/mp4"
                putExtra(Intent.EXTRA_STREAM, uri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            exportShareLauncher.launch(Intent.createChooser(intent, "Share video"))
            dialog.dismiss()
        }
    }

    // ------------------------------------------------------------------
    // Auth / refresh / ads (kept from previous verified flows)
    // ------------------------------------------------------------------

    private fun renderAuthMode() {
        val isForgot = authMode == AuthMode.FORGOT
        binding.editConfirmPassword.visibility = if (authMode == AuthMode.SIGN_UP) View.VISIBLE else View.GONE
        binding.forgotGroup.visibility = if (isForgot) View.VISIBLE else View.GONE
        binding.editEmail.visibility = if (isForgot) View.GONE else View.VISIBLE
        binding.editPassword.visibility = if (isForgot) View.GONE else View.VISIBLE
        binding.btnSignIn.visibility = if (isForgot) View.GONE else View.VISIBLE
        binding.btnSignIn.text = getString(if (authMode == AuthMode.SIGN_UP) R.string.sign_up else R.string.sign_in)
        binding.btnAuthModeSignIn.setBackgroundColor(getColor(if (authMode == AuthMode.SIGN_IN) R.color.tornado_accent else R.color.tornado_surface))
        binding.btnAuthModeSignUp.setBackgroundColor(getColor(if (authMode == AuthMode.SIGN_UP) R.color.tornado_accent else R.color.tornado_surface))
        binding.txtAuthMessage.text = ""
        binding.btnForgot.visibility = if (isForgot) View.GONE else View.VISIBLE
    }

    private fun performSignIn() {
        val email = binding.editEmail.text.toString().trim()
        val password = binding.editPassword.text.toString()
        val api = SupabaseApi.get(applicationContext) ?: run { binding.status.text = "Supabase is not configured."; return }
        if (authMode == AuthMode.SIGN_UP) {
            val confirm = binding.editConfirmPassword.text.toString()
            if (password.length < 8) { binding.txtAuthMessage.text = "Password must be at least 8 characters."; return }
            if (password != confirm) { binding.txtAuthMessage.text = "Passwords do not match."; return }
            if (!android.util.Patterns.EMAIL_ADDRESS.matcher(email).matches()) { binding.txtAuthMessage.text = "Enter a valid email address."; return }
        } else {
            if (email.isEmpty() || password.isEmpty()) { binding.txtAuthMessage.text = "Enter email and password."; return }
        }
        if (signingIn) return
        signingIn = true
        binding.btnSignIn.isEnabled = false
        binding.status.text = if (authMode == AuthMode.SIGN_UP) getString(R.string.creating_account) else "Signing in…"
        lifecycleScope.launch {
            val result = withContext(Dispatchers.IO) {
                if (authMode == AuthMode.SIGN_UP) api.signUp(email, password) else api.signIn(email, password).map { it }
            }
            signingIn = false
            binding.btnSignIn.isEnabled = true
            result.fold(
                onSuccess = { session ->
                    if (authMode == AuthMode.SIGN_UP && session == null) {
                        binding.txtAuthMessage.text = "If this address can be registered, a confirmation email has been sent. Confirm your email before signing in."
                        authMode = AuthMode.SIGN_IN
                        renderAuthMode()
                    } else if (session != null) {
                        SupabaseApi.saveSession(applicationContext, session)
                        binding.status.text = "Signed in as ${session.email ?: ""}"
                        refreshAll()
                    }
                },
                onFailure = { e -> binding.txtAuthMessage.text = e.message ?: "Authentication failed" },
            )
        }
    }

    private fun sendPasswordReset() {
        val email = binding.editForgotEmail.text.toString().trim()
        val api = SupabaseApi.get(applicationContext) ?: run { binding.txtAuthMessage.text = "Supabase is not configured."; return }
        if (!android.util.Patterns.EMAIL_ADDRESS.matcher(email).matches()) {
            binding.txtAuthMessage.text = "Enter a valid email address."
            return
        }
        if (signingIn) return
        signingIn = true
        binding.btnSendReset.isEnabled = false
        binding.txtAuthMessage.text = getString(R.string.sending_reset)
        lifecycleScope.launch {
            val result = withContext(Dispatchers.IO) { api.resetPasswordForEmail(email) }
            signingIn = false
            binding.btnSendReset.isEnabled = true
            result.fold(
                onSuccess = { binding.txtAuthMessage.text = getString(R.string.reset_email_sent) },
                onFailure = { e -> binding.txtAuthMessage.text = e.message ?: "Could not send the reset email" },
            )
        }
    }

    private fun refreshAll() {
        val api = SupabaseApi.get(applicationContext)
        val s = SupabaseApi.session(applicationContext)
        if (api == null || s == null) {
            binding.accountGroup.visibility = View.VISIBLE
            binding.signedInGroup.visibility = View.GONE
            binding.creditText.text = "Credits: —"
            binding.adsRemainingText.text = "Ads today: —"
            binding.btnWatchAd.isEnabled = false
            binding.settingsGroup.visibility = View.GONE
            return
        }
        binding.accountGroup.visibility = View.GONE
        binding.signedInGroup.visibility = View.VISIBLE
        binding.settingsGroup.visibility = View.VISIBLE
        binding.signedInEmail.text = s.email ?: "Signed in"
        binding.creditText.text = "Credits: loading…"
        binding.adsRemainingText.text = "Ads today: loading…"

        lifecycleScope.launch {
            val credits = withContext(Dispatchers.IO) { api.getCreditBalance(s) }
            val status = withContext(Dispatchers.IO) { api.getRewardStatus(s) }
            credits.fold(
                onSuccess = { binding.creditText.text = "Credits: $it" },
                onFailure = { binding.creditText.text = "Credits: unavailable" },
            )
            status.fold(
                onSuccess = { st ->
                    uiState = uiState.copy(canWatchAd = st.canWatchAd)
                    binding.adsRemainingText.text = "Ads today: ${st.adsToday}/${st.maxAdsPerDay} · ${st.rewardCreditsPerAd} credits each"
                    binding.btnWatchAd.isEnabled = st.canWatchAd && uiState.stage in setOf(
                        RewardStage.IDLE, RewardStage.VERIFIED, RewardStage.FAILED,
                        RewardStage.UNAVAILABLE, RewardStage.LIMIT_REACHED,
                    )
                },
                onFailure = { binding.adsRemainingText.text = "Ads today: unavailable" },
            )
        }
    }

    private fun startRewardedAdFlow() {
        if (adFlowBusy) return
        val api = SupabaseApi.get(applicationContext) ?: return
        val s = SupabaseApi.session(applicationContext)
        if (s == null) { binding.status.text = "Sign in to watch rewarded ads."; return }
        if (uiState.stage == RewardStage.PENDING_VERIFICATION) { binding.status.text = "Waiting for server verification…"; return }
        adFlowBusy = true
        uiState = RewardFlowMachine.transition(uiState, RewardEvent.RequestAd)
        binding.btnWatchAd.isEnabled = false
        binding.status.text = "Requesting ad attempt…"
        lifecycleScope.launch {
            val attempt = withContext(Dispatchers.IO) { api.createRewardedAdAttempt(s) }
            attempt.fold(
                onSuccess = { a ->
                    if (!a.success) {
                        adFlowBusy = false
                        uiState = RewardFlowMachine.transition(uiState, RewardEvent.LimitReached)
                        binding.status.text = a.error ?: "Rewarded ads are unavailable."
                        refreshAll()
                        return@fold
                    }
                    currentAttemptId = a.attemptId
                    RewardedAdManager.load(applicationContext, getString(R.string.admob_rewarded_unit_id), a.customData ?: "")
                    waitUntilReadyThenShow()
                },
                onFailure = { e ->
                    adFlowBusy = false
                    binding.status.text = e.message ?: "Attempt failed"
                },
            )
        }
    }

    private fun waitUntilReadyThenShow() {
        lifecycleScope.launch {
            var tries = 0
            while (tries < 30 && isActive) {
                when (uiState.stage) {
                    RewardStage.AD_READY -> {
                        if (!RewardedAdManager.showIfReady(this@MainActivity)) {
                            uiState = RewardFlowMachine.transition(uiState, RewardEvent.Unavailable)
                            binding.status.text = uiState.message ?: "Ad unavailable."
                        }
                        adFlowBusy = false
                        return@launch
                    }
                    RewardStage.UNAVAILABLE, RewardStage.FAILED -> { adFlowBusy = false; return@launch }
                    else -> delay(200)
                }
                tries++
            }
            if (isActive) {
                adFlowBusy = false
                uiState = RewardFlowMachine.transition(uiState, RewardEvent.Unavailable)
                binding.status.text = uiState.message ?: "Ad timed out."
            }
        }
    }

    override fun onAdState(state: RewardUiState) {
        uiState = state
        lifecycleScope.launch {
            when (state.stage) {
                RewardStage.AD_READY -> binding.status.text = "Ad ready."
                RewardStage.PENDING_VERIFICATION -> {
                    binding.status.text = "Reward pending server verification…"
                    startVerificationPolling()
                }
                RewardStage.VERIFIED -> binding.status.text = "Credits added."
                RewardStage.UNAVAILABLE, RewardStage.FAILED, RewardStage.LIMIT_REACHED ->
                    binding.status.text = state.message ?: "Ad unavailable."
                else -> Unit
            }
        }
    }

    private fun startVerificationPolling() {
        if (polling) return
        val api = SupabaseApi.get(applicationContext) ?: return
        val s = SupabaseApi.session(applicationContext) ?: return
        polling = true
        lifecycleScope.launch {
            var tries = 0
            while (tries < 30 && isActive) {
                delay(2000)
                val attempts = withContext(Dispatchers.IO) { api.getAttempts(s) }.getOrNull() ?: emptyList()
                val mine = currentAttemptId?.let { id -> attempts.find { it.id == id } }
                if (mine != null && mine.status == "verified") {
                    uiState = RewardFlowMachine.transition(uiState, RewardEvent.VerificationConfirmed)
                    binding.status.text = "Credits added."
                    polling = false
                    refreshAll()
                    return@launch
                }
                if (mine != null && mine.status == "expired") {
                    polling = false
                    binding.status.text = "Verification expired. Contact support if credits are missing."
                    return@launch
                }
                tries++
            }
            if (isActive) { polling = false; binding.status.text = "Still waiting for verification." }
        }
    }

    private fun toast(text: String) {
        Toast.makeText(this, text, Toast.LENGTH_SHORT).show()
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
    }
}
