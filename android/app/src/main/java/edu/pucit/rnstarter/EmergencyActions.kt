package edu.pucit.rnstarter

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.os.Handler
import android.os.Looper
import android.telecom.PhoneAccount
import android.telecom.PhoneAccountHandle
import android.telecom.TelecomManager
import android.telephony.SmsManager
import android.telephony.SubscriptionManager
import android.util.Log
import androidx.core.content.ContextCompat
import org.json.JSONArray
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicReference

/**
 * Silent (no user interaction) SMS, phone call and location helpers shared by
 * the JS-facing EmergencyDispatcherModule and the background ShakeDetectorService.
 */
object EmergencyActions {
    private const val TAG = "HifazatEmergency"
    private const val ACTION_SMS_SENT = "edu.pucit.rnstarter.HIFAZAT_SMS_SENT"
    private const val EXTRA_BATCH = "batch"
    private const val EXTRA_NUMBER = "number"
    private const val SMS_RESULT_TIMEOUT_MS = 30_000L
    private const val FRESH_LOCATION_MAX_AGE_MS = 5 * 60_000L
    private const val CACHED_LOCATION_MAX_AGE_MS = 30 * 60_000L

    private const val PREFS_NAME = "hifazat_emergency"
    private const val KEY_SMS_NUMBERS = "sms_numbers"
    private const val KEY_CALL_NUMBER = "call_number"
    private const val KEY_CACHED_LAT = "cached_lat"
    private const val KEY_CACHED_LNG = "cached_lng"
    private const val KEY_CACHED_LOC_TIME = "cached_loc_time"
    const val KEY_MONITORING = "monitoring"
    const val KEY_SENSITIVITY = "sensitivity"

    private val requestCodes = AtomicInteger(0)

    data class SmsResult(
        val sent: Int,
        val failed: Int,
        val unconfirmed: Int,
        val total: Int,
        val error: String? = null
    )

    fun prefs(context: Context): SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun saveContacts(context: Context, smsNumbers: List<String>, callNumber: String?) {
        prefs(context).edit()
            .putString(KEY_SMS_NUMBERS, JSONArray(smsNumbers).toString())
            .putString(KEY_CALL_NUMBER, callNumber)
            .apply()
    }

    fun storedSmsNumbers(context: Context): List<String> {
        val json = prefs(context).getString(KEY_SMS_NUMBERS, null) ?: return emptyList()
        return try {
            val array = JSONArray(json)
            (0 until array.length()).map { array.getString(it) }.filter { it.isNotBlank() }
        } catch (e: Exception) {
            emptyList()
        }
    }

    fun storedCallNumber(context: Context): String? =
        prefs(context).getString(KEY_CALL_NUMBER, null)?.takeIf { it.isNotBlank() }

    fun hasPermission(context: Context, permission: String): Boolean =
        ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

    /** Converts local Pakistani formats (03XXXXXXXXX, 3XXXXXXXXX, 923XXXXXXXXX) to +923XXXXXXXXX. */
    fun normalizePhone(raw: String): String {
        val digits = raw.replace(Regex("[^0-9+]"), "")
        return when {
            digits.startsWith("+") -> digits
            digits.startsWith("0092") -> "+" + digits.substring(2)
            digits.startsWith("03") && digits.length == 11 -> "+92" + digits.substring(1)
            digits.startsWith("92") && digits.length == 12 -> "+$digits"
            digits.startsWith("3") && digits.length == 10 -> "+92$digits"
            else -> digits
        }
    }

    fun buildMessage(location: Location?): String =
        if (location != null) {
            val lat = String.format(Locale.US, "%.6f", location.latitude)
            val lng = String.format(Locale.US, "%.6f", location.longitude)
            "EMERGENCY ALERT! I need urgent help. My current location: https://maps.google.com/?q=$lat,$lng"
        } else {
            "EMERGENCY ALERT! I need urgent help. My location could not be determined."
        }

    @SuppressLint("MissingPermission")
    private fun smsSubscriptionId(context: Context): Int {
        val defaultId = SubscriptionManager.getDefaultSmsSubscriptionId()
        if (defaultId != SubscriptionManager.INVALID_SUBSCRIPTION_ID) return defaultId
        // No default SIM for SMS (dual-SIM "ask every time"): pick the first active SIM
        // so Android doesn't show a SIM chooser dialog.
        if (!hasPermission(context, Manifest.permission.READ_PHONE_STATE)) {
            return SubscriptionManager.INVALID_SUBSCRIPTION_ID
        }
        return try {
            context.getSystemService(SubscriptionManager::class.java)
                ?.activeSubscriptionInfoList
                ?.firstOrNull()
                ?.subscriptionId
                ?: SubscriptionManager.INVALID_SUBSCRIPTION_ID
        } catch (e: SecurityException) {
            SubscriptionManager.INVALID_SUBSCRIPTION_ID
        }
    }

    private fun smsManager(context: Context): SmsManager {
        val subId = smsSubscriptionId(context)
        val hasSub = subId != SubscriptionManager.INVALID_SUBSCRIPTION_ID
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val base = context.getSystemService(SmsManager::class.java)
            if (hasSub) base.createForSubscriptionId(subId) else base
        } else {
            @Suppress("DEPRECATION")
            if (hasSub) SmsManager.getSmsManagerForSubscriptionId(subId) else SmsManager.getDefault()
        }
    }

    /**
     * Sends [message] to every number in the background via the cellular network.
     * Returns immediately; [onComplete] is invoked on the main thread once the radio has
     * reported a sent/failed status for every part, or after a timeout.
     */
    @SuppressLint("MissingPermission")
    fun sendSms(
        context: Context,
        numbers: List<String>,
        message: String,
        onComplete: (SmsResult) -> Unit
    ) {
        val appContext = context.applicationContext
        val targets = numbers.map { normalizePhone(it) }.filter { it.isNotEmpty() }.distinct()

        if (!hasPermission(appContext, Manifest.permission.SEND_SMS)) {
            onComplete(SmsResult(0, targets.size, 0, targets.size, "SEND_SMS permission not granted"))
            return
        }
        if (targets.isEmpty()) {
            onComplete(SmsResult(0, 0, 0, 0, "No phone numbers"))
            return
        }

        val manager = try {
            smsManager(appContext)
        } catch (e: Exception) {
            Log.e(TAG, "SmsManager unavailable", e)
            onComplete(SmsResult(0, targets.size, 0, targets.size, e.message ?: "SmsManager unavailable"))
            return
        }

        val parts = manager.divideMessage(message)
        val batchId = "${System.currentTimeMillis()}-${requestCodes.incrementAndGet()}"
        val remainingParts = ConcurrentHashMap<String, AtomicInteger>()
        val failed = ConcurrentHashMap.newKeySet<String>()
        val finished = AtomicBoolean(false)
        val handler = Handler(Looper.getMainLooper())

        lateinit var receiver: BroadcastReceiver
        lateinit var timeout: Runnable

        val finish: () -> Unit = {
            if (finished.compareAndSet(false, true)) {
                handler.removeCallbacks(timeout)
                try {
                    appContext.unregisterReceiver(receiver)
                } catch (ignored: Exception) {
                }
                val unconfirmed = remainingParts.count { (number, left) -> left.get() > 0 && number !in failed }
                val sent = targets.size - failed.size - unconfirmed
                val result = SmsResult(sent, failed.size, unconfirmed, targets.size)
                Log.i(TAG, "SMS batch $batchId finished: $result")
                onComplete(result)
            }
        }

        receiver = object : BroadcastReceiver() {
            override fun onReceive(ctx: Context, intent: Intent) {
                if (intent.getStringExtra(EXTRA_BATCH) != batchId) return
                val number = intent.getStringExtra(EXTRA_NUMBER) ?: return
                if (resultCode != Activity.RESULT_OK) {
                    Log.w(TAG, "SMS part to $number failed with code $resultCode")
                    failed.add(number)
                }
                remainingParts[number]?.decrementAndGet()
                if (remainingParts.values.all { it.get() <= 0 }) finish()
            }
        }
        timeout = Runnable { finish() }

        ContextCompat.registerReceiver(
            appContext,
            receiver,
            IntentFilter(ACTION_SMS_SENT),
            ContextCompat.RECEIVER_NOT_EXPORTED
        )
        handler.postDelayed(timeout, SMS_RESULT_TIMEOUT_MS)

        for (number in targets) {
            remainingParts[number] = AtomicInteger(parts.size)
            try {
                val sentIntents = ArrayList<PendingIntent>(parts.size)
                repeat(parts.size) {
                    val intent = Intent(ACTION_SMS_SENT)
                        .setPackage(appContext.packageName)
                        .putExtra(EXTRA_BATCH, batchId)
                        .putExtra(EXTRA_NUMBER, number)
                    sentIntents.add(
                        PendingIntent.getBroadcast(
                            appContext,
                            requestCodes.incrementAndGet(),
                            intent,
                            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                        )
                    )
                }
                if (parts.size == 1) {
                    manager.sendTextMessage(number, null, parts[0], sentIntents[0], null)
                } else {
                    manager.sendMultipartTextMessage(number, null, parts, sentIntents, null)
                }
                Log.i(TAG, "SMS queued to $number (${parts.size} part(s))")
            } catch (e: Exception) {
                Log.e(TAG, "Failed to queue SMS to $number", e)
                failed.add(number)
                remainingParts[number]?.set(0)
            }
        }

        if (remainingParts.values.all { it.get() <= 0 }) handler.post { finish() }
    }

    @SuppressLint("MissingPermission")
    private fun outgoingPhoneAccount(context: Context, telecom: TelecomManager): PhoneAccountHandle? {
        if (!hasPermission(context, Manifest.permission.READ_PHONE_STATE)) return null
        return try {
            telecom.getDefaultOutgoingPhoneAccount(PhoneAccount.SCHEME_TEL)
                ?: telecom.callCapablePhoneAccounts.firstOrNull()
        } catch (e: SecurityException) {
            null
        }
    }

    /**
     * Places a real outgoing call without opening the dialer for confirmation.
     * TelecomManager.placeCall is used because, unlike startActivity(ACTION_CALL),
     * it is not blocked when invoked from a background service (Android 10+).
     */
    @SuppressLint("MissingPermission")
    fun placeCall(context: Context, rawNumber: String) {
        val appContext = context.applicationContext
        if (!hasPermission(appContext, Manifest.permission.CALL_PHONE)) {
            throw SecurityException("CALL_PHONE permission not granted")
        }
        val number = normalizePhone(rawNumber)
        require(number.isNotEmpty()) { "Invalid phone number" }
        val uri = Uri.fromParts(PhoneAccount.SCHEME_TEL, number, null)

        val telecom = appContext.getSystemService(TelecomManager::class.java)
        if (telecom != null) {
            val extras = Bundle()
            outgoingPhoneAccount(appContext, telecom)?.let {
                extras.putParcelable(TelecomManager.EXTRA_PHONE_ACCOUNT_HANDLE, it)
            }
            telecom.placeCall(uri, extras)
        } else {
            val intent = Intent(Intent.ACTION_CALL, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            appContext.startActivity(intent)
        }
        Log.i(TAG, "Call placed to $number")
    }

    fun cacheLocation(context: Context, location: Location) {
        prefs(context).edit()
            .putLong(KEY_CACHED_LAT, java.lang.Double.doubleToRawLongBits(location.latitude))
            .putLong(KEY_CACHED_LNG, java.lang.Double.doubleToRawLongBits(location.longitude))
            .putLong(KEY_CACHED_LOC_TIME, location.time.takeIf { it > 0 } ?: System.currentTimeMillis())
            .apply()
    }

    fun readCachedLocation(context: Context): Location? {
        val p = prefs(context)
        if (!p.contains(KEY_CACHED_LAT) || !p.contains(KEY_CACHED_LNG)) return null
        val time = p.getLong(KEY_CACHED_LOC_TIME, 0L)
        if (System.currentTimeMillis() - time > CACHED_LOCATION_MAX_AGE_MS) return null
        return Location("hifazat-cache").apply {
            latitude = java.lang.Double.longBitsToDouble(p.getLong(KEY_CACHED_LAT, 0L))
            longitude = java.lang.Double.longBitsToDouble(p.getLong(KEY_CACHED_LNG, 0L))
            this.time = time
        }
    }

    /** Blocking; must not be called on the main thread. */
    @SuppressLint("MissingPermission")
    fun getBestLocation(context: Context, timeoutMs: Long): Location? {
        val appContext = context.applicationContext
        val hasFine = hasPermission(appContext, Manifest.permission.ACCESS_FINE_LOCATION)
        val hasCoarse = hasPermission(appContext, Manifest.permission.ACCESS_COARSE_LOCATION)
        if (!hasFine && !hasCoarse) {
            Log.w(TAG, "No location permission")
            return readCachedLocation(appContext)
        }

        val lm = appContext.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
            ?: return readCachedLocation(appContext)

        val providers = try {
            lm.getProviders(true)
        } catch (e: Exception) {
            emptyList<String>()
        }

        var bestKnown: Location? = null
        for (provider in providers) {
            val loc = try {
                lm.getLastKnownLocation(provider)
            } catch (e: Exception) {
                null
            } ?: continue
            if (bestKnown == null || isBetterLocation(loc, bestKnown)) bestKnown = loc
        }
        val cached = readCachedLocation(appContext)
        if (cached != null && (bestKnown == null || isBetterLocation(cached, bestKnown))) {
            bestKnown = cached
        }

        // Fresh enough already — skip waiting on GPS.
        if (bestKnown != null && System.currentTimeMillis() - bestKnown.time < FRESH_LOCATION_MAX_AGE_MS) {
            cacheLocation(appContext, bestKnown)
            return bestKnown
        }

        val candidates = linkedSetOf<String>()
        if (hasFine && LocationManager.GPS_PROVIDER in providers) candidates.add(LocationManager.GPS_PROVIDER)
        if (LocationManager.NETWORK_PROVIDER in providers) candidates.add(LocationManager.NETWORK_PROVIDER)
        if (LocationManager.PASSIVE_PROVIDER in providers) candidates.add(LocationManager.PASSIVE_PROVIDER)
        providers.filter { it != LocationManager.PASSIVE_PROVIDER }.forEach { candidates.add(it) }

        if (candidates.isEmpty()) {
            Log.w(TAG, "No enabled location providers")
            return bestKnown
        }

        val latch = CountDownLatch(1)
        val fresh = AtomicReference<Location?>(null)
        val signals = mutableListOf<CancellationSignal>()
        val listeners = mutableListOf<LocationListener>()

        fun consider(loc: Location?) {
            if (loc == null) return
            val current = fresh.get()
            if (current == null || isBetterLocation(loc, current)) {
                fresh.set(loc)
                // Take the first usable fix quickly; keep waiting only if it's very coarse.
                if (loc.accuracy > 0 && loc.accuracy <= 100f) latch.countDown()
            }
        }

        try {
            for (provider in candidates) {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        val signal = CancellationSignal()
                        signals.add(signal)
                        lm.getCurrentLocation(provider, signal, ContextCompat.getMainExecutor(appContext)) { loc ->
                            consider(loc)
                            if (fresh.get() != null) latch.countDown()
                        }
                    } else {
                        val listener = object : LocationListener {
                            override fun onLocationChanged(location: Location) {
                                consider(location)
                                latch.countDown()
                            }

                            @Deprecated("Deprecated in Android")
                            override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
                            override fun onProviderEnabled(provider: String) {}
                            override fun onProviderDisabled(provider: String) {}
                        }
                        listeners.add(listener)
                        @Suppress("DEPRECATION")
                        lm.requestLocationUpdates(provider, 0L, 0f, listener, Looper.getMainLooper())
                    }
                } catch (e: Exception) {
                    Log.w(TAG, "Location request failed for $provider", e)
                }
            }
            latch.await(timeoutMs, TimeUnit.MILLISECONDS)
        } catch (e: Exception) {
            Log.w(TAG, "Fresh location request failed", e)
        } finally {
            signals.forEach { it.cancel() }
            listeners.forEach { listener ->
                try {
                    lm.removeUpdates(listener)
                } catch (_: Exception) {
                }
            }
        }

        val result = fresh.get() ?: bestKnown
        if (result != null) cacheLocation(appContext, result)
        Log.i(TAG, if (result != null) {
            "Location resolved lat=${result.latitude} lng=${result.longitude} acc=${result.accuracy}"
        } else {
            "Location unresolved"
        })
        return result
    }

    private fun isBetterLocation(candidate: Location, current: Location): Boolean {
        val timeDelta = candidate.time - current.time
        if (timeDelta > 2 * 60_000L) return true
        if (timeDelta < -2 * 60_000L) return false
        val accuracyDelta = candidate.accuracy - current.accuracy
        if (accuracyDelta < 0) return true
        if (timeDelta > 0 && accuracyDelta < 200f) return true
        return timeDelta > 0 && !current.hasAccuracy()
    }
}
