package edu.pucit.rnstarter

import android.Manifest
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.module.annotations.ReactModule

@ReactModule(name = "EmergencyDispatcherModule")
class EmergencyDispatcherModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "EmergencyDispatcherModule"

    @ReactMethod
    fun sendSMS(phoneNumbers: ReadableArray, message: String, promise: Promise) {
        try {
            if (!EmergencyActions.hasPermission(reactApplicationContext, Manifest.permission.SEND_SMS)) {
                promise.reject("PERMISSION_DENIED", "SMS permission not granted")
                return
            }

            val numbers = (0 until phoneNumbers.size()).mapNotNull { phoneNumbers.getString(it) }

            EmergencyActions.sendSms(reactApplicationContext, numbers, message) { result ->
                if (result.error != null && result.sent == 0) {
                    promise.reject("SMS_ERROR", result.error)
                    return@sendSms
                }
                val map = Arguments.createMap()
                map.putInt("successCount", result.sent)
                map.putInt("failedCount", result.failed)
                map.putInt("unconfirmedCount", result.unconfirmed)
                map.putInt("totalNumbers", result.total)
                promise.resolve(map)
            }
        } catch (e: Exception) {
            android.util.Log.e("EmergencyDispatcher", "Error in sendSMS", e)
            promise.reject("SMS_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun makePhoneCall(phoneNumber: String, promise: Promise) {
        try {
            if (!EmergencyActions.hasPermission(reactApplicationContext, Manifest.permission.CALL_PHONE)) {
                promise.reject("PERMISSION_DENIED", "Call permission not granted")
                return
            }
            EmergencyActions.placeCall(reactApplicationContext, phoneNumber)
            promise.resolve(null)
        } catch (e: Exception) {
            android.util.Log.e("EmergencyDispatcher", "Error in makePhoneCall", e)
            promise.reject("CALL_ERROR", e.message, e)
        }
    }
}
