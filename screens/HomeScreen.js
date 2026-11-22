import React from 'react';
import { View, Text, StyleSheet, ScrollView, Switch } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useEmergency } from '../context/EmergencyContext';
import { useShakeDetector } from '../hooks/useShakeDetector';
import { isBackgroundDetectionAvailable } from '../services/backgroundTask';
import { useTheme, spacing, type, radius, hitSlop } from '../theme';
import ShakeHero from '../components/ShakeHero';
import SegmentedControl from '../components/SegmentedControl';
import PressableScale from '../components/PressableScale';

const HomeScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const {
    contacts,
    isMonitoring,
    toggleMonitoring,
    triggerEmergencyAlert,
    sensitivity,
    updateSensitivity,
  } = useEmergency();

  const { setSensitivity, sensitivityLevels } = useShakeDetector({
    onShakeDetected: triggerEmergencyAlert,
    enabled: isMonitoring && !isBackgroundDetectionAvailable,
    sensitivity,
  });

  const onToggleMonitoring = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await toggleMonitoring();
  };

  const onTestAlert = async () => {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    await triggerEmergencyAlert();
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: spacing.md, paddingBottom: insets.bottom + spacing.xl },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInDown.duration(420)} style={styles.brandBlock}>
          <Text style={[type.caption, { color: colors.textSecondary, textAlign: 'center' }]}>
            Personal safety guardian
          </Text>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(60).duration(420)}>
          <ShakeHero colors={colors} isMonitoring={isMonitoring} />
        </Animated.View>

        <Animated.View
          entering={FadeInDown.delay(120).duration(420)}
          style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={[type.bodyMedium, { color: colors.text }]}>Emergency monitoring</Text>
              <Text style={[type.caption, { color: colors.textSecondary, marginTop: 2 }]}>
                Keeps shake detection alive in the background
              </Text>
            </View>
            <Switch
              value={isMonitoring}
              onValueChange={onToggleMonitoring}
              trackColor={{ false: colors.surfaceMuted, true: colors.success }}
              thumbColor={colors.surface}
              accessibilityLabel="Toggle emergency monitoring"
            />
          </View>

          {isMonitoring && (
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
          )}

          {isMonitoring && (
            <View>
              <Text style={[type.label, { color: colors.textSecondary, marginBottom: spacing.sm }]}>
                Shake sensitivity
              </Text>
              <SegmentedControl
                options={sensitivityLevels}
                value={sensitivity}
                colors={colors}
                accessibilityLabel="Shake sensitivity"
                onChange={(level) => {
                  setSensitivity(level);
                  updateSensitivity(level);
                }}
              />
              <Text style={[type.caption, { color: colors.textTertiary, marginTop: spacing.sm }]}>
                High reacts to a short shake. Low needs a stronger motion.
              </Text>
            </View>
          )}
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(180).duration(420)}>
          <PressableScale
            onPress={onTestAlert}
            accessibilityLabel="Test emergency alert"
            style={[styles.emergencyButton, { backgroundColor: colors.danger }]}
          >
            <Text style={[type.label, { color: colors.onDanger, letterSpacing: 0.6 }]}>
              TEST EMERGENCY ALERT
            </Text>
          </PressableScale>
        </Animated.View>

        <Animated.View
          entering={FadeInDown.delay(240).duration(420)}
          style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <View style={styles.sectionHeader}>
            <Text style={[type.headline, { color: colors.text }]}>Emergency contacts</Text>
            <PressableScale
              hitSlop={hitSlop}
              onPress={() => {
                Haptics.selectionAsync();
                navigation.navigate('Contacts');
              }}
              accessibilityLabel="Manage emergency contacts"
            >
              <Text style={[type.label, { color: colors.primary }]}>Manage</Text>
            </PressableScale>
          </View>

          {contacts.length === 0 ? (
            <View style={styles.empty}>
              <Text style={[type.body, { color: colors.textSecondary, textAlign: 'center' }]}>
                No trusted contacts yet
              </Text>
              <PressableScale
                onPress={() => navigation.navigate('Contacts')}
                style={[styles.secondaryButton, { backgroundColor: colors.primaryMuted }]}
                accessibilityLabel="Add first emergency contact"
              >
                <Text style={[type.label, { color: colors.primary }]}>Add first contact</Text>
              </PressableScale>
            </View>
          ) : (
            contacts.map((contact, index) => (
              <View
                key={contact.id}
                style={[
                  styles.contactRow,
                  index < contacts.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.border,
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[type.bodyMedium, { color: colors.text }]}>{contact.name}</Text>
                  <Text style={[type.caption, { color: colors.textSecondary }]} selectable>
                    {contact.phone}
                  </Text>
                </View>
                <View style={styles.chips}>
                  {contact.forSMS && (
                    <View style={[styles.chip, { backgroundColor: colors.primaryMuted }]}>
                      <Text style={[type.micro, { color: colors.primary }]}>SMS</Text>
                    </View>
                  )}
                  {contact.forCall && (
                    <View style={[styles.chip, { backgroundColor: colors.successMuted }]}>
                      <Text style={[type.micro, { color: colors.success }]}>CALL</Text>
                    </View>
                  )}
                </View>
              </View>
            ))
          )}
        </Animated.View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    paddingHorizontal: spacing.lg,
  },
  brandBlock: {
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  panel: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: 52,
  },
  rowText: { flex: 1 },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: spacing.md,
  },
  emergencyButton: {
    minHeight: 56,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
    gap: spacing.md,
  },
  secondaryButton: {
    minHeight: 44,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  chips: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  chip: {
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
  },
});

export default HomeScreen;
