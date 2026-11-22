// Background shake detection runs in a native Android foreground service (ShakeDetectorService).
// expo-sensors pauses the accelerometer when the app is backgrounded, so a JS background task
// cannot detect shakes while the screen is locked.
import {
  isNativeShakeAvailable,
  startNativeShakeDetection,
  stopNativeShakeDetection,
  setNativeSensitivity,
  syncNativeEmergencyContacts,
  requestIgnoreBatteryOptimizations,
} from '../nativeModules/ShakeDetectorNative';

export const isBackgroundDetectionAvailable = isNativeShakeAvailable;

export const startBackgroundShakeDetection = async (sensitivity = 'Medium') => {
  // Without this, many OEMs pause the accelerometer / kill the service when locked.
  await requestIgnoreBatteryOptimizations();
  return startNativeShakeDetection(sensitivity);
};

export const stopBackgroundShakeDetection = () => stopNativeShakeDetection();

export const updateSensitivity = (sensitivity) => setNativeSensitivity(sensitivity);

export const syncEmergencyContacts = (smsContacts, callContacts) => {
  const smsNumbers = smsContacts.map((contact) => contact.phone);
  const callNumber = callContacts.length > 0 ? callContacts[0].phone : null;
  syncNativeEmergencyContacts(smsNumbers, callNumber);
};
