import * as Location from 'expo-location';
import * as SMS from 'expo-sms';
import { Linking, Alert } from 'react-native';

export const triggerEmergencyAlert = async (smsContacts, callContacts) => {
  try {
    // Step 1: Check if we have contacts
    if ((!smsContacts || smsContacts.length === 0) && (!callContacts || callContacts.length === 0)) {
      Alert.alert('Error', 'No emergency contacts saved. Please add contacts first.');
      return { success: false, error: 'No contacts available' };
    }

    // Step 2: Request location permissions
    console.log('Requesting location permissions...');
    const { status } = await Location.requestForegroundPermissionsAsync();
    
    if (status !== 'granted') {
      Alert.alert('Permission Denied', 'Location permission is required for emergency alerts.');
      return { success: false, error: 'Location permission denied' };
    }

    // Step 3: Get high-accuracy GPS coordinates
    console.log('Getting current location...');
    const location = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });

    const { latitude, longitude } = location.coords;
    console.log(`Location obtained: ${latitude}, ${longitude}`);

    // Step 4: Format SMS message with Google Maps link
    const googleMapsUrl = `https://maps.google.com/?q=${latitude},${longitude}`;
    const message = `EMERGENCY ALERT! I need urgent help. My current location: ${googleMapsUrl}`;
    console.log('Message formatted:', message);

    // Step 5: Check SMS availability
    const isAvailable = await SMS.isAvailableAsync();
    if (!isAvailable) {
      Alert.alert('SMS Not Available', 'SMS is not available on this device.');
      return { success: false, error: 'SMS not available' };
    }

    // Step 6: Send SMS to SMS contacts (don't await to allow phone call to trigger)
    if (smsContacts && smsContacts.length > 0) {
      const phoneNumbers = smsContacts.map(contact => contact.phone);
      console.log('Sending SMS to:', phoneNumbers);

      SMS.sendSMSAsync(phoneNumbers, message).then(({ result }) => {
        console.log('SMS result:', result);
      }).catch(error => {
        console.error('SMS error:', error);
      });
    }

    // Step 7: Trigger phone call to call contacts
    if (callContacts && callContacts.length > 0) {
      // Use first call contact
      const callContact = callContacts[0];
      
      // Format phone number - remove any spaces or special chars
      let phoneNumber = callContact.phone.replace(/\D/g, '');
      
      // Convert 03XXXXXXXXX to +923XXXXXXXXX for international format
      if (phoneNumber.startsWith('03')) {
        phoneNumber = '+92' + phoneNumber.substring(1);
      }
      
      const phoneUrl = `tel:${phoneNumber}`;
      console.log('Opening dialer with URL:', phoneUrl);
      
      try {
        await Linking.openURL(phoneUrl);
      } catch (error) {
        console.error('Failed to open dialer:', error);
      }
    }

    return { success: true, location: { latitude, longitude } };

  } catch (error) {
    console.error('Emergency alert error:', error);
    Alert.alert('Error', `Failed to send emergency alert: ${error.message}`);
    return { success: false, error: error.message };
  }
};
