package com.tornado.videoeditor

import android.app.Application

/**
 * Application entry point. The AdMob SDK is initialized once via
 * [com.tornado.videoeditor.ads.AdsInitializer] from the main activity, after
 * User Messaging Platform consent has been resolved. Keeping this class simple
 * avoids Activity/Application context pitfalls in the consent flow.
 */
class TornadoApplication : Application()
