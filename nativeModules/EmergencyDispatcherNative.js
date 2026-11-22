import { NativeModules, PermissionsAndroid, Platform } from 'react-native';
import * as Location from 'expo-location';

const { EmergencyDispatcherModule } = NativeModules;

export const isNativeDispatcherAvailable = Platform.OS === 'android' && !!EmergencyDispatcherModule;

export const sendNativeSMS = (phoneNumbers, message) => {
  if (!isNativeDispatcherAvailable) {
    return Promise.reject(new Error('Native SMS only available on Android with development build'));
  }
  return EmergencyDispatcherModule.sendSMS(phoneNumbers, message);
};

export const makeNativePhoneCall = (phoneNumber) => {
  if (!isNativeDispatcherAvailable) {
    return Promise.reject(new Error('Native phone call only available on Android with development build'));
  }
  return EmergencyDispatcherModule.makePhoneCall(phoneNumber);
};

export const getNativeBestLocation = async (timeoutMs = 12000) => {
  if (!isNativeDispatcherAvailable || !EmergencyDispatcherModule.getBestLocation) {
    return null;
  }
  return EmergencyDispatcherModule.getBestLocation(timeoutMs);
};

/**
 * Requests every runtime permission the silent SMS / auto-call / background flow needs.
 * Returns { sms, call, location, backgroundLocation } booleans.
 */
export const requestEmergencyPermissions = async () => {
  if (Platform.OS !== 'android') {
    return { sms: false, call: false, location: false, backgroundLocation: false };
  }

  const P = PermissionsAndroid.PERMISSIONS;
  const wanted = [
    P.SEND_SMS,
    P.CALL_PHONE,
    P.READ_PHONE_STATE,
    P.ACCESS_FINE_LOCATION,
    P.ACCESS_COARSE_LOCATION,
  ];
  if (Platform.Version >= 33 && P.POST_NOTIFICATIONS) {
    wanted.push(P.POST_NOTIFICATIONS);
  }

  const results = await PermissionsAndroid.requestMultiple(wanted);
  const granted = (permission) => results[permission] === PermissionsAndroid.RESULTS.GRANTED;
  const location = granted(P.ACCESS_FINE_LOCATION) || granted(P.ACCESS_COARSE_LOCATION);

  let backgroundLocation = false;
  if (location) {
    try {
      // Must be requested after foreground location is already granted (Android 10+).
      const bg = await Location.requestBackgroundPermissionsAsync();
      backgroundLocation = bg.status === 'granted';
    } catch (error) {
      console.log('Background location permission skipped:', error.message);
    }
  }

  return {
    sms: granted(P.SEND_SMS),
    call: granted(P.CALL_PHONE),
    location,
    backgroundLocation,
  };
};
