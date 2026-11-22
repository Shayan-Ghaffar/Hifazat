package edu.pucit.rnstarter

import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.module.annotations.ReactModule

@ReactModule(name = "ShakeDetectorModule")
class ShakeDetectorModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "ShakeDetectorModule"

    @ReactMethod
    fun startShakeDetection(sensitivity: String, promise: Promise) {
        try {
            EmergencyActions.prefs(reactApplicationContext).edit()
                .putBoolean(EmergencyActions.KEY_MONITORING, true)
                .putString(EmergencyActions.KEY_SENSITIVITY, sensitivity)
                .apply()
            val intent = Intent(reactApplicationContext, ShakeDetectorService::class.java)
                .setAction(ShakeDetectorService.ACTION_START)
                .putExtra(ShakeDetectorService.EXTRA_SENSITIVITY, sensitivity)
            ContextCompat.startForegroundService(reactApplicationContext, intent)
            promise.resolve(true)
        } catch (e: Exception) {
            android.util.Log.e("ShakeDetectorModule", "Error starting shake detection", e)
            promise.reject("START_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun stopShakeDetection(promise: Promise) {
        try {
            EmergencyActions.prefs(reactApplicationContext).edit()
                .putBoolean(EmergencyActions.KEY_MONITORING, false)
                .apply()
            reactApplicationContext.stopService(Intent(reactApplicationContext, ShakeDetectorService::class.java))
            promise.resolve(true)
        } catch (e: Exception) {
            android.util.Log.e("ShakeDetectorModule", "Error stopping shake detection", e)
            promise.reject("STOP_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun setSensitivity(sensitivity: String) {
        try {
            val prefs = EmergencyActions.prefs(reactApplicationContext)
            prefs.edit().putString(EmergencyActions.KEY_SENSITIVITY, sensitivity).apply()
            if (!prefs.getBoolean(EmergencyActions.KEY_MONITORING, false)) return
            val intent = Intent(reactApplicationContext, ShakeDetectorService::class.java)
                .setAction(ShakeDetectorService.ACTION_SET_SENSITIVITY)
                .putExtra(ShakeDetectorService.EXTRA_SENSITIVITY, sensitivity)
            reactApplicationContext.startService(intent)
        } catch (e: Exception) {
            android.util.Log.e("ShakeDetectorModule", "Error setting sensitivity", e)
        }
    }

    @ReactMethod
    fun setEmergencyContacts(smsNumbers: ReadableArray, callNumber: String?) {
        val numbers = (0 until smsNumbers.size()).mapNotNull { smsNumbers.getString(it) }
        EmergencyActions.saveContacts(reactApplicationContext, numbers, callNumber)
    }

    /**
     * Opens the system dialog so the OS won't kill Hifazat while the screen is locked.
     * Returns true if already exempt, false if the dialog was shown.
     */
    @ReactMethod
    fun requestIgnoreBatteryOptimizations(promise: Promise) {
        try {
            val context = reactApplicationContext
            val pm = context.getSystemService(PowerManager::class.java)
            if (pm != null && pm.isIgnoringBatteryOptimizations(context.packageName)) {
                promise.resolve(true)
                return
            }
            val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                data = Uri.parse("package:${context.packageName}")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            promise.resolve(false)
        } catch (e: Exception) {
            android.util.Log.e("ShakeDetectorModule", "Battery optimization request failed", e)
            promise.reject("BATTERY_OPT_ERROR", e.message, e)
        }
    }
}
