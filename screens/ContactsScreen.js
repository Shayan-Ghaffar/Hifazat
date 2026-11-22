import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useEmergency } from '../context/EmergencyContext';
import { useTheme, spacing, type, radius, hitSlop } from '../theme';
import PressableScale from '../components/PressableScale';

const ContactsScreen = () => {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const {
    contacts,
    addContact,
    updateContact,
    removeContact,
    setPrimaryContact,
    toggleSMSContact,
    toggleCallContact,
  } = useEmergency();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [editingId, setEditingId] = useState(null);

  const resetForm = () => {
    setName('');
    setPhone('');
    setEditingId(null);
  };

  const handleSubmit = async () => {
    if (!name.trim() || !phone.trim()) {
      Alert.alert('Missing details', 'Please enter both name and phone number');
      return;
    }

    const result = editingId
      ? updateContact(editingId, name, phone)
      : addContact(name, phone);

    if (result.success) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      resetForm();
    } else {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert('Could not save', result.error);
    }
  };

  const beginEdit = (contact) => {
    Haptics.selectionAsync();
    setEditingId(contact.id);
    setName(contact.name);
    setPhone(contact.phone);
  };

  const handleRemoveContact = (contact) => {
    Alert.alert('Remove contact', `Remove ${contact.name} from your emergency list?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          if (editingId === contact.id) resetForm();
          removeContact(contact.id);
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        },
      },
    ]);
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: spacing.md, paddingBottom: insets.bottom + spacing.xl },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInDown.duration(400)}>
          <Text style={[type.title, { color: colors.text }]}>Trusted people</Text>
          <Text style={[type.body, { color: colors.textSecondary, marginTop: spacing.xs }]}>
            Save up to 3 contacts. SMS can go to everyone you enable. Call goes to one person only.
          </Text>
        </Animated.View>

        <Animated.View
          entering={FadeInDown.delay(60).duration(400)}
          style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={[type.label, { color: colors.textSecondary }]}>
            {editingId ? 'Edit contact' : 'Add contact'}
          </Text>

          <Text style={[type.caption, styles.fieldLabel, { color: colors.textSecondary }]}>Name</Text>
          <TextInput
            style={[
              styles.input,
              type.body,
              {
                backgroundColor: colors.surfaceMuted,
                color: colors.text,
                borderColor: colors.border,
              },
            ]}
            placeholder="e.g. Amna"
            placeholderTextColor={colors.textTertiary}
            value={name}
            onChangeText={setName}
            accessibilityLabel="Contact name"
            autoCapitalize="words"
            returnKeyType="next"
          />

          <Text style={[type.caption, styles.fieldLabel, { color: colors.textSecondary }]}>
            Phone number
          </Text>
          <TextInput
            style={[
              styles.input,
              type.body,
              {
                backgroundColor: colors.surfaceMuted,
                color: colors.text,
                borderColor: colors.border,
              },
            ]}
            placeholder="03XXXXXXXXX"
            placeholderTextColor={colors.textTertiary}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            maxLength={13}
            accessibilityLabel="Contact phone number"
          />

          <View style={styles.formActions}>
            {editingId && (
              <PressableScale
                onPress={resetForm}
                style={[styles.ghostButton, { borderColor: colors.border }]}
                accessibilityLabel="Cancel editing"
              >
                <Text style={[type.label, { color: colors.textSecondary }]}>Cancel</Text>
              </PressableScale>
            )}
            <PressableScale
              onPress={handleSubmit}
              disabled={!editingId && contacts.length >= 3}
              accessibilityLabel={editingId ? 'Save contact changes' : 'Add contact'}
              style={[
                styles.primaryButton,
                {
                  backgroundColor:
                    !editingId && contacts.length >= 3 ? colors.surfaceMuted : colors.primary,
                  flex: 1,
                },
              ]}
            >
              <Text
                style={[
                  type.label,
                  {
                    color:
                      !editingId && contacts.length >= 3 ? colors.textTertiary : colors.onPrimary,
                  },
                ]}
              >
                {!editingId && contacts.length >= 3
                  ? 'Maximum 3 contacts'
                  : editingId
                    ? 'Save changes'
                    : 'Add contact'}
              </Text>
            </PressableScale>
          </View>
          <Text style={[type.caption, { color: colors.textTertiary, marginTop: spacing.sm }]}>
            Use 03XXXXXXXXX or +923XXXXXXXXX
          </Text>
        </Animated.View>

        <Text style={[type.headline, { color: colors.text, marginBottom: spacing.sm }]}>
          Saved ({contacts.length}/3)
        </Text>

        {contacts.length === 0 ? (
          <View
            style={[
              styles.empty,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[type.body, { color: colors.textSecondary, textAlign: 'center' }]}>
              Your emergency list is empty. Add someone you trust.
            </Text>
          </View>
        ) : (
          contacts.map((contact, index) => (
            <Animated.View
              key={contact.id}
              layout={LinearTransition.springify()}
              entering={FadeInDown.delay(80 + index * 40).duration(360)}
              style={[
                styles.contactCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: editingId === contact.id ? colors.primary : colors.border,
                },
              ]}
            >
              <View style={styles.contactHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={[type.headline, { color: colors.text }]}>{contact.name}</Text>
                  <Text style={[type.caption, { color: colors.textSecondary }]} selectable>
                    {contact.phone}
                  </Text>
                </View>
                {contact.isPrimary && (
                  <View style={[styles.badge, { backgroundColor: colors.warningMuted }]}>
                    <Text style={[type.micro, { color: colors.warning }]}>PRIMARY</Text>
                  </View>
                )}
              </View>

              <View style={styles.toggleRow}>
                <PressableScale
                  onPress={() => {
                    Haptics.selectionAsync();
                    toggleSMSContact(contact.id);
                  }}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: !!contact.forSMS }}
                  accessibilityLabel={`SMS for ${contact.name}`}
                  style={[
                    styles.toggleChip,
                    {
                      backgroundColor: contact.forSMS ? colors.primaryMuted : colors.surfaceMuted,
                      borderColor: contact.forSMS ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      type.label,
                      { color: contact.forSMS ? colors.primary : colors.textSecondary },
                    ]}
                  >
                    SMS
                  </Text>
                </PressableScale>
                <PressableScale
                  onPress={() => {
                    Haptics.selectionAsync();
                    toggleCallContact(contact.id);
                  }}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: !!contact.forCall }}
                  accessibilityLabel={`Call for ${contact.name}`}
                  style={[
                    styles.toggleChip,
                    {
                      backgroundColor: contact.forCall ? colors.successMuted : colors.surfaceMuted,
                      borderColor: contact.forCall ? colors.success : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      type.label,
                      { color: contact.forCall ? colors.success : colors.textSecondary },
                    ]}
                  >
                    Call
                  </Text>
                </PressableScale>
              </View>

              <View style={styles.actions}>
                {!contact.isPrimary && (
                  <PressableScale
                    hitSlop={hitSlop}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setPrimaryContact(contact.id);
                    }}
                    accessibilityLabel={`Set ${contact.name} as primary`}
                  >
                    <Text style={[type.label, { color: colors.textSecondary }]}>Set primary</Text>
                  </PressableScale>
                )}
                <PressableScale
                  hitSlop={hitSlop}
                  onPress={() => beginEdit(contact)}
                  accessibilityLabel={`Edit ${contact.name}`}
                >
                  <Text style={[type.label, { color: colors.primary }]}>Edit</Text>
                </PressableScale>
                <PressableScale
                  hitSlop={hitSlop}
                  onPress={() => handleRemoveContact(contact)}
                  accessibilityLabel={`Remove ${contact.name}`}
                >
                  <Text style={[type.label, { color: colors.danger }]}>Remove</Text>
                </PressableScale>
              </View>
            </Animated.View>
          ))
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    paddingHorizontal: spacing.lg,
  },
  panel: {
    marginTop: spacing.lg,
    marginBottom: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md,
  },
  fieldLabel: {
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  input: {
    minHeight: 48,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  formActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  primaryButton: {
    minHeight: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  ghostButton: {
    minHeight: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  empty: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.xl,
    alignItems: 'center',
  },
  contactCard: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  contactHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  badge: {
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
  },
  toggleRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  toggleChip: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.lg,
  },
});

export default ContactsScreen;
