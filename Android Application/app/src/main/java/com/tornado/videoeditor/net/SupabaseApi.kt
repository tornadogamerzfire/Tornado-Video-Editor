package com.tornado.videoeditor.net

import android.content.Context
import android.util.Log
import com.tornado.videoeditor.BuildConfig
import com.tornado.videoeditor.security.EncryptedPrefs
import org.json.JSONObject
import java.io.BufferedReader
import java.io.IOException
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.SocketTimeoutException
import java.net.URL
import java.net.UnknownHostException
import javax.net.ssl.SSLException

/**
 * Minimal Supabase client used by the Android app.
 *
 * - Direct table reads (credit balance) use the public REST API with the
 *   publishable key and the user JWT (RLS protects the rows).
 * - All privileged operations (creating rewarded-ad attempts, refreshing
 *   reward status) go through Supabase Edge Functions.
 *
 * The service-role key, Gemini keys, and encryption keys NEVER appear here.
 *
 * Network layer guarantee: every public method returns a [Result] and never
 * throws a transport exception. All IOException/timeout/DNS/TLS failures are
 * converted into user-facing typed errors so callers always receive a
 * terminal state (success or failure).
 */
class SupabaseApi internal constructor(
    private val baseUrl: String,
    private val publishableKey: String,
) {
    companion object {
        const val TAG = "SupabaseApi"

        const val ERR_NETWORK = "Network error. Check your internet connection and try again."
        const val ERR_TIMEOUT = "Request timed out. Please try again."
        const val ERR_INVALID_CREDENTIALS = "Invalid login credentials. Check your email and password."
        const val ERR_EMAIL_NOT_CONFIRMED = "Email not confirmed. Verify your inbox and confirm your email before signing in."
        const val ERR_EMAIL_NOT_REGISTERED = "No account found for this email. Please create an account first."
        const val ERR_UNAUTHORIZED = "Session expired. Please sign in again."
        const val ERR_SERVER = "Authentication service error. Please try again later."
        const val ERR_UNKNOWN = "Unexpected error. Please try again."

        private const val PREF_NAME = "tornado_session"
        private const val KEY_ACCESS_TOKEN = "access_token"
        private const val KEY_USER_ID = "user_id"
        private const val KEY_EMAIL = "email"

        private var instance: SupabaseApi? = null

        fun get(context: Context): SupabaseApi? {
            if (BuildConfig.SUPABASE_PUBLISHABLE_KEY.isBlank()) return null
            if (instance == null) {
                instance = SupabaseApi(
                    BuildConfig.SUPABASE_URL.trimEnd('/'),
                    BuildConfig.SUPABASE_PUBLISHABLE_KEY,
                )
            }
            return instance
        }

        /** Session is stored in Android Keystore-backed encrypted prefs (not plaintext). */
        fun session(context: Context): Session? {
            val prefs = EncryptedPrefs.get(context)
            val token = prefs.getString(KEY_ACCESS_TOKEN, null) ?: return null
            val userId = prefs.getString(KEY_USER_ID, null) ?: return null
            return Session(token, userId, prefs.getString(KEY_EMAIL, null))
        }

        fun saveSession(context: Context, session: Session) {
            val prefs = EncryptedPrefs.get(context)
            prefs.edit()
                .putString(KEY_ACCESS_TOKEN, session.accessToken)
                .putString(KEY_USER_ID, session.userId)
                .putString(KEY_EMAIL, session.email ?: "")
                .apply()
        }

        fun clearSession(context: Context) {
            EncryptedPrefs.get(context).edit().clear().apply()
        }
    }

    data class Session(
        val accessToken: String,
        val userId: String,
        val email: String?,
    )

    data class RewardStatus(
        val adsToday: Int,
        val maxAdsPerDay: Int,
        val creditsEarnedToday: Int,
        val maxAdCreditsPerDay: Int,
        val canWatchAd: Boolean,
        val rewardCreditsPerAd: Int,
    ) {
        val adsRemaining: Int get() = (maxAdsPerDay - adsToday).coerceAtLeast(0)
    }

    data class AttemptResult(
        val success: Boolean,
        val attemptId: String?,
        val customData: String?,
        val expiresAt: String?,
        val error: String?,
    )

    data class AttemptStatus(
        val id: String,
        val status: String,
        val createdAt: String,
        val expiresAt: String,
    )

    /** Terminal network outcome. Never carries passwords or tokens in [error]. */
    private data class NetResponse(
        val code: Int,
        val json: JSONObject?,
        val rawBody: String?,
        val error: String?,
        val unauthorized: Boolean = false,
    )

    private fun requestJson(
        method: String,
        path: String,
        body: JSONObject? = null,
        session: Session? = null,
    ): NetResponse {
        var conn: HttpURLConnection? = null
        try {
            conn = URL("$baseUrl$path").openConnection() as HttpURLConnection
            conn.requestMethod = method
            conn.connectTimeout = 15_000
            conn.readTimeout = 15_000
            conn.setRequestProperty("apikey", publishableKey)
            conn.setRequestProperty("Content-Type", "application/json")
            conn.setRequestProperty("Accept", "application/json")
            if (session != null) {
                conn.setRequestProperty("Authorization", "Bearer ${session.accessToken}")
            }
            if (body != null) {
                conn.doOutput = true
                conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            }

            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.let {
                BufferedReader(InputStreamReader(it, Charsets.UTF_8)).use { r -> r.readText() }
            } ?: ""
            val json = if (text.isBlank()) null else runCatching { JSONObject(text) }.getOrNull()
            return NetResponse(code = code, json = json, rawBody = text, error = null, unauthorized = code == 401)
        } catch (e: SocketTimeoutException) {
            Log.w(TAG, "request timeout: $method $path")
            return NetResponse(code = -1, json = null, rawBody = null, error = ERR_TIMEOUT)
        } catch (e: UnknownHostException) {
            Log.w(TAG, "dns failure: $method $path")
            return NetResponse(code = -1, json = null, rawBody = null, error = ERR_NETWORK)
        } catch (e: SSLException) {
            Log.w(TAG, "tls failure: $method $path")
            return NetResponse(code = -1, json = null, rawBody = null, error = ERR_NETWORK)
        } catch (e: IOException) {
            Log.w(TAG, "io failure: $method $path (${e.javaClass.simpleName})")
            return NetResponse(code = -1, json = null, rawBody = null, error = ERR_NETWORK)
        } catch (e: Exception) {
            Log.w(TAG, "unexpected request failure: $method $path (${e.javaClass.simpleName})")
            return NetResponse(code = -1, json = null, rawBody = null, error = ERR_UNKNOWN)
        } finally {
            conn?.disconnect()
        }
    }

    // ------------------------------------------------------------------
    // Pure parsers (unit-testable without a network)
    // ------------------------------------------------------------------

    /** Parse the Auth token response into a session. */
    fun parseSignInResponse(status: Int, body: String?): Result<Session> {
        val json = if (body.isNullOrBlank()) null else runCatching { JSONObject(body) }.getOrNull()
        if (status == 200 && json != null && json.has("access_token")) {
            val userId = json.optJSONObject("user")?.optString("id") ?: ""
            val accessToken = json.getString("access_token")
            if (userId.isNotEmpty() && accessToken.isNotEmpty()) {
                return Result.success(
                    Session(
                        accessToken = accessToken,
                        userId = userId,
                        email = json.optJSONObject("user")?.optString("email"),
                    ),
                )
            }
            return Result.failure(Exception(ERR_UNKNOWN))
        }
        val raw = json?.optString("error_description") ?: json?.optString("msg") ?: ""
        val message = when {
            raw.contains("Email not confirmed", ignoreCase = true) -> ERR_EMAIL_NOT_CONFIRMED
            raw.contains("Invalid login credentials", ignoreCase = true) -> ERR_INVALID_CREDENTIALS
            raw.contains("not registered", ignoreCase = true) || raw.contains("No user found", ignoreCase = true) ->
                ERR_EMAIL_NOT_REGISTERED
            status == 401 -> ERR_UNAUTHORIZED
            status == 0 -> ERR_NETWORK
            status in 500..599 -> ERR_SERVER
            status in 200..299 -> ERR_UNKNOWN
            else -> raw.ifBlank { "$ERR_UNKNOWN (HTTP $status)" }
        }
        return Result.failure(Exception(message))
    }

    /** Parse the reward status Edge Function response. */
    fun parseRewardStatus(status: Int, json: JSONObject?): Result<RewardStatus> {
        if (status == 200 && json != null) {
            return Result.success(
                RewardStatus(
                    adsToday = json.optInt("adsToday", 0),
                    maxAdsPerDay = json.optInt("maxAdsPerDay", 6),
                    creditsEarnedToday = json.optInt("creditsEarnedToday", 0),
                    maxAdCreditsPerDay = json.optInt("maxAdCreditsPerDay", 60),
                    canWatchAd = json.optBoolean("canWatchAd", false),
                    rewardCreditsPerAd = json.optInt("rewardCreditsPerAd", 10),
                ),
            )
        }
        val reason = json?.optString("error") ?: "Reward status failed (HTTP $status)"
        return Result.failure(Exception(reason))
    }

    // ------------------------------------------------------------------
    // Network calls (always return Result; never throw)
    // ------------------------------------------------------------------

    /**
     * Create an account via Supabase Auth. If email confirmation is enabled the
     * response has no session; the user must verify before signing in.
     */
    fun signUp(email: String, password: String): Result<Session?> {
        val body = JSONObject()
            .put("email", email.trim())
            .put("password", password)
        val response = requestJson("POST", "/auth/v1/signup", body)
        if (response.error != null) return Result.failure(Exception(response.error))
        if (response.code == 200 && response.json != null) {
            val sessionJson = response.json.optJSONObject("session")
            if (sessionJson != null && sessionJson.has("access_token")) {
                return Result.success(
                    Session(
                        accessToken = sessionJson.getString("access_token"),
                        userId = sessionJson.optJSONObject("user")?.optString("id") ?: "",
                        email = email.trim(),
                    ),
                )
            }
            // Session-null: confirmation required (or signup accepted).
            return Result.success(null)
        }
        val raw = response.json?.optString("msg") ?: response.json?.optString("error_description") ?: ""
        val message = when {
            raw.contains("already registered", ignoreCase = true) ->
                "An account with this email may already exist. Try signing in or using the forgot-password flow."
            response.code in 500..599 -> ERR_SERVER
            else -> raw.ifBlank { "Account creation failed (HTTP ${response.code})" }
        }
        return Result.failure(Exception(message))
    }

    /** Request a password reset email via Supabase Auth (generic response). */
    fun resetPasswordForEmail(email: String): Result<Unit> {
        val body = JSONObject().put("email", email.trim())
        val response = requestJson("POST", "/auth/v1/recover", body)
        if (response.error != null) return Result.failure(Exception(response.error))
        if (response.code in 200..299) return Result.success(Unit)
        return Result.failure(Exception(response.json?.optString("msg") ?: "Could not send the reset email (HTTP ${response.code})"))
    }

    /** Email/password sign-in via Supabase Auth. */
    fun signIn(email: String, password: String): Result<Session> {
        val body = JSONObject()
            .put("email", email.trim())
            .put("password", password)
        val response = requestJson("POST", "/auth/v1/token?grant_type=password", body)
        if (response.error != null) {
            return Result.failure(Exception(response.error))
        }
        return parseSignInResponse(response.code, response.rawBody)
    }

    /** Read the user's credit balance through RLS-protected REST. */
    fun getCreditBalance(session: Session): Result<Int> {
        val path = "/rest/v1/credit_accounts?select=balance&user_id=eq.${session.userId}"
        val response = requestJson("GET", path, session = session)
        if (response.error != null) return Result.failure(Exception(response.error))
        if (response.unauthorized) return Result.failure(Exception(ERR_UNAUTHORIZED))
        if (response.code == 200 && response.json != null) {
            return Result.success(response.json.optInt("balance", 0))
        }
        return Result.failure(Exception("Could not read credit balance (HTTP ${response.code})"))
    }

    /** Reward status + daily limits from the rewarded-ad Edge Function. */
    fun getRewardStatus(session: Session): Result<RewardStatus> {
        val response = requestJson("GET", "/functions/v1/rewarded-ad", session = session)
        if (response.error != null) return Result.failure(Exception(response.error))
        if (response.unauthorized) return Result.failure(Exception(ERR_UNAUTHORIZED))
        return parseRewardStatus(response.code, response.json)
    }

    /** Create a one-time rewarded-ad attempt (server-verified later via SSV). */
    fun createRewardedAdAttempt(session: Session): Result<AttemptResult> {
        val response = requestJson("POST", "/functions/v1/rewarded-ad", JSONObject(), session)
        if (response.error != null) {
            return Result.success(AttemptResult(false, null, null, null, response.error))
        }
        if (response.unauthorized) {
            return Result.success(AttemptResult(false, null, null, null, ERR_UNAUTHORIZED))
        }
        if (response.code in 200..299 && response.json != null && response.json.optBoolean("success", false)) {
            return Result.success(
                AttemptResult(
                    success = true,
                    attemptId = response.json.optString("attemptId"),
                    customData = response.json.optString("customData"),
                    expiresAt = response.json.optString("expiresAt"),
                    error = null,
                ),
            )
        }
        return Result.success(
            AttemptResult(
                success = false,
                attemptId = null,
                customData = null,
                expiresAt = null,
                error = response.json?.optString("error") ?: "Attempt failed (HTTP ${response.code})",
            ),
        )
    }

    /** Generic authenticated Edge Function call. */
    data class FunctionResponse(
        val ok: Boolean,
        val code: Int,
        val json: JSONObject?,
        val error: String?,
    )

    fun functionCall(name: String, body: JSONObject, session: Session): FunctionResponse {
        val response = requestJson("POST", "/functions/v1/$name", body, session)
        if (response.error != null) return FunctionResponse(false, response.code, null, response.error)
        if (response.unauthorized) return FunctionResponse(false, 401, null, ERR_UNAUTHORIZED)
        if (response.code in 200..299) return FunctionResponse(true, response.code, response.json, null)
        return FunctionResponse(false, response.code, response.json, response.json?.optString("error") ?: "Function failed (HTTP ${response.code})")
    }

    /** List this user's recent attempts to detect backend verification results. */
    fun getAttempts(session: Session): Result<List<AttemptStatus>> {
        val response = requestJson("GET", "/functions/v1/rewarded-ad", session = session)
        if (response.error != null) return Result.failure(Exception(response.error))
        if (response.unauthorized) return Result.failure(Exception(ERR_UNAUTHORIZED))
        if (response.code == 200 && response.json != null) {
            val list = mutableListOf<AttemptStatus>()
            val attempts = response.json.optJSONArray("attempts")
            if (attempts != null) {
                for (i in 0 until attempts.length()) {
                    val o = attempts.getJSONObject(i)
                    list.add(
                        AttemptStatus(
                            id = o.optString("id"),
                            status = o.optString("status"),
                            createdAt = o.optString("createdAt"),
                            expiresAt = o.optString("expiresAt"),
                        ),
                    )
                }
            }
            return Result.success(list)
        }
        return Result.failure(Exception("Could not read attempts (HTTP ${response.code})"))
    }
}
