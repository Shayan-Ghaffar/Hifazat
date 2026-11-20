import { NativeModules, PermissionsAndroid, Platform } from 'react-native';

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

/**
 * Requests every runtime permission the silent SMS / auto-call / background flow needs.
 * Returns { sms, call, location } booleans.
 */
export const requestEmergencyPermissions = async () => {
  if (Platform.OS !== 'android') {
    return { sms: false, call: false, location: false };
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

  return {
    sms: granted(P.SEND_SMS),
    call: granted(P.CALL_PHONE),
    location: granted(P.ACCESS_FINE_LOCATION) || granted(P.ACCESS_COARSE_LOCATION),
  };
};
