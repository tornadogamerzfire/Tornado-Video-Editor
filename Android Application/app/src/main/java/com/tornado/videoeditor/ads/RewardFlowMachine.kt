package com.tornado.videoeditor.ads

/**
 * Pure state machine for the rewarded-ad UI flow. Kept free of Android/AdMob
 * dependencies so it is unit-testable.
 */
enum class RewardStage {
    IDLE,
    CREATING_ATTEMPT,
    LOADING_AD,
    AD_READY,
    SHOWING_AD,
    REWARD_EARNED,
    PENDING_VERIFICATION,
    VERIFIED,
    FAILED,
    UNAVAILABLE,
    LIMIT_REACHED,
}

data class RewardUiState(
    val stage: RewardStage = RewardStage.IDLE,
    val message: String? = null,
    val canWatchAd: Boolean = false,
    val hasPendingVerification: Boolean = false,
)

sealed class RewardEvent {
    object RequestAd : RewardEvent()
    data class AttemptCreated(val customData: String) : RewardEvent()
    object AdLoadStarted : RewardEvent()
    object AdReady : RewardEvent()
    object AdShowStarted : RewardEvent()
    object AdDismissed : RewardEvent()
    object RewardEarned : RewardEvent()
    object VerificationPending : RewardEvent()
    object VerificationConfirmed : RewardEvent()
    data class Failed(val reason: String) : RewardEvent()
    object Unavailable : RewardEvent()
    object LimitReached : RewardEvent()
    object Reset : RewardEvent()
}

object RewardFlowMachine {

    fun transition(state: RewardUiState, event: RewardEvent): RewardUiState {
        return when (event) {
            is RewardEvent.RequestAd -> when (state.stage) {
                RewardStage.IDLE, RewardStage.VERIFIED, RewardStage.FAILED,
                RewardStage.UNAVAILABLE, RewardStage.LIMIT_REACHED ->
                    RewardUiState(stage = RewardStage.CREATING_ATTEMPT, canWatchAd = state.canWatchAd)
                else -> state
            }

            is RewardEvent.AttemptCreated ->
                RewardUiState(stage = RewardStage.LOADING_AD, canWatchAd = state.canWatchAd)

            RewardEvent.AdLoadStarted ->
                RewardUiState(stage = RewardStage.LOADING_AD, canWatchAd = state.canWatchAd)

            RewardEvent.AdReady ->
                RewardUiState(stage = RewardStage.AD_READY, canWatchAd = state.canWatchAd)

            RewardEvent.AdShowStarted ->
                RewardUiState(stage = RewardStage.SHOWING_AD, canWatchAd = false)

            RewardEvent.RewardEarned ->
                RewardUiState(stage = RewardStage.REWARD_EARNED, canWatchAd = false)

            RewardEvent.VerificationPending ->
                RewardUiState(stage = RewardStage.PENDING_VERIFICATION, hasPendingVerification = true, canWatchAd = false)

            RewardEvent.VerificationConfirmed ->
                RewardUiState(stage = RewardStage.VERIFIED, message = "Credits added to your balance.", canWatchAd = true)

            is RewardEvent.Failed ->
                RewardUiState(stage = RewardStage.FAILED, message = event.reason, canWatchAd = state.canWatchAd)

            RewardEvent.Unavailable ->
                RewardUiState(stage = RewardStage.UNAVAILABLE, message = "No ad is available right now. Try again later.", canWatchAd = false)

            RewardEvent.LimitReached ->
                RewardUiState(stage = RewardStage.LIMIT_REACHED, message = "Daily rewarded-ad limit reached.", canWatchAd = false)

            RewardEvent.AdDismissed -> when (state.stage) {
                RewardStage.SHOWING_AD -> RewardUiState(stage = RewardStage.IDLE, canWatchAd = state.canWatchAd)
                else -> state
            }

            RewardEvent.Reset -> RewardUiState()
        }
    }
}
