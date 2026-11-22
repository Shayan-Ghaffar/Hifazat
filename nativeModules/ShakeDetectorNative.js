import { NativeModules, Platform } from 'react-native';

const { ShakeDetectorModule } = NativeModules;

export const isNativeShakeAvailable = Platform.OS === 'android' && !!ShakeDetectorModule;

export const startNativeShakeDetection = async (sensitivity = 'Medium') => {
  if (!isNativeShakeAvailable) return false;
  try {
    return await ShakeDetectorModule.startShakeDetection(sensitivity);
  } catch (error) {
    console.error('Error starting native shake detection:', error);
    return false;
  }
};

export const stopNativeShakeDetection = async () => {
  if (!isNativeShakeAvailable) return false;
  try {
    return await ShakeDetectorModule.stopShakeDetection();
  } catch (error) {
    console.error('Error stopping native shake detection:', error);
    return false;
  }
};

export const setNativeSensitivity = (sensitivity) => {
  if (!isNativeShakeAvailable) return;
  try {
    ShakeDetectorModule.setSensitivity(sensitivity);
  } catch (error) {
    console.error('Error setting native sensitivity:', error);
  }
};

export const syncNativeEmergencyContacts = (smsNumbers, callNumber) => {
  if (!isNativeShakeAvailable) return;
  try {
    ShakeDetectorModule.setEmergencyContacts(smsNumbers, callNumber || null);
  } catch (error) {
    console.error('Error syncing emergency contacts to native:', error);
  }
};

/** Ask Android not to kill the foreground service while the screen is locked. */
export const requestIgnoreBatteryOptimizations = async () => {
  if (!isNativeShakeAvailable || !ShakeDetectorModule.requestIgnoreBatteryOptimizations) {
    return false;
  }
  try {
    return await ShakeDetectorModule.requestIgnoreBatteryOptimizations();
  } catch (error) {
    console.error('Battery optimization request failed:', error);
    return false;
  }
};
