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
import android.os.IBinder
import android.os.PowerManager
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.math.sqrt

/**
 * Foreground service that keeps the accelerometer alive while the screen is locked or the
 * app is in the background, and on a confirmed shake sends the emergency SMS and places the
 * emergency call natively (no JS, no user interaction).
 */
class ShakeDetectorService : Service(), SensorEventListener {
    private var sensorManager: SensorManager? = null
    private var accelerometer: Sensor? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private val dispatchExecutor: ExecutorService = Executors.newSingleThreadExecutor()

    private var threshold = 1.78
    private var requiredShakeDurationMs = 2000L

    private var burstStartTime = 0L
    private var lastPeakTime = 0L
    private var peakCount = 0
    private var lastAlertTime = 0L

    private var isMonitoring = false

    companion object {
        private const val TAG = "ShakeDetectorService"
        const val CHANNEL_ID = "hifazat_shake_channel"
        const val NOTIFICATION_ID = 1001
        const val ACTION_START = "edu.pucit.rnstarter.START_SHAKE_DETECTION"
        const val ACTION_STOP = "edu.pucit.rnstarter.STOP_SHAKE_DETECTION"
        const val ACTION_SET_SENSITIVITY = "edu.pucit.rnstarter.SET_SENSITIVITY"
        const val EXTRA_SENSITIVITY = "sensitivity"

        private const val MIN_PEAK_INTERVAL_MS = 120L
        private const val MAX_GAP_BETWEEN_PEAKS_MS = 800L
        private const val MIN_PEAKS = 6
        private const val ALERT_COOLDOWN_MS = 60_000L
        private const val LOCATION_TIMEOUT_MS = 10_000L
    }

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
        sensorManager = getSystemService(Context.SENSOR_SERVICE) as SensorManager
        accelerometer = sensorManager?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val prefs = EmergencyActions.prefs(this)
        // A null intent means Android restarted the sticky service after killing the process.
        val action = intent?.action
            ?: if (prefs.getBoolean(EmergencyActions.KEY_MONITORING, false)) ACTION_START else ACTION_STOP

        try {
            when (action) {
                ACTION_START -> {
                    val sensitivity = intent?.getStringExtra(EXTRA_SENSITIVITY)
                        ?: prefs.getString(EmergencyActions.KEY_SENSITIVITY, "Medium")
                    applySensitivity(sensitivity)
                    if (!startInForeground()) {
                        stopSelf()
                        return START_NOT_STICKY
                    }
                    isMonitoring = true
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
        // Thresholds are in g (1 g = resting gravity)
        when (sensitivity) {
            "Low" -> { threshold = 2.5; requiredShakeDurationMs = 2500L }
            "High" -> { threshold = 1.5; requiredShakeDurationMs = 1500L }
            else -> { threshold = 1.78; requiredShakeDurationMs = 2000L }
        }
    }

    private fun startInForeground(): Boolean {
        val notification = createNotification("Emergency shake detection is running")
        val hasLocation = EmergencyActions.hasPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) ||
            EmergencyActions.hasPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION)
        val type = when {
            Build.VERSION.SDK_INT < Build.VERSION_CODES.Q -> 0
            hasLocation -> ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE -> ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            else -> 0
        }
        return try {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, type)
            true
        } catch (e: Exception) {
            Log.e(TAG, "Unable to start foreground service", e)
            false
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Hifazat Emergency Monitoring",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Continuous shake detection for emergency alerts"
            }
            getSystemService(NotificationManager::class.java)?.createNotificationChannel(channel)
        }
    }

    private fun createNotification(text: String): Notification {
        val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
        val contentIntent = launchIntent?.let {
            PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        }
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Hifazat Active")
            .setContentText(text)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setOngoing(true)
            .setContentIntent(contentIntent)
            .build()
    }

    private fun updateNotification(text: String) {
        try {
            getSystemService(NotificationManager::class.java)?.notify(NOTIFICATION_ID, createNotification(text))
        } catch (e: Exception) {
            Log.w(TAG, "Unable to update notification", e)
        }
    }

    private fun startShakeDetection() {
        if (wakeLock == null) {
            val powerManager = getSystemService(Context.POWER_SERVICE) as PowerManager
            wakeLock = powerManager.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK,
                "hifazat:shake_detection_wake_lock"
            ).apply {
                setReferenceCounted(false)
                acquire()
            }
        }
        sensorManager?.unregisterListener(this)
        sensorManager?.registerListener(this, accelerometer, SensorManager.SENSOR_DELAY_GAME)
    }

    private fun stopShakeDetection() {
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
        if (!isMonitoring || event == null) return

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
            if (sustained && peakCount >= MIN_PEAKS && now - lastAlertTime > ALERT_COOLDOWN_MS) {
                lastAlertTime = now
                resetBurst()
                Log.i(TAG, "Emergency shake confirmed (g=$gForce)")
                dispatchEmergency()
            }
        }
    }

    private fun dispatchEmergency() {
        updateNotification("Shake detected - sending emergency alert...")
        dispatchExecutor.execute {
            try {
                val smsNumbers = EmergencyActions.storedSmsNumbers(this)
                val callNumber = EmergencyActions.storedCallNumber(this)
                if (smsNumbers.isEmpty() && callNumber == null) {
                    Log.w(TAG, "No emergency contacts configured")
                    updateNotification("Shake detected but no emergency contacts are saved")
                    return@execute
                }

                val location = EmergencyActions.getBestLocation(this, LOCATION_TIMEOUT_MS)
                val message = EmergencyActions.buildMessage(location)

                if (smsNumbers.isNotEmpty()) {
                    EmergencyActions.sendSms(this, smsNumbers, message) { result ->
                        updateNotification("Emergency SMS sent to ${result.sent}/${result.total} contact(s)")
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
            }
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        stopShakeDetection()
        dispatchExecutor.shutdown()
        super.onDestroy()
    }
}
