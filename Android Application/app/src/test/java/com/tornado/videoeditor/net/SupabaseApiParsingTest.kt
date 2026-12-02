package com.tornado.videoeditor.net

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Pure parser tests for SupabaseApi — no network required.
 * Covers the terminal states the UI depends on.
 */
class SupabaseApiParsingTest {

    private val api = SupabaseApi("https://example.supabase.co", "test-key")

    @Test
    fun successResponseParsesSession() {
        val body = """
            {"access_token":"tok_abc","token_type":"bearer","expires_in":3600,"refresh_token":"rf",
             "user":{"id":"user-123","email":"a@b.com"}}
        """.trimIndent()
        val result = api.parseSignInResponse(200, body)
        assertTrue(result.isSuccess)
        val session = result.getOrThrow()
        assertEquals("tok_abc", session.accessToken)
        assertEquals("user-123", session.userId)
        assertEquals("a@b.com", session.email)
    }

    @Test
    fun invalidCredentialsAreMapped() {
        val body = """{"error":"invalid_grant","error_description":"Invalid login credentials"}"""
        val result = api.parseSignInResponse(400, body)
        assertTrue(result.isFailure)
        assertTrue(result.exceptionOrNull()?.message == SupabaseApi.ERR_INVALID_CREDENTIALS)
    }

    @Test
    fun unconfirmedEmailIsMapped() {
        val body = """{"error":"invalid_grant","error_description":"Email not confirmed"}"""
        val result = api.parseSignInResponse(400, body)
        assertTrue(result.isFailure)
        assertTrue(result.exceptionOrNull()?.message == SupabaseApi.ERR_EMAIL_NOT_CONFIRMED)
    }

    @Test
    fun notRegisteredEmailIsMapped() {
        val body = """{"error":"invalid_grant","error_description":"No user found for this email"}"""
        val result = api.parseSignInResponse(400, body)
        assertTrue(result.isFailure)
        assertTrue(result.exceptionOrNull()?.message == SupabaseApi.ERR_EMAIL_NOT_REGISTERED)
    }

    @Test
    fun unauthorizedMapsToSessionExpired() {
        val result = api.parseSignInResponse(401, """{"msg":"invalid JWT"}""")
        assertTrue(result.isFailure)
        assertTrue(result.exceptionOrNull()?.message == SupabaseApi.ERR_UNAUTHORIZED)
    }

    @Test
    fun serverErrorIsMapped() {
        val result = api.parseSignInResponse(503, "")
        assertTrue(result.isFailure)
        assertTrue(result.exceptionOrNull()?.message == SupabaseApi.ERR_SERVER)
    }

    @Test
    fun malformedBodyFallsBackToGenericError() {
        val result = api.parseSignInResponse(200, "not json at all")
        assertTrue(result.isFailure)
        assertTrue(result.exceptionOrNull()?.message == SupabaseApi.ERR_UNKNOWN)
    }

    @Test
    fun emptyTokenIsRejected() {
        val body = """{"access_token":"","user":{"id":"user-1"}}"""
        val result = api.parseSignInResponse(200, body)
        assertTrue(result.isFailure)
    }

    @Test
    fun rewardStatusParses() {
        val json = JSONObject()
            .put("adsToday", 2)
            .put("maxAdsPerDay", 6)
            .put("creditsEarnedToday", 20)
            .put("maxAdCreditsPerDay", 60)
            .put("canWatchAd", true)
            .put("rewardCreditsPerAd", 10)
        val result = api.parseRewardStatus(200, json)
        assertTrue(result.isSuccess)
        val status = result.getOrThrow()
        assertEquals(2, status.adsToday)
        assertEquals(4, status.adsRemaining)
        assertEquals(true, status.canWatchAd)
        assertEquals(10, status.rewardCreditsPerAd)
    }

    @Test
    fun rewardStatusFailureIsResult() {
        val result = api.parseRewardStatus(500, null)
        assertTrue(result.isFailure)
    }
}
