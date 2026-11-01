import * as TaskManager from 'expo-task-manager';
import * as BackgroundFetch from 'expo-background-fetch';
import { Accelerometer } from 'expo-sensors';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BACKGROUND_SHAKE_TASK = 'background-shake-task';
const STORAGE_KEY = '@hifazat_contacts';

// Sensitivity levels
const SENSITIVITY_LEVELS = {
  Low: { threshold: 2.5, duration: 3000 },
  Medium: { threshold: 1.78, duration: 2500 },
  High: { threshold: 1.2, duration: 2000 }
};

let shakeCount = 0;
let lastShakeTime = 0;
let lastAlertTime = 0;
let isMonitoring = false;
let sensitivity = 'Medium';

// Load monitoring state
const loadState = async () => {
  try {
    const monitoringState = await AsyncStorage.getItem('@hifazat_monitoring');
    const sensitivityState = await AsyncStorage.getItem('@hifazat_sensitivity');
    isMonitoring = monitoringState === 'true';
    sensitivity = sensitivityState || 'Medium';
  } catch (error) {
    console.error('Failed to load state:', error);
  }
};

// Save monitoring state
const saveState = async (monitoring, sens) => {
  try {
    await AsyncStorage.setItem('@hifazat_monitoring', monitoring.toString());
    await AsyncStorage.setItem('@hifazat_sensitivity', sens || 'Medium');
  } catch (error) {
    console.error('Failed to save state:', error);
  }
};

// Load contacts
const loadContacts = async () => {
  try {
    const storedContacts = await AsyncStorage.getItem(STORAGE_KEY);
    if (storedContacts) {
      return JSON.parse(storedContacts);
    }
  } catch (error) {
    console.error('Failed to load contacts:', error);
  }
  return [];
};

// Trigger emergency alert (simplified for background)
const triggerEmergencyAlert = async (contacts) => {
  console.log('Background emergency alert triggered!');
  // In background, we can only log - actual SMS/call requires foreground
  // This would need to be handled by waking up the app or using a native service
  // For now, we'll save a flag that the app can check when it comes to foreground
  await AsyncStorage.setItem('@hifazat_pending_alert', Date.now().toString());
};

// Define the background task
TaskManager.defineTask(BACKGROUND_SHAKE_TASK, async ({ data, error }) => {
  if (error) {
    console.error('Background task error:', error);
    return BackgroundFetch.BackgroundFetchResult.Failed;
  }

  try {
    await loadState();
    
    if (!isMonitoring) {
      return BackgroundFetch.BackgroundFetchResult.NoData;
    }

    console.log('Background shake detection running...');

    // Set up accelerometer listener
    const subscription = Accelerometer.addListener(accelerometerData => {
      const { x, y, z } = accelerometerData;
      const gForce = Math.sqrt(x * x + y * y + z * z);
      
      const threshold = SENSITIVITY_LEVELS[sensitivity].threshold;
      const duration = SENSITIVITY_LEVELS[sensitivity].duration;
      
      if (gForce > threshold) {
        const now = Date.now();
        shakeCount++;
        lastShakeTime = now;
        
        console.log(`Background shake detected! Count: ${shakeCount}, G-Force: ${gForce.toFixed(2)}`);
        
        // Trigger on 3rd shake with cooldown
        if (shakeCount >= 3 && (now - lastAlertTime) > 10000) {
          console.log('Background emergency gesture confirmed!');
          loadContacts().then(contacts => {
            const smsContacts = contacts.filter(c => c.forSMS);
            const callContacts = contacts.filter(c => c.forCall);
            triggerEmergencyAlert(smsContacts.length > 0 ? smsContacts : contacts);
          });
          lastAlertTime = now;
          shakeCount = 0;
          lastShakeTime = 0;
        }
      }
    });

    // Keep listener active for a short time
    await new Promise(resolve => setTimeout(resolve, 5000));
    
    subscription.remove();
    
    // Reset count if too much time passed
    const now = Date.now();
    const duration = SENSITIVITY_LEVELS[sensitivity].duration;
    if (now - lastShakeTime > duration) {
      shakeCount = 0;
    }

    return BackgroundFetch.BackgroundFetchResult.NewData;
  } catch (err) {
    console.error('Background task execution error:', err);
    return BackgroundFetch.BackgroundFetchResult.Failed;
  }
});

// Register and start the background task
export const startBackgroundShakeDetection = async () => {
  try {
    await loadState();
    
    if (!isMonitoring) {
      console.log('Not starting background task - monitoring disabled');
      return;
    }

    const isRegistered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_SHAKE_TASK);
    
    if (!isRegistered) {
      console.log('Registering background shake task...');
      await BackgroundFetch.registerTaskAsync(BACKGROUND_SHAKE_TASK, {
        minimumInterval: 15 * 1000, // 15 seconds
        stopOnTerminate: false,
        startOnBoot: true,
      });
      console.log('Background shake task registered');
    } else {
      console.log('Background shake task already registered');
    }
  } catch (error) {
    console.error('Failed to register background task:', error);
  }
};

// Stop the background task
export const stopBackgroundShakeDetection = async () => {
  try {
    const isRegistered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_SHAKE_TASK);
    
    if (isRegistered) {
      await BackgroundFetch.unregisterTaskAsync(BACKGROUND_SHAKE_TASK);
      console.log('Background shake task unregistered');
    }
  } catch (error) {
    console.error('Failed to unregister background task:', error);
  }
};

// Update monitoring state
export const setMonitoringState = async (enabled, sens = 'Medium') => {
  isMonitoring = enabled;
  sensitivity = sens;
  await saveState(enabled, sens);
  
  if (enabled) {
    await startBackgroundShakeDetection();
  } else {
    await stopBackgroundShakeDetection();
  }
};

// Check for pending alerts from background
export const checkPendingAlert = async () => {
  try {
    const pendingAlert = await AsyncStorage.getItem('@hifazat_pending_alert');
    if (pendingAlert) {
      await AsyncStorage.removeItem('@hifazat_pending_alert');
      return parseInt(pendingAlert);
    }
  } catch (error) {
    console.error('Failed to check pending alert:', error);
  }
  return null;
};
