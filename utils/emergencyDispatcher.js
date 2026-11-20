import * as Location from 'expo-location';
import * as SMS from 'expo-sms';
import { Linking, Alert } from 'react-native';
import {
  sendNativeSMS,
  makeNativePhoneCall,
  isNativeDispatcherAvailable,
  requestEmergencyPermissions,
} from '../nativeModules/EmergencyDispatcherNative';
import { buildEmergencyMessage, describeDispatchResult, withTimeout } from './emergencyMessage';

const LOCATION_TIMEOUT_MS = 10000;

const getEmergencyLocation = async () => {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return null;
  } catch (error) {
    console.log('Location permission request failed:', error.message);
    return null;
  }

  try {
    const position = await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      LOCATION_TIMEOUT_MS,
      'GPS fix'
    );
    return position.coords;
  } catch (error) {
    console.log('Fresh GPS fix unavailable, using last known location:', error.message);
    try {
      const last = await Location.getLastKnownPositionAsync();
      return last ? last.coords : null;
    } catch {
      return null;
    }
  }
};

// Fallbacks for builds without the native module (e.g. Expo Go); these open the
// SMS composer / dialer and therefore need the user to confirm.
const fallbackSMS = async (phoneNumbers, message) => {
  if (!(await SMS.isAvailableAsync())) throw new Error('SMS not available on this device');
  await SMS.sendSMSAsync(phoneNumbers, message);
  return null;
};

const fallbackCall = (phoneNumber) => Linking.openURL(`tel:${phoneNumber}`);

export const triggerEmergencyAlert = async (smsContacts, callContacts, { silent = false } = {}) => {
  try {
    const smsNumbers = (smsContacts || []).map((contact) => contact.phone);
    const callNumber = callContacts && callContacts.length > 0 ? callContacts[0].phone : null;

    if (smsNumbers.length === 0 && !callNumber) {
      if (!silent) Alert.alert('Error', 'No emergency contacts saved. Please add contacts first.');
      return { success: false, error: 'No contacts available' };
    }

    const useNative = isNativeDispatcherAvailable;
    if (useNative) {
      await requestEmergencyPermissions();
    } else {
      console.warn('Native dispatcher unavailable - falling back to SMS composer and dialer (requires user interaction).');
    }

    const coords = await getEmergencyLocation();
    const message = buildEmergencyMessage(coords);
    console.log('Dispatching emergency alert:', message);

    // Both are started without awaiting each other: the SMS is handed to the radio first,
    // then the call is placed while SMS delivery confirmations arrive in the background.
    const smsPromise = smsNumbers.length > 0
      ? (useNative ? sendNativeSMS(smsNumbers, message) : fallbackSMS(smsNumbers, message))
      : Promise.resolve(null);
    const callPromise = callNumber
      ? (useNative ? makeNativePhoneCall(callNumber) : fallbackCall(callNumber))
      : Promise.resolve(null);

    const [smsOutcome, callOutcome] = await Promise.allSettled([smsPromise, callPromise]);

    const smsResult = smsOutcome.status === 'fulfilled' ? smsOutcome.value : null;
    const smsError = smsOutcome.status === 'rejected' ? smsOutcome.reason?.message || String(smsOutcome.reason) : null;
    const callError = callOutcome.status === 'rejected' ? callOutcome.reason?.message || String(callOutcome.reason) : null;

    console.log('Emergency dispatch result:', { smsResult, smsError, callError });

    if (!silent && useNative) {
      Alert.alert(
        smsError || callError ? 'Emergency Alert (partial)' : 'Emergency Alert Sent',
        describeDispatchResult({ smsResult, smsError, callNumber, callError, hasLocation: !!coords })
      );
    }

    return {
      success: !smsError && !callError,
      location: coords ? { latitude: coords.latitude, longitude: coords.longitude } : null,
      smsResult,
      smsError,
      callError,
    };
  } catch (error) {
    console.error('Emergency alert error:', error);
    if (!silent) Alert.alert('Error', `Failed to send emergency alert: ${error.message}`);
    return { success: false, error: error.message };
  }
};
