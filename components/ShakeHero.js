import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, View, Text, StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  cancelAnimation,
  withSequence,
} from 'react-native-reanimated';
import { radius, spacing, type, motion } from '../theme';

/**
 * Status / shake indicator — no logo artwork here.
 * Active: pulsing rings + a tilting phone glyph.
 * Idle: quiet muted glyph.
 */
export default function ShakeHero({ colors, isMonitoring }) {
  const pulse = useSharedValue(0);
  const tilt = useSharedValue(0);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => sub?.remove?.();
  }, []);

  useEffect(() => {
    if (isMonitoring && !reduced) {
      pulse.value = withRepeat(
        withTiming(1, { duration: motion.pulseDuration, easing: Easing.inOut(Easing.ease) }),
        -1,
        true
      );
      tilt.value = withRepeat(
        withSequence(
          withTiming(-10, { duration: 420, easing: Easing.inOut(Easing.quad) }),
          withTiming(10, { duration: 420, easing: Easing.inOut(Easing.quad) }),
          withTiming(0, { duration: 320, easing: Easing.inOut(Easing.quad) }),
          withTiming(0, { duration: 700 })
        ),
        -1,
        false
      );
    } else {
      cancelAnimation(pulse);
      cancelAnimation(tilt);
      pulse.value = withTiming(0, { duration: 220 });
      tilt.value = withTiming(0, { duration: 220 });
    }
  }, [isMonitoring, reduced, pulse, tilt]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: isMonitoring ? 0.22 + pulse.value * 0.35 : 0.1,
    transform: [{ scale: 1 + pulse.value * 0.1 }],
  }));

  const ringOuterStyle = useAnimatedStyle(() => ({
    opacity: isMonitoring ? 0.12 + pulse.value * 0.2 : 0.06,
    transform: [{ scale: 1.08 + pulse.value * 0.12 }],
  }));

  const phoneStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${tilt.value}deg` }],
  }));

  const accent = isMonitoring ? colors.success : colors.textTertiary;
  const fill = isMonitoring ? colors.successMuted : colors.surfaceMuted;

  return (
    <View style={styles.wrap} accessibilityRole="summary">
      <View style={styles.stage}>
        <Animated.View style={[styles.ringOuter, { borderColor: accent }, ringOuterStyle]} />
        <Animated.View style={[styles.ring, { borderColor: accent }, ringStyle]} />
        <View style={[styles.orb, { backgroundColor: fill, borderColor: colors.border }]}>
          <Animated.View style={[styles.phone, phoneStyle, { borderColor: accent, backgroundColor: colors.surface }]}>
            <View style={[styles.phoneSpeaker, { backgroundColor: accent }]} />
            <View style={[styles.phoneScreen, { backgroundColor: fill }]} />
            <View style={[styles.phoneButton, { backgroundColor: accent }]} />
          </Animated.View>
        </View>
      </View>

      <View style={[styles.statusPill, { backgroundColor: fill }]}>
        <View style={[styles.statusDot, { backgroundColor: accent }]} />
        <Text style={[type.micro, { color: accent }]}>
          {isMonitoring ? 'SHAKE TO ALERT' : 'MONITORING OFF'}
        </Text>
      </View>

      <Text style={[type.headline, styles.title, { color: colors.text }]}>
        {isMonitoring ? 'Protection is on' : 'Protection is off'}
      </Text>
      <Text style={[type.caption, styles.subtitle, { color: colors.textSecondary }]}>
        {isMonitoring
          ? 'Shake your phone to send location SMS and place an emergency call.'
          : 'Turn monitoring on to detect shakes even when the screen is locked.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
  },
  stage: {
    width: 180,
    height: 180,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  ringOuter: {
    position: 'absolute',
    width: 168,
    height: 168,
    borderRadius: 84,
    borderWidth: 1.5,
  },
  ring: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 2,
  },
  orb: {
    width: 112,
    height: 112,
    borderRadius: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  phone: {
    width: 42,
    height: 68,
    borderRadius: 8,
    borderWidth: 2.5,
    alignItems: 'center',
    paddingTop: 6,
    paddingBottom: 6,
    justifyContent: 'space-between',
  },
  phoneSpeaker: {
    width: 14,
    height: 3,
    borderRadius: 2,
    opacity: 0.7,
  },
  phoneScreen: {
    width: 28,
    height: 36,
    borderRadius: 4,
  },
  phoneButton: {
    width: 8,
    height: 8,
    borderRadius: 4,
    opacity: 0.75,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
    marginBottom: spacing.sm,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  title: {
    textAlign: 'center',
    marginBottom: spacing.xs,
  },
  subtitle: {
    textAlign: 'center',
    maxWidth: 320,
    paddingHorizontal: spacing.md,
  },
});
