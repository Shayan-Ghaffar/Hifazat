import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Alert,
} from 'react-native';
import { useEmergency } from '../context/EmergencyContext';

const ContactsScreen = ({ navigation }) => {
  const { contacts, addContact, removeContact, setPrimaryContact, toggleSMSContact, toggleCallContact } = useEmergency();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');

  const handleAddContact = () => {
    if (!name.trim() || !phone.trim()) {
      Alert.alert('Error', 'Please enter both name and phone number');
      return;
    }

    const result = addContact(name, phone);
    
    if (result.success) {
      setName('');
      setPhone('');
      Alert.alert('Success', 'Contact added successfully');
    } else {
      Alert.alert('Error', result.error);
    }
  };

  const handleRemoveContact = (contact) => {
    Alert.alert(
      'Remove Contact',
      `Are you sure you want to remove ${contact.name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => removeContact(contact.id),
        },
      ]
    );
  };

  const handleSetPrimary = (contact) => {
    setPrimaryContact(contact.id);
    Alert.alert('Success', `${contact.name} set as primary contact`);
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header */}
        <Text style={styles.screenTitle}>Emergency Contacts</Text>
        <Text style={styles.screenSubtitle}>
          Add up to 3 contacts. Enable SMS on any of them (messages send to all at once). Enable Call on only one.
        </Text>

        {/* Add Contact Form */}
        <View style={styles.formContainer}>
          <Text style={styles.formLabel}>Contact Name</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter name"
            placeholderTextColor="#6B7280"
            value={name}
            onChangeText={setName}
          />

          <Text style={styles.formLabel}>Phone Number</Text>
          <TextInput
            style={styles.input}
            placeholder="03XXXXXXXXX"
            placeholderTextColor="#6B7280"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            maxLength={13}
          />

          <TouchableOpacity
            style={[
              styles.addButton,
              contacts.length >= 3 && styles.addButtonDisabled,
            ]}
            onPress={handleAddContact}
            disabled={contacts.length >= 3}
          >
            <Text style={styles.addButtonText}>
              {contacts.length >= 3 ? 'Maximum 3 Contacts' : 'Add Contact'}
            </Text>
          </TouchableOpacity>

          <Text style={styles.hintText}>
            Format: 03XXXXXXXXX or +923XXXXXXXXX
          </Text>
        </View>

        {/* Contacts List */}
        <View style={styles.contactsListContainer}>
          <Text style={styles.listTitle}>
            Saved Contacts ({contacts.length}/3)
          </Text>

          {contacts.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>No contacts added yet</Text>
            </View>
          ) : (
            contacts.map((contact) => (
              <View key={contact.id} style={styles.contactCard}>
                <View style={styles.contactInfo}>
                  <Text style={styles.contactName}>{contact.name}</Text>
                  <Text style={styles.contactPhone}>{contact.phone}</Text>
                  {contact.isPrimary && (
                    <View style={styles.primaryBadge}>
                      <Text style={styles.primaryBadgeText}>Primary Contact</Text>
                    </View>
                  )}
                </View>

                <View style={styles.contactToggles}>
                  <TouchableOpacity
                    style={[
                      styles.toggleButton,
                      contact.forSMS && styles.toggleButtonActive
                    ]}
                    onPress={() => toggleSMSContact(contact.id)}
                  >
                    <Text style={[
                      styles.toggleButtonText,
                      contact.forSMS && styles.toggleButtonTextActive
                    ]}>
                      SMS
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.toggleButton,
                      contact.forCall && styles.toggleButtonActive
                    ]}
                    onPress={() => toggleCallContact(contact.id)}
                  >
                    <Text style={[
                      styles.toggleButtonText,
                      contact.forCall && styles.toggleButtonTextActive
                    ]}>
                      Call
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.contactActions}>
                  {!contact.isPrimary && (
                    <TouchableOpacity
                      style={styles.actionButton}
                      onPress={() => handleSetPrimary(contact)}
                    >
                      <Text style={styles.actionButtonText}>Set Primary</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={[styles.actionButton, styles.deleteButton]}
                    onPress={() => handleRemoveContact(contact)}
                  >
                    <Text style={[styles.actionButtonText, styles.deleteButtonText]}>
                      Remove
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#111827',
  },
  scrollContent: {
    padding: 24,
    paddingTop: 60,
  },
  screenTitle: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#F9FAFB',
    marginBottom: 8,
  },
  screenSubtitle: {
    fontSize: 14,
    color: '#9CA3AF',
    marginBottom: 32,
  },
  formContainer: {
    backgroundColor: '#1F2937',
    padding: 20,
    borderRadius: 12,
    marginBottom: 24,
  },
  formLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#F9FAFB',
    marginBottom: 8,
    marginTop: 12,
  },
  input: {
    backgroundColor: '#374151',
    color: '#F9FAFB',
    fontSize: 16,
    padding: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#4B5563',
  },
  addButton: {
    backgroundColor: '#3B82F6',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 20,
  },
  addButtonDisabled: {
    backgroundColor: '#4B5563',
  },
  addButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  hintText: {
    fontSize: 12,
    color: '#6B7280',
    textAlign: 'center',
    marginTop: 12,
  },
  contactsListContainer: {
    marginBottom: 24,
  },
  listTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#F9FAFB',
    marginBottom: 16,
  },
  emptyState: {
    backgroundColor: '#1F2937',
    padding: 32,
    borderRadius: 12,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
    color: '#6B7280',
  },
  contactCard: {
    backgroundColor: '#1F2937',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  contactInfo: {
    marginBottom: 8,
  },
  contactToggles: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  toggleButton: {
    flex: 1,
    padding: 8,
    borderRadius: 6,
    backgroundColor: '#374151',
    alignItems: 'center',
  },
  toggleButtonActive: {
    backgroundColor: '#10B981',
  },
  toggleButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#9CA3AF',
  },
  toggleButtonTextActive: {
    color: '#FFFFFF',
  },
  contactName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#F9FAFB',
    marginBottom: 4,
  },
  contactPhone: {
    fontSize: 14,
    color: '#9CA3AF',
    marginBottom: 8,
  },
  primaryBadge: {
    backgroundColor: '#F59E0B',
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  primaryBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  contactActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  actionButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: '#374151',
  },
  actionButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#F9FAFB',
  },
  deleteButton: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
  },
  deleteButtonText: {
    color: '#EF4444',
  },
});

export default ContactsScreen;
