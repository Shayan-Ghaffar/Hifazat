package edu.pucit.rnstarter

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.core.content.ContextCompat

/**
 * Restarts shake monitoring after boot / app update when the user left monitoring ON.
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        if (action != Intent.ACTION_BOOT_COMPLETED &&
            action != Intent.ACTION_LOCKED_BOOT_COMPLETED &&
            action != Intent.ACTION_MY_PACKAGE_REPLACED
        ) {
            return
        }

        val prefs = EmergencyActions.prefs(context)
        if (!prefs.getBoolean(EmergencyActions.KEY_MONITORING, false)) return

        val sensitivity = prefs.getString(EmergencyActions.KEY_SENSITIVITY, "Medium")
        val serviceIntent = Intent(context, ShakeDetectorService::class.java)
            .setAction(ShakeDetectorService.ACTION_START)
            .putExtra(ShakeDetectorService.EXTRA_SENSITIVITY, sensitivity)

        try {
            ContextCompat.startForegroundService(context, serviceIntent)
            Log.i("HifazatBoot", "Restarted shake monitoring after $action")
        } catch (e: Exception) {
            Log.e("HifazatBoot", "Failed to restart shake monitoring", e)
        }
    }
}
