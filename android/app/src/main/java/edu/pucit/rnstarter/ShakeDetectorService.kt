package edu.pucit.rnstarter

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.sqrt

/**
 * Foreground service that keeps the accelerometer alive while the screen is locked or the
 * app is in the background, and on a confirmed strong shake sends the emergency SMS and
 * places the emergency call natively (no JS, no user interaction).
 *
 * The ongoing "Hifazat Active" notification is required by Android for background sensing —
 * if it disappears, monitoring has stopped.
 */
class ShakeDetectorService : Service(), SensorEventListener {
    private var sensorManager: SensorManager? = null
    private var accelerometer: Sensor? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private val dispatchExecutor: ExecutorService = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())
    private val dispatchInFlight = AtomicBoolean(false)

    // Units: g (1.0 = phone resting). High is intentionally very easy to trigger.
    private var threshold = 1.7
    private var requiredShakeDurationMs = 1200L
    private var minPeaks = 5

    private var burstStartTime = 0L
    private var lastPeakTime = 0L
    private var peakCount = 0
    private var lastAlertTime = 0L

    private var isMonitoring = false

    companion object {
        private const val TAG = "ShakeDetectorService"
        const val CHANNEL_ID = "hifazat_shake_channel_v2"
        const val NOTIFICATION_ID = 1001
        const val ACTION_START = "edu.pucit.rnstarter.START_SHAKE_DETECTION"
        const val ACTION_STOP = "edu.pucit.rnstarter.STOP_SHAKE_DETECTION"
        const val ACTION_SET_SENSITIVITY = "edu.pucit.rnstarter.SET_SENSITIVITY"
        const val ACTION_RESTART_IF_NEEDED = "edu.pucit.rnstarter.RESTART_IF_NEEDED"
        const val EXTRA_SENSITIVITY = "sensitivity"

        private const val MIN_PEAK_INTERVAL_MS = 60L
        private const val MAX_GAP_BETWEEN_PEAKS_MS = 700L
        private const val ALERT_COOLDOWN_MS = 15_000L
        private const val LOCATION_TIMEOUT_MS = 12_000L
        private const val WATCHDOG_INTERVAL_MS = 12_000L
        private const val LOCATION_CACHE_INTERVAL_MS = 45_000L
        private const val REARM_AFTER_DISPATCH_MS = 2_000L
    }

    private val watchdogRunnable = object : Runnable {
        override fun run() {
            if (!isMonitoring) return
            ensureWakeLock()
            registerAccelerometer()
            startInForeground(createNotification("Emergency shake detection is running"))
            mainHandler.postDelayed(this, WATCHDOG_INTERVAL_MS)
        }
    }

    private val locationCacheRunnable = object : Runnable {
        override fun run() {
            if (!isMonitoring) return
            dispatchExecutor.execute {
                try {
                    EmergencyActions.getBestLocation(this@ShakeDetectorService, 8_000L)
                } catch (e: Exception) {
                    Log.w(TAG, "Background location cache failed", e)
                }
            }
            mainHandler.postDelayed(this, LOCATION_CACHE_INTERVAL_MS)
        }
    }

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
        sensorManager = getSystemService(Context.SENSOR_SERVICE) as SensorManager
        accelerometer = sensorManager?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER, true)
            ?: sensorManager?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val prefs = EmergencyActions.prefs(this)
        val action = intent?.action
            ?: if (prefs.getBoolean(EmergencyActions.KEY_MONITORING, false)) ACTION_START else ACTION_STOP

        try {
            when (action) {
                ACTION_START, ACTION_RESTART_IF_NEEDED -> {
                    if (action == ACTION_RESTART_IF_NEEDED &&
                        !prefs.getBoolean(EmergencyActions.KEY_MONITORING, false)
                    ) {
                        stopSelf()
                        return START_NOT_STICKY
                    }
                    val sensitivity = intent?.getStringExtra(EXTRA_SENSITIVITY)
                        ?: prefs.getString(EmergencyActions.KEY_SENSITIVITY, "Medium")
                    applySensitivity(sensitivity)
                    if (!startInForeground(createNotification("Emergency shake detection is running"))) {
                        stopSelf()
                        return START_NOT_STICKY
                    }
                    isMonitoring = true
                    prefs.edit().putBoolean(EmergencyActions.KEY_MONITORING, true).apply()
                    startShakeDetection()
                }
                ACTION_STOP -> {
                    isMonitoring = false
                    stopShakeDetection()
                    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
                    stopSelf()
                    return START_NOT_STICKY
                }
                ACTION_SET_SENSITIVITY -> {
                    applySensitivity(intent?.getStringExtra(EXTRA_SENSITIVITY))
                    if (!isMonitoring) stopSelf()
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error in onStartCommand", e)
        }
        return START_STICKY
    }

    private fun applySensitivity(sensitivity: String?) {
        // High = little shake; Low = deliberate hard shake.
        when (sensitivity) {
            "High" -> { threshold = 1.35; requiredShakeDurationMs = 700L; minPeaks = 3 }
            "Low" -> { threshold = 2.4; requiredShakeDurationMs = 2000L; minPeaks = 7 }
            else -> { threshold = 1.7; requiredShakeDurationMs = 1200L; minPeaks = 5 }
        }
        EmergencyActions.prefs(this).edit()
            .putString(EmergencyActions.KEY_SENSITIVITY, sensitivity ?: "Medium")
            .apply()
        Log.i(TAG, "Sensitivity=$sensitivity threshold=${threshold}g duration=${requiredShakeDurationMs}ms peaks=$minPeaks")
    }

    private fun startInForeground(notification: Notification): Boolean {
        val type = when {
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE ->
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q -> {
                val hasLocation = EmergencyActions.hasPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) ||
                    EmergencyActions.hasPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION)
                if (hasLocation) ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION else 0
            }
            else -> 0
        }
        return try {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, type)
            true
        } catch (e: Exception) {
            Log.e(TAG, "Unable to start foreground service", e)
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ServiceCompat.startForeground(
                        this,
                        NOTIFICATION_ID,
                        notification,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
                    )
                } else {
                    startForeground(NOTIFICATION_ID, notification)
                }
                true
            } catch (e2: Exception) {
                Log.e(TAG, "Foreground service fallback also failed", e2)
                false
            }
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = getSystemService(NotificationManager::class.java) ?: return
            // Drop the old low-importance channel if present.
            manager.deleteNotificationChannel("hifazat_shake_channel")
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Hifazat Emergency Monitoring",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Must stay visible while monitoring — removing it stops shake detection"
                setShowBadge(false)
                setSound(null, null)
            }
            manager.createNotificationChannel(channel)
        }
    }

    private fun createNotification(text: String): Notification {
        val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
        val contentIntent = launchIntent?.let {
            PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        }
        // If the user somehow clears the notification, restart monitoring.
        val restartIntent = Intent(this, ShakeDetectorService::class.java)
            .setAction(ACTION_RESTART_IF_NEEDED)
        val deleteIntent = PendingIntent.getService(
            this,
            1,
            restartIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Hifazat Active")
            .setContentText(text)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setOngoing(true)
            .setAutoCancel(false)
            .setOnlyAlertOnce(true)
            .setContentIntent(contentIntent)
            .setDeleteIntent(deleteIntent)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .build()
    }

    private fun updateNotification(text: String) {
        try {
            startInForeground(createNotification(text))
        } catch (e: Exception) {
            Log.w(TAG, "Unable to update notification", e)
        }
    }

    private fun ensureWakeLock() {
        if (wakeLock?.isHeld == true) return
        val powerManager = getSystemService(Context.POWER_SERVICE) as PowerManager
        wakeLock?.let { if (it.isHeld) it.release() }
        wakeLock = powerManager.newWakeLock(
            PowerManager.PARTIAL_WAKE_LOCK,
            "hifazat:shake_detection_wake_lock"
        ).apply {
            setReferenceCounted(false)
            acquire()
        }
    }

    private fun registerAccelerometer() {
        val sensor = accelerometer ?: return
        sensorManager?.unregisterListener(this)
        sensorManager?.registerListener(this, sensor, SensorManager.SENSOR_DELAY_GAME, 0)
    }

    private fun startShakeDetection() {
        ensureWakeLock()
        registerAccelerometer()
        mainHandler.removeCallbacks(watchdogRunnable)
        mainHandler.removeCallbacks(locationCacheRunnable)
        mainHandler.postDelayed(watchdogRunnable, WATCHDOG_INTERVAL_MS)
        // Warm the location cache immediately so emergency SMS has coordinates.
        mainHandler.post(locationCacheRunnable)
    }

    private fun stopShakeDetection() {
        mainHandler.removeCallbacks(watchdogRunnable)
        mainHandler.removeCallbacks(locationCacheRunnable)
        sensorManager?.unregisterListener(this)
        wakeLock?.let { if (it.isHeld) it.release() }
        wakeLock = null
        resetBurst()
    }

    private fun resetBurst() {
        burstStartTime = 0L
        lastPeakTime = 0L
        peakCount = 0
    }

    override fun onSensorChanged(event: SensorEvent?) {
        if (!isMonitoring || event == null || dispatchInFlight.get()) return

        val x = event.values[0]
        val y = event.values[1]
        val z = event.values[2]
        val gForce = sqrt(x * x + y * y + z * z) / SensorManager.GRAVITY_EARTH
        val now = System.currentTimeMillis()

        if (lastPeakTime != 0L && now - lastPeakTime > MAX_GAP_BETWEEN_PEAKS_MS) resetBurst()

        if (gForce > threshold && now - lastPeakTime >= MIN_PEAK_INTERVAL_MS) {
            if (peakCount == 0) burstStartTime = now
            peakCount++
            lastPeakTime = now

            val sustained = now - burstStartTime >= requiredShakeDurationMs
            if (sustained && peakCount >= minPeaks && now - lastAlertTime > ALERT_COOLDOWN_MS) {
                lastAlertTime = now
                resetBurst()
                Log.i(TAG, "Emergency shake confirmed (g=$gForce, threshold=$threshold)")
                dispatchEmergency()
            }
        }
    }

    private fun dispatchEmergency() {
        if (!dispatchInFlight.compareAndSet(false, true)) return
        updateNotification("Shake detected — sending emergency alert…")
        dispatchExecutor.execute {
            try {
                val smsNumbers = EmergencyActions.storedSmsNumbers(this)
                val callNumber = EmergencyActions.storedCallNumber(this)
                if (smsNumbers.isEmpty() && callNumber == null) {
                    Log.w(TAG, "No emergency contacts configured")
                    mainHandler.post {
                        updateNotification("No emergency contacts saved — add contacts in the app")
                    }
                    return@execute
                }

                val location = EmergencyActions.getBestLocation(this, LOCATION_TIMEOUT_MS)
                val message = EmergencyActions.buildMessage(location)

                if (smsNumbers.isNotEmpty()) {
                    EmergencyActions.sendSms(this, smsNumbers, message) { result ->
                        Log.i(TAG, "SMS result: $result")
                    }
                }

                if (callNumber != null) {
                    try {
                        EmergencyActions.placeCall(this, callNumber)
                    } catch (e: Exception) {
                        Log.e(TAG, "Emergency call failed", e)
                    }
                }
            } catch (e: Exception) {
                Log.e(TAG, "Emergency dispatch failed", e)
            } finally {
                // Re-arm sensing after the call UI takes over — otherwise a second shake never fires.
                mainHandler.postDelayed({
                    dispatchInFlight.set(false)
                    if (isMonitoring) {
                        ensureWakeLock()
                        registerAccelerometer()
                        updateNotification("Ready — shake again for another alert")
                        mainHandler.postDelayed({
                            if (isMonitoring) {
                                updateNotification("Emergency shake detection is running")
                            }
                        }, 8_000L)
                    }
                }, REARM_AFTER_DISPATCH_MS)
            }
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onTaskRemoved(rootIntent: Intent?) {
        super.onTaskRemoved(rootIntent)
        // App swiped away from recents — keep monitoring if the user left it on.
        if (EmergencyActions.prefs(this).getBoolean(EmergencyActions.KEY_MONITORING, false)) {
            val restart = Intent(applicationContext, ShakeDetectorService::class.java)
                .setAction(ACTION_RESTART_IF_NEEDED)
            try {
                androidx.core.content.ContextCompat.startForegroundService(applicationContext, restart)
            } catch (e: Exception) {
                Log.e(TAG, "Failed to restart after task removed", e)
            }
        }
    }

    override fun onDestroy() {
        val shouldRestart = EmergencyActions.prefs(this).getBoolean(EmergencyActions.KEY_MONITORING, false)
        isMonitoring = false
        stopShakeDetection()
        dispatchExecutor.shutdown()
        super.onDestroy()
        if (shouldRestart) {
            val restart = Intent(applicationContext, ShakeDetectorService::class.java)
                .setAction(ACTION_RESTART_IF_NEEDED)
            try {
                androidx.core.content.ContextCompat.startForegroundService(applicationContext, restart)
            } catch (e: Exception) {
                Log.e(TAG, "Failed to restart after destroy", e)
            }
        }
    }
}
