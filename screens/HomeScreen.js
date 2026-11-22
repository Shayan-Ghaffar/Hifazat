import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Switch } from 'react-native';
import { useEmergency } from '../context/EmergencyContext';
import { useShakeDetector } from '../hooks/useShakeDetector';
import { isBackgroundDetectionAvailable } from '../services/backgroundTask';

const HomeScreen = ({ navigation }) => {
  const { contacts, isMonitoring, toggleMonitoring, triggerEmergencyAlert, sensitivity, updateSensitivity } = useEmergency();
  // When the native service is available it handles shakes in foreground and background.
  const { setSensitivity, sensitivityLevels } = useShakeDetector({
    onShakeDetected: triggerEmergencyAlert,
    enabled: isMonitoring && !isBackgroundDetectionAvailable,
    sensitivity: sensitivity
  });

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header */}
        <Text style={styles.appName}>Hifazat</Text>
        <Text style={styles.tagline}>Your Personal Safety Guardian</Text>

        {/* Status Indicator */}
        <View style={[
          styles.statusContainer,
          isMonitoring ? styles.statusActive : styles.statusInactive
        ]}>
          <View style={[
            styles.statusDot,
            isMonitoring ? styles.statusDotActive : styles.statusDotInactive
          ]} />
          <Text style={[
            styles.statusText,
            isMonitoring ? styles.statusTextActive : styles.statusTextInactive
          ]}>
            {isMonitoring ? 'Hifazat Active (Monitoring)' : 'Hifazat Inactive'}
          </Text>
        </View>

        {/* Monitoring Toggle */}
        <View style={styles.toggleContainer}>
          <Text style={styles.toggleLabel}>Emergency Monitoring</Text>
          <Switch
            value={isMonitoring}
            onValueChange={toggleMonitoring}
            trackColor={{ false: '#374151', true: '#10B981' }}
            thumbColor={isMonitoring ? '#34D399' : '#9CA3AF'}
          />
        </View>

        {/* Sensitivity Selector */}
        {isMonitoring && (
          <View style={styles.sensitivityContainer}>
            <Text style={styles.sensitivityLabel}>Shake Sensitivity</Text>
            <View style={styles.sensitivityButtons}>
              {sensitivityLevels.map((level) => (
                <TouchableOpacity
                  key={level}
                  style={[
                    styles.sensitivityButton,
                    sensitivity === level && styles.sensitivityButtonActive
                  ]}
                  onPress={() => {
                    setSensitivity(level);
                    updateSensitivity(level);
                  }}
                >
                  <Text style={[
                    styles.sensitivityButtonText,
                    sensitivity === level && styles.sensitivityButtonTextActive
                  ]}>
                    {level}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {/* Test Emergency Alert Button */}
        <TouchableOpacity
          style={styles.emergencyButton}
          onPress={() => triggerEmergencyAlert()}
        >
          <Text style={styles.emergencyButtonText}>Test Emergency Alert</Text>
        </TouchableOpacity>

        {isMonitoring && (
          <Text style={styles.shakeHint}>
            High sensitivity: a short shake is enough. Keep “Hifazat Active” in notifications. Allow location “all the time” when prompted so SMS includes a map link.
          </Text>
        )}

        {/* Quick Contacts List */}
        <View style={styles.contactsSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Emergency Contacts</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Contacts')}>
              <Text style={styles.manageLink}>Manage</Text>
            </TouchableOpacity>
          </View>

          {contacts.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>No contacts added</Text>
              <TouchableOpacity
                style={styles.addFirstButton}
                onPress={() => navigation.navigate('Contacts')}
              >
                <Text style={styles.addFirstButtonText}>Add First Contact</Text>
              </TouchableOpacity>
            </View>
          ) : (
            contacts.map((contact) => (
              <View key={contact.id} style={styles.contactItem}>
                <View style={styles.contactInfo}>
                  <Text style={styles.contactName}>{contact.name}</Text>
                  <Text style={styles.contactPhone}>{contact.phone}</Text>
                </View>
                {contact.isPrimary && (
                  <View style={styles.primaryBadge}>
                    <Text style={styles.primaryBadgeText}>Primary</Text>
                  </View>
                )}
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
  appName: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#EF4444',
    textAlign: 'center',
    marginBottom: 8,
  },
  tagline: {
    fontSize: 16,
    color: '#9CA3AF',
    textAlign: 'center',
    marginBottom: 32,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 24,
  },
  statusActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    borderWidth: 2,
    borderColor: '#10B981',
  },
  statusInactive: {
    backgroundColor: 'rgba(107, 114, 128, 0.2)',
    borderWidth: 2,
    borderColor: '#6B7280',
  },
  statusDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 12,
  },
  statusDotActive: {
    backgroundColor: '#10B981',
  },
  statusDotInactive: {
    backgroundColor: '#6B7280',
  },
  statusText: {
    fontSize: 18,
    fontWeight: '600',
  },
  statusTextActive: {
    color: '#10B981',
  },
  statusTextInactive: {
    color: '#6B7280',
  },
  toggleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#1F2937',
    padding: 16,
    borderRadius: 12,
    marginBottom: 24,
  },
  toggleLabel: {
    fontSize: 16,
    color: '#F9FAFB',
    fontWeight: '500',
  },
  sensitivityContainer: {
    backgroundColor: '#1F2937',
    padding: 16,
    borderRadius: 12,
    marginBottom: 24,
  },
  sensitivityLabel: {
    fontSize: 14,
    color: '#9CA3AF',
    marginBottom: 12,
  },
  sensitivityButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  sensitivityButton: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#374151',
    marginHorizontal: 4,
    alignItems: 'center',
  },
  sensitivityButtonActive: {
    backgroundColor: '#3B82F6',
  },
  sensitivityButtonText: {
    fontSize: 14,
    color: '#9CA3AF',
    fontWeight: '600',
  },
  sensitivityButtonTextActive: {
    color: '#FFFFFF',
  },
  emergencyButton: {
    backgroundColor: '#EF4444',
    padding: 20,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 32,
    borderWidth: 2,
    borderColor: '#DC2626',
  },
  emergencyButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  shakeHint: {
    fontSize: 13,
    color: '#9CA3AF',
    textAlign: 'center',
    marginTop: -16,
    marginBottom: 24,
    lineHeight: 18,
  },
  contactsSection: {
    backgroundColor: '#1F2937',
    borderRadius: 12,
    padding: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#F9FAFB',
  },
  manageLink: {
    fontSize: 14,
    color: '#3B82F6',
    fontWeight: '600',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  emptyText: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 12,
  },
  addFirstButton: {
    backgroundColor: '#3B82F6',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  addFirstButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#374151',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  contactInfo: {
    flex: 1,
  },
  contactName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#F9FAFB',
    marginBottom: 4,
  },
  contactPhone: {
    fontSize: 14,
    color: '#9CA3AF',
  },
  primaryBadge: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  primaryBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});

export default HomeScreen;
