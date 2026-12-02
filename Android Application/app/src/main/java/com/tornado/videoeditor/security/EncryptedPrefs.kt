package com.tornado.videoeditor.security

import android.content.Context
import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import android.util.Log
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * SharedPreferences wrapper that encrypts values with AES-GCM using a key held
 * in the Android Keystore. Used for session tokens. Passwords are never stored.
 *
 * If the Keystore key becomes invalid/unsupported, reads fail closed and the
 * caller re-authenticates; local video projects are unaffected.
 */
object EncryptedPrefs {

    private const val TAG = "EncryptedPrefs"
    private const val KEYSTORE = "AndroidKeyStore"
    private const val KEY_ALIAS = "tornado_session_key"
    private const val PREFS_NAME = "tornado_secure_session"

    private val iv = ByteArray(12)

    @Volatile
    private var cached: SharedPreferences? = null

    fun get(context: Context): SharedPreferences {
        cached?.let { return it }
        synchronized(this) {
            cached?.let { return it }
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            cached = SecurePrefs(prefs, ::getOrCreateKey)
            return cached!!
        }
    }

    private fun getOrCreateKey(): SecretKey {
        val ks = KeyStore.getInstance(KEYSTORE).apply { load(null) }
        (ks.getKey(KEY_ALIAS, null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE)
        generator.init(
            KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .build(),
        )
        return generator.generateKey()
    }

    private class SecurePrefs(
        private val delegate: SharedPreferences,
        private val keyProvider: () -> SecretKey,
    ) : SharedPreferences {

        override fun getAll(): MutableMap<String, Any?> {
            val out = HashMap<String, Any?>()
            for ((k, v) in delegate.all) {
                if (v is String) {
                    val decrypted = decrypt(v)
                    if (decrypted != null) out[k] = decrypted
                }
            }
            return out
        }

        override fun getString(key: String, defValue: String?): String? = decrypt(delegate.getString(key, null)) ?: defValue

        override fun getStringSet(key: String, defValues: MutableSet<String>?): MutableSet<String>? {
            val enc = delegate.getStringSet(key, null) ?: return defValues
            val out = LinkedHashSet<String>()
            enc.forEach { decrypt(it)?.let { v -> out.add(v) } }
            return out
        }

        override fun getInt(key: String, defValue: Int): Int = delegate.getInt(key, defValue)

        override fun getLong(key: String, defValue: Long): Long = delegate.getLong(key, defValue)

        override fun getFloat(key: String, defValue: Float): Float = delegate.getFloat(key, defValue)

        override fun getBoolean(key: String, defValue: Boolean): Boolean = delegate.getBoolean(key, defValue)

        override fun contains(key: String): Boolean = delegate.contains(key)

        override fun edit(): SharedPreferences.Editor = Editor(delegate.edit(), keyProvider)

        override fun registerOnSharedPreferenceChangeListener(l: SharedPreferences.OnSharedPreferenceChangeListener) {
            delegate.registerOnSharedPreferenceChangeListener(l)
        }

        override fun unregisterOnSharedPreferenceChangeListener(l: SharedPreferences.OnSharedPreferenceChangeListener) {
            delegate.unregisterOnSharedPreferenceChangeListener(l)
        }

        private fun decrypt(value: String?): String? {
            if (value == null) return null
            return try {
                val parts = value.split(":")
                if (parts.size != 2) return null
                val cipher = Cipher.getInstance("AES/GCM/NoPadding")
                cipher.init(Cipher.DECRYPT_MODE, keyProvider(), GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP)))
                String(cipher.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)), Charsets.UTF_8)
            } catch (e: Exception) {
                Log.w(TAG, "decrypt failed: ${e.javaClass.simpleName}")
                null
            }
        }

        private class Editor(
            private val delegate: SharedPreferences.Editor,
            private val keyProvider: () -> SecretKey,
        ) : SharedPreferences.Editor {

            private fun encrypt(value: String): String {
                val cipher = Cipher.getInstance("AES/GCM/NoPadding")
                cipher.init(Cipher.ENCRYPT_MODE, keyProvider())
                val ct = cipher.doFinal(value.toByteArray(Charsets.UTF_8))
                val ivB64 = Base64.encodeToString(cipher.iv, Base64.NO_WRAP)
                val ctB64 = Base64.encodeToString(ct, Base64.NO_WRAP)
                return "$ivB64:$ctB64"
            }

            override fun putString(key: String, value: String?): SharedPreferences.Editor {
                delegate.putString(key, value?.let { encrypt(it) })
                return this
            }

            override fun putStringSet(key: String, values: MutableSet<String>?): SharedPreferences.Editor {
                val enc = values?.mapTo(LinkedHashSet()) { encrypt(it) }
                delegate.putStringSet(key, enc)
                return this
            }

            override fun putInt(key: String, value: Int): SharedPreferences.Editor { delegate.putInt(key, value); return this }
            override fun putLong(key: String, value: Long): SharedPreferences.Editor { delegate.putLong(key, value); return this }
            override fun putFloat(key: String, value: Float): SharedPreferences.Editor { delegate.putFloat(key, value); return this }
            override fun putBoolean(key: String, value: Boolean): SharedPreferences.Editor { delegate.putBoolean(key, value); return this }

            override fun remove(key: String): SharedPreferences.Editor { delegate.remove(key); return this }
            override fun clear(): SharedPreferences.Editor { delegate.clear(); return this }
            override fun commit(): Boolean = delegate.commit()
            override fun apply() { delegate.apply() }
        }
    }
}
