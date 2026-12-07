package com.classpulse.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * SecureStorageBridgePlugin
 *
 * Hardware-backed secure storage using Android KeyStore + AES-256-GCM.
 * Used exclusively for sensitive authentication tokens (never stored in plain localStorage or SharedPreferences).
 * Never logs tokens or sensitive data.
 */
@CapacitorPlugin(name = "SecureStorageBridge")
public class SecureStorageBridgePlugin extends Plugin {

    private static final String TAG = "EduTrackSecureStorage";
    private static final String ANDROID_KEYSTORE = "AndroidKeyStore";
    private static final String KEY_ALIAS = "edutrack_token_keystore_key_v1";
    private static final String PREFS_NAME = "edutrack_secure_vault";
    private static final int GCM_TAG_LENGTH = 128;

    private SecretKey getOrCreateSecretKey() throws Exception {
        KeyStore keyStore = KeyStore.getInstance(ANDROID_KEYSTORE);
        keyStore.load(null);

        if (!keyStore.containsAlias(KEY_ALIAS)) {
            KeyGenerator keyGenerator = KeyGenerator.getInstance(
                KeyProperties.KEY_ALGORITHM_AES,
                ANDROID_KEYSTORE
            );

            KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build();

            keyGenerator.init(spec);
            return keyGenerator.generateKey();
        }

        KeyStore.SecretKeyEntry entry = (KeyStore.SecretKeyEntry) keyStore.getEntry(KEY_ALIAS, null);
        return entry.getSecretKey();
    }

    private void encryptAndStore(String key, String value) throws Exception {
        SecretKey secretKey = getOrCreateSecretKey();
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, secretKey);

        byte[] iv = cipher.getIV();
        byte[] ciphertext = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));

        String ivBase64 = Base64.encodeToString(iv, Base64.NO_WRAP);
        String cipherBase64 = Base64.encodeToString(ciphertext, Base64.NO_WRAP);
        String payload = ivBase64 + ":" + cipherBase64;

        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(key, payload).apply();
    }

    private String getAndDecrypt(String key) throws Exception {
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String payload = prefs.getString(key, null);
        if (payload == null || !payload.contains(":")) {
            return null;
        }

        String[] parts = payload.split(":", 2);
        if (parts.length != 2) {
            return null;
        }

        byte[] iv = Base64.decode(parts[0], Base64.NO_WRAP);
        byte[] ciphertext = Base64.decode(parts[1], Base64.NO_WRAP);

        SecretKey secretKey = getOrCreateSecretKey();
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        GCMParameterSpec spec = new GCMParameterSpec(GCM_TAG_LENGTH, iv);
        cipher.init(Cipher.DECRYPT_MODE, secretKey, spec);

        byte[] plaintext = cipher.doFinal(ciphertext);
        return new String(plaintext, StandardCharsets.UTF_8);
    }

    private void removeFromStore(String key) {
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().remove(key).apply();
    }

    private void clearStore() {
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().clear().apply();
    }

    @PluginMethod
    public void setSecureItem(PluginCall call) {
        String key = call.getString("key");
        String value = call.getString("value");

        if (key == null || value == null) {
            call.reject("Key and value are required");
            return;
        }

        try {
            encryptAndStore(key, value);
            JSObject ret = new JSObject();
            ret.put("success", true);
            call.resolve(ret);
        } catch (Exception e) {
            Log.e(TAG, "Failed to securely store key: " + key + " (sensitive value withheld)");
            call.reject("Secure storage encryption failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void getSecureItem(PluginCall call) {
        String key = call.getString("key");
        if (key == null) {
            call.reject("Key is required");
            return;
        }

        try {
            String decryptedValue = getAndDecrypt(key);
            JSObject ret = new JSObject();
            ret.put("value", decryptedValue);
            call.resolve(ret);
        } catch (Exception e) {
            Log.e(TAG, "Failed to retrieve secure key: " + key);
            call.reject("Secure storage decryption failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void removeSecureItem(PluginCall call) {
        String key = call.getString("key");
        if (key == null) {
            call.reject("Key is required");
            return;
        }

        try {
            removeFromStore(key);
            JSObject ret = new JSObject();
            ret.put("success", true);
            call.resolve(ret);
        } catch (Exception e) {
            Log.e(TAG, "Failed to remove secure key: " + key);
            call.reject("Secure storage removal failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void clearSecureItems(PluginCall call) {
        try {
            clearStore();
            JSObject ret = new JSObject();
            ret.put("success", true);
            call.resolve(ret);
        } catch (Exception e) {
            Log.e(TAG, "Failed to clear secure storage");
            call.reject("Secure storage clear failed: " + e.getMessage());
        }
    }
}
