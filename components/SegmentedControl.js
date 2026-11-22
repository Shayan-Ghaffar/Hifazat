import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import PressableScale from './PressableScale';
import { radius, spacing, type } from '../theme';

export default function SegmentedControl({ options, value, onChange, colors, accessibilityLabel }) {
  return (
    <View
      style={[styles.track, { backgroundColor: colors.surfaceMuted }]}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
    >
      {options.map((option) => {
        const active = option === value;
        return (
          <PressableScale
            key={option}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${option} sensitivity`}
            onPress={() => {
              Haptics.selectionAsync();
              onChange(option);
            }}
            style={[
              styles.item,
              active && { backgroundColor: colors.surface, borderColor: colors.border },
              active && styles.itemActive,
            ]}
          >
            <Text
              style={[
                type.label,
                { color: active ? colors.text : colors.textSecondary, textAlign: 'center' },
              ]}
            >
              {option}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderRadius: radius.md,
    padding: 4,
    gap: 4,
  },
  item: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
    paddingHorizontal: spacing.xs,
  },
  itemActive: {
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
});
