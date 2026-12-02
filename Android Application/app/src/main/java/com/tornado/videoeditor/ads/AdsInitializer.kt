package com.tornado.videoeditor.ads

import android.app.Activity
import android.util.Log
import com.google.android.gms.ads.MobileAds
import com.google.android.ump.ConsentForm
import com.google.android.ump.ConsentInformation
import com.google.android.ump.ConsentRequestParameters
import com.google.android.ump.FormError
import com.google.android.ump.UserMessagingPlatform

/**
 * Resolves UMP consent and initializes the AdMob SDK exactly once per process.
 * If consent cannot be resolved (offline/error), ads simply stay unavailable;
 * the rest of the app remains fully functional.
 */
object AdsInitializer {

    private const val TAG = "AdsInitializer"
    private var sdkInitialized = false

    /**
     * Called from an Activity when ads may be needed. Runs the UMP consent
     * update flow, then (only when ads may be requested) initializes the SDK.
     */
    fun ensureReady(activity: Activity) {
        val consentInformation = UserMessagingPlatform.getConsentInformation(activity)
        val params = ConsentRequestParameters.Builder().build()

        consentInformation.requestConsentInfoUpdate(
            activity,
            params,
            object : ConsentInformation.OnConsentInfoUpdateSuccessListener {
                override fun onConsentInfoUpdateSuccess() {
                    if (consentInformation.canRequestAds()) {
                        initializeSdk(activity)
                    } else {
                        UserMessagingPlatform.loadAndShowConsentFormIfRequired(
                            activity,
                            object : ConsentForm.OnConsentFormDismissedListener {
                                override fun onConsentFormDismissed(error: FormError?) {
                                    if (error != null) {
                                        Log.w(TAG, "Consent form dismissed with error ${error.errorCode}")
                                    }
                                    initializeSdk(activity)
                                }
                            },
                        )
                    }
                }
            },
            object : ConsentInformation.OnConsentInfoUpdateFailureListener {
                override fun onConsentInfoUpdateFailure(error: FormError) {
                    Log.w(TAG, "Consent info update failed: ${error.errorCode} ${error.message}")
                    initializeSdk(activity)
                }
            },
        )
    }

    private fun initializeSdk(activity: Activity) {
        if (sdkInitialized) return
        sdkInitialized = true
        MobileAds.initialize(activity) { status ->
            Log.i(TAG, "AdMob SDK initialized: ${status.adapterStatusMap.size} adapters")
        }
    }
}
