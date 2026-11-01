import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { triggerEmergencyAlert as dispatchEmergencyAlert } from '../utils/emergencyDispatcher';
import { setMonitoringState, checkPendingAlert } from '../services/backgroundShakeService';

const EmergencyContext = createContext();

export const useEmergency = () => {
  const context = useContext(EmergencyContext);
  if (!context) {
    throw new Error('useEmergency must be used within an EmergencyProvider');
  }
  return context;
};

const STORAGE_KEY = '@hifazat_contacts';

export const EmergencyProvider = ({ children }) => {
  const [contacts, setContacts] = useState([]);
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [sensitivity, setSensitivity] = useState('Medium');

  // Load contacts and check for pending alerts on mount
  useEffect(() => {
    loadContacts();
    checkPendingAlert().then(timestamp => {
      if (timestamp) {
        console.log('Found pending background alert from:', new Date(timestamp));
        // Optionally trigger alert or show notification
      }
    });
  }, []);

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

    const newContact = {
      id: Date.now().toString(),
      name: name.trim(),
      phone: phone.trim(),
      isPrimary: contacts.length === 0,
      forSMS: true,
      forCall: true
    };

    const newContacts = [...contacts, newContact];
    saveContacts(newContacts);
    return { success: true };
  };

  const removeContact = (id) => {
    const newContacts = contacts.filter(contact => contact.id !== id);
    // If primary was removed, make first contact primary
    if (newContacts.length > 0 && !newContacts.some(c => c.isPrimary)) {
      newContacts[0].isPrimary = true;
    }
    saveContacts(newContacts);
  };

  const setPrimaryContact = (id) => {
    const newContacts = contacts.map(contact => ({
      ...contact,
      isPrimary: contact.id === id
    }));
    saveContacts(newContacts);
  };

  const toggleSMSContact = (id) => {
    const contact = contacts.find(c => c.id === id);
    if (!contact) return;

    // If turning on, turn off for all other contacts
    if (!contact.forSMS) {
      const newContacts = contacts.map(c => ({
        ...c,
        forSMS: c.id === id
      }));
      saveContacts(newContacts);
    } else {
      // If turning off, just toggle this one
      const newContacts = contacts.map(c => ({
        ...c,
        forSMS: c.id === id ? false : c.forSMS
      }));
      saveContacts(newContacts);
    }
  };

  const toggleCallContact = (id) => {
    const contact = contacts.find(c => c.id === id);
    if (!contact) return;

    // If turning on, turn off for all other contacts
    if (!contact.forCall) {
      const newContacts = contacts.map(c => ({
        ...c,
        forCall: c.id === id
      }));
      saveContacts(newContacts);
    } else {
      // If turning off, just toggle this one
      const newContacts = contacts.map(c => ({
        ...c,
        forCall: c.id === id ? false : c.forCall
      }));
      saveContacts(newContacts);
    }
  };

  const getPrimaryContacts = () => {
    return contacts.filter(contact => contact.isPrimary);
  };

  const getSMSContacts = () => {
    return contacts.filter(contact => contact.forSMS);
  };

  const getCallContacts = () => {
    return contacts.filter(contact => contact.forCall);
  };

  const toggleMonitoring = async () => {
    const newState = !isMonitoring;
    setIsMonitoring(newState);
    await setMonitoringState(newState, sensitivity);
  };

  const updateSensitivity = async (newSensitivity) => {
    setSensitivity(newSensitivity);
    if (isMonitoring) {
      await setMonitoringState(true, newSensitivity);
    }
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
