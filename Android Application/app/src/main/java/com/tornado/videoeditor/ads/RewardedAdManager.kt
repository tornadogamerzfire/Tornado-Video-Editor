package com.tornado.videoeditor.ads

import android.app.Activity
import android.content.Context
import android.util.Log
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.FullScreenContentCallback
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.rewarded.RewardedAd
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback
import com.google.android.gms.ads.rewarded.ServerSideVerificationOptions

/**
 * Lifecycle-safe rewarded-ad manager. Loads and caches one rewarded ad at a
 * time, wires the server-side verification custom data, and reports state
 * changes back to the UI via [Listener].
 *
 * Credits are NEVER granted here. The client-side "reward earned" callback only
 * moves the UI into the pending-verification state; the backend grants credits
 * after verifying the AdMob SSV callback.
 */
object RewardedAdManager {

    interface Listener {
        fun onAdState(state: RewardUiState)
    }

    private const val TAG = "RewardedAdManager"

    private var cachedAd: RewardedAd? = null
    private var pendingCustomData: String? = null
    private var listener: Listener? = null
    private var loading = false

    fun setListener(l: Listener?) {
        listener = l
    }

    /**
     * Load a rewarded ad for the given ad unit with the backend-generated
     * SSV custom data. Safe to call repeatedly; replaces any previous ad.
     */
    fun load(context: Context, adUnitId: String, customData: String) {
        if (loading) return
        loading = true
        pendingCustomData = customData
        listener?.onAdState(RewardFlowMachine.transition(RewardUiState(), RewardEvent.AdLoadStarted))

        val request = AdRequest.Builder().build()
        RewardedAd.load(context, adUnitId, request, object : RewardedAdLoadCallback() {
            override fun onAdLoaded(ad: RewardedAd) {
                loading = false
                cachedAd = ad
                ad.setServerSideVerificationOptions(
                    ServerSideVerificationOptions.Builder().setCustomData(customData).build(),
                )
                listener?.onAdState(RewardFlowMachine.transition(RewardUiState(), RewardEvent.AdReady))
            }

            override fun onAdFailedToLoad(error: LoadAdError) {
                loading = false
                cachedAd = null
                Log.w(TAG, "Rewarded ad failed to load: ${error.code} ${error.message}")
                listener?.onAdState(RewardFlowMachine.transition(RewardUiState(), RewardEvent.Unavailable))
            }
        })
    }

    /** Show the cached ad, if ready. Returns true when the ad started showing. */
    fun showIfReady(activity: Activity): Boolean {
        val ad = cachedAd ?: return false
        ad.fullScreenContentCallback = object : FullScreenContentCallback() {
            override fun onAdShowedFullScreenContent() {
                listener?.onAdState(RewardFlowMachine.transition(RewardUiState(), RewardEvent.AdShowStarted))
            }

            override fun onAdDismissedFullScreenContent() {
                cachedAd = null
                listener?.onAdState(RewardFlowMachine.transition(RewardUiState(), RewardEvent.AdDismissed))
            }

            override fun onAdFailedToShowFullScreenContent(error: com.google.android.gms.ads.AdError) {
                cachedAd = null
                Log.w(TAG, "Rewarded ad failed to show: ${error.code} ${error.message}")
                listener?.onAdState(RewardFlowMachine.transition(RewardUiState(), RewardEvent.Unavailable))
            }
        }
        ad.show(activity) {
            // Client-side reward callback. This is NOT proof of a reward; the
            // UI moves to pending verification and waits for the backend.
            listener?.onAdState(RewardFlowMachine.transition(RewardUiState(), RewardEvent.RewardEarned))
            listener?.onAdState(RewardFlowMachine.transition(RewardUiState(), RewardEvent.VerificationPending))
        }
        return true
    }

    fun destroy() {
        cachedAd = null
        listener = null
        loading = false
    }
}
