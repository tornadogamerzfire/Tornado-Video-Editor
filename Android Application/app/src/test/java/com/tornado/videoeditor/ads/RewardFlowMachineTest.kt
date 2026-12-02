package com.tornado.videoeditor.ads

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class RewardFlowMachineTest {

    @Test
    fun requestAdFromIdleStartsAttemptCreation() {
        val s = RewardFlowMachine.transition(RewardUiState(), RewardEvent.RequestAd)
        assertEquals(RewardStage.CREATING_ATTEMPT, s.stage)
    }

    @Test
    fun clientRewardCallbackNeverMovesToVerified() {
        // The client "reward earned" callback must only move the UI to pending
        // verification. Credits are granted by the backend after SSV.
        var s = RewardFlowMachine.transition(RewardUiState(), RewardEvent.RequestAd)
        s = RewardFlowMachine.transition(s, RewardEvent.AttemptCreated("attempt-1"))
        s = RewardFlowMachine.transition(s, RewardEvent.AdReady)
        s = RewardFlowMachine.transition(s, RewardEvent.AdShowStarted)
        s = RewardFlowMachine.transition(s, RewardEvent.RewardEarned)
        s = RewardFlowMachine.transition(s, RewardEvent.VerificationPending)

        assertEquals(RewardStage.PENDING_VERIFICATION, s.stage)
        assertTrue(s.hasPendingVerification)
        assertNotEquals(RewardStage.VERIFIED, s.stage)
        assertFalse(s.canWatchAd)
    }

    @Test
    fun verificationConfirmedMovesToVerifiedAndReenablesWatching() {
        var s = RewardFlowMachine.transition(RewardUiState(), RewardEvent.RequestAd)
        s = RewardFlowMachine.transition(s, RewardEvent.AttemptCreated("attempt-1"))
        s = RewardFlowMachine.transition(s, RewardEvent.AdReady)
        s = RewardFlowMachine.transition(s, RewardEvent.AdShowStarted)
        s = RewardFlowMachine.transition(s, RewardEvent.RewardEarned)
        s = RewardFlowMachine.transition(s, RewardEvent.VerificationPending)
        s = RewardFlowMachine.transition(s, RewardEvent.VerificationConfirmed)

        assertEquals(RewardStage.VERIFIED, s.stage)
        assertTrue(s.canWatchAd)
        assertFalse(s.hasPendingVerification)
    }

    @Test
    fun requestAdIsIgnoredWhilePendingVerification() {
        var s = RewardFlowMachine.transition(RewardUiState(), RewardEvent.RequestAd)
        s = RewardFlowMachine.transition(s, RewardEvent.AttemptCreated("attempt-1"))
        s = RewardFlowMachine.transition(s, RewardEvent.AdReady)
        s = RewardFlowMachine.transition(s, RewardEvent.AdShowStarted)
        s = RewardFlowMachine.transition(s, RewardEvent.RewardEarned)
        s = RewardFlowMachine.transition(s, RewardEvent.VerificationPending)
        val before = s
        val after = RewardFlowMachine.transition(s, RewardEvent.RequestAd)
        assertEquals(before, after) // no state change
        assertEquals(RewardStage.PENDING_VERIFICATION, after.stage)
    }

    @Test
    fun adDismissedAfterShowingReturnsToIdle() {
        var s = RewardFlowMachine.transition(RewardUiState(), RewardEvent.RequestAd)
        s = RewardFlowMachine.transition(s, RewardEvent.AttemptCreated("attempt-1"))
        s = RewardFlowMachine.transition(s, RewardEvent.AdReady)
        s = RewardFlowMachine.transition(s, RewardEvent.AdShowStarted)
        s = RewardFlowMachine.transition(s, RewardEvent.AdDismissed)
        assertEquals(RewardStage.IDLE, s.stage)
    }

    @Test
    fun dailyLimitReachedDisablesWatching() {
        val s = RewardFlowMachine.transition(RewardUiState(), RewardEvent.LimitReached)
        assertEquals(RewardStage.LIMIT_REACHED, s.stage)
        assertFalse(s.canWatchAd)
    }

    @Test
    fun failureRetainsCurrentCanWatchWhenAllowed() {
        var s = RewardFlowMachine.transition(RewardUiState(), RewardEvent.RequestAd)
        s = RewardFlowMachine.transition(s, RewardEvent.Failed("network"))
        assertEquals(RewardStage.FAILED, s.stage)
        assertTrue(s.message?.isNotEmpty() == true)
    }

    @Test
    fun unavailableNeverAllowsWatching() {
        val s = RewardFlowMachine.transition(RewardUiState(), RewardEvent.Unavailable)
        assertEquals(RewardStage.UNAVAILABLE, s.stage)
        assertFalse(s.canWatchAd)
    }
}
