import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { triggerEmergencyAlert as dispatchEmergencyAlert } from '../utils/emergencyDispatcher';
import {
  isBackgroundDetectionAvailable,
  startBackgroundShakeDetection,
  stopBackgroundShakeDetection,
  updateSensitivity as updateBackgroundSensitivity,
  syncEmergencyContacts,
} from '../services/backgroundTask';
import { requestEmergencyPermissions } from '../nativeModules/EmergencyDispatcherNative';
import { Alert } from 'react-native';

const EmergencyContext = createContext();

export const useEmergency = () => {
  const context = useContext(EmergencyContext);
  if (!context) {
    throw new Error('useEmergency must be used within an EmergencyProvider');
  }
  return context;
};

const STORAGE_KEY = '@hifazat_contacts';
const MONITORING_KEY = '@hifazat_monitoring';
const SENSITIVITY_KEY = '@hifazat_sensitivity';

export const EmergencyProvider = ({ children }) => {
  const [contacts, setContacts] = useState([]);
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [sensitivity, setSensitivity] = useState('Medium');

  useEffect(() => {
    loadContacts();
    loadMonitoringState();
  }, []);

  // The native background service reads contacts from native storage, so keep it in sync.
  useEffect(() => {
    syncEmergencyContacts(getSMSContacts(), getCallContacts());
  }, [contacts]);

  const loadMonitoringState = async () => {
    try {
      const [[, storedMonitoring], [, storedSensitivity]] = await AsyncStorage.multiGet([MONITORING_KEY, SENSITIVITY_KEY]);
      const level = storedSensitivity || 'Medium';
      setSensitivity(level);
      if (storedMonitoring === 'true') {
        setIsMonitoring(true);
        if (isBackgroundDetectionAvailable) await startBackgroundShakeDetection(level);
      }
    } catch (error) {
      console.error('Failed to load monitoring state:', error);
    }
  };

  const loadContacts = async () => {
    try {
      const storedContacts = await AsyncStorage.getItem(STORAGE_KEY);
      if (storedContacts) {
        const parsedContacts = JSON.parse(storedContacts);
        setContacts(parsedContacts);
      }
    } catch (error) {
      console.error('Failed to load contacts:', error);
    }
  };

  const saveContacts = async (newContacts) => {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(newContacts));
      setContacts(newContacts);
    } catch (error) {
      console.error('Failed to save contacts:', error);
    }
  };

  const addContact = (name, phone) => {
    if (contacts.length >= 3) {
      return { success: false, error: 'Maximum 3 contacts allowed' };
    }

    // Validate Pakistani phone number format
    const phoneRegex = /^(03[0-9]{9}|(\+92)?3[0-9]{9})$/;
    if (!phoneRegex.test(phone)) {
      return { success: false, error: 'Invalid phone number format. Use 03XXXXXXXXX or +923XXXXXXXXX' };
    }

    const hasCallContact = contacts.some((c) => c.forCall);
    const newContact = {
      id: Date.now().toString(),
      name: name.trim(),
      phone: phone.trim(),
      isPrimary: contacts.length === 0,
      // SMS can go to all 3; call is exclusive to one contact.
      forSMS: true,
      forCall: !hasCallContact,
    };

    const newContacts = [...contacts, newContact];
    saveContacts(newContacts);
    return { success: true };
  };

  const removeContact = (id) => {
    const newContacts = contacts.filter((contact) => contact.id !== id);
    if (newContacts.length > 0 && !newContacts.some((c) => c.isPrimary)) {
      newContacts[0].isPrimary = true;
    }
    // Keep exactly one call target if we still have contacts.
    if (newContacts.length > 0 && !newContacts.some((c) => c.forCall)) {
      const primary = newContacts.find((c) => c.isPrimary) || newContacts[0];
      primary.forCall = true;
    }
    saveContacts(newContacts);
  };

  const updateContact = (id, name, phone) => {
    const phoneRegex = /^(03[0-9]{9}|(\+92)?3[0-9]{9})$/;
    if (!name.trim() || !phone.trim()) {
      return { success: false, error: 'Please enter both name and phone number' };
    }
    if (!phoneRegex.test(phone.trim())) {
      return { success: false, error: 'Invalid phone number format. Use 03XXXXXXXXX or +923XXXXXXXXX' };
    }
    const newContacts = contacts.map((contact) =>
      contact.id === id
        ? { ...contact, name: name.trim(), phone: phone.trim() }
        : contact
    );
    saveContacts(newContacts);
    return { success: true };
  };

  const setPrimaryContact = (id) => {
    const newContacts = contacts.map(contact => ({
      ...contact,
      isPrimary: contact.id === id
    }));
    saveContacts(newContacts);
  };

  const toggleSMSContact = (id) => {
    const contact = contacts.find((c) => c.id === id);
    if (!contact) return;

    // Independent per-contact toggle — all 3 can receive SMS asynchronously.
    saveContacts(
      contacts.map((c) => (c.id === id ? { ...c, forSMS: !c.forSMS } : c))
    );
  };

  const toggleCallContact = (id) => {
    const contact = contacts.find((c) => c.id === id);
    if (!contact) return;

    // Exactly one call target: selecting a contact turns the others off.
    if (!contact.forCall) {
      saveContacts(contacts.map((c) => ({ ...c, forCall: c.id === id })));
    } else {
      saveContacts(contacts.map((c) => (c.id === id ? { ...c, forCall: false } : c)));
    }
  };

  const getPrimaryContacts = () => {
    return contacts.filter(contact => contact.isPrimary);
  };

  const getSMSContacts = () => {
    return contacts.filter(contact => contact.forSMS);
  };

  // Primary contact first so the emergency call goes to them
  const getCallContacts = () => {
    return contacts
      .filter(contact => contact.forCall)
      .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
  };

  const toggleMonitoring = async () => {
    const newState = !isMonitoring;

    if (newState && isBackgroundDetectionAvailable) {
      const granted = await requestEmergencyPermissions();
      if (!granted.sms || !granted.call) {
        Alert.alert(
          'Permissions Required',
          'Hifazat needs SMS and Phone permissions to alert your contacts automatically. Please allow them and try again.'
        );
        return;
      }
      if (!granted.location) {
        Alert.alert('Location Disabled', 'Alerts will be sent without your location until location permission is allowed.');
      } else if (!granted.backgroundLocation) {
        Alert.alert(
          'Allow Location All the Time',
          'Open Settings → Apps → Hifazat → Permissions → Location → Allow all the time. Otherwise locked-screen alerts may not include a map link.'
        );
      }
      syncEmergencyContacts(getSMSContacts(), getCallContacts());
      const started = await startBackgroundShakeDetection(sensitivity);
      if (!started) {
        Alert.alert('Error', 'Could not start background monitoring.');
        return;
      }
    } else if (!newState && isBackgroundDetectionAvailable) {
      await stopBackgroundShakeDetection();
    }

    setIsMonitoring(newState);
    AsyncStorage.setItem(MONITORING_KEY, String(newState));
  };

  const updateSensitivity = (newSensitivity) => {
    setSensitivity(newSensitivity);
    updateBackgroundSensitivity(newSensitivity);
    AsyncStorage.setItem(SENSITIVITY_KEY, newSensitivity);
  };

  const triggerEmergencyAlert = async () => {
    const smsContacts = getSMSContacts();
    const callContacts = getCallContacts();
    
    const result = await dispatchEmergencyAlert(smsContacts, callContacts);
    return result;
  };

  return (
    <EmergencyContext.Provider
      value={{
        contacts,
        isMonitoring,
        sensitivity,
        addContact,
        updateContact,
        removeContact,
        setPrimaryContact,
        toggleSMSContact,
        toggleCallContact,
        getPrimaryContacts,
        getSMSContacts,
        getCallContacts,
        toggleMonitoring,
        updateSensitivity,
        triggerEmergencyAlert
      }}
    >
      {children}
    </EmergencyContext.Provider>
  );
};
