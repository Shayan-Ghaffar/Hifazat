import { useState, useEffect, useRef } from 'react';
import { Accelerometer } from 'expo-sensors';

// High = little shake; Low = deliberate hard shake. Thresholds in g.
const SENSITIVITY_LEVELS = {
  High: { threshold: 1.35, duration: 700, minPeaks: 3 },
  Medium: { threshold: 1.7, duration: 1200, minPeaks: 5 },
  Low: { threshold: 2.4, duration: 2000, minPeaks: 7 },
};

const GRAVITY = 9.80665;
const MIN_PEAK_INTERVAL_MS = 60;
const MAX_GAP_MS = 700;
const COOLDOWN_MS = 15000;

export const useShakeDetector = ({ onShakeDetected, enabled = true, sensitivity = 'Medium' }) => {
  const [currentSensitivity, setCurrentSensitivity] = useState(sensitivity);
  const peakCountRef = useRef(0);
  const burstStartRef = useRef(0);
  const lastPeakRef = useRef(0);
  const lastAlertRef = useRef(0);

  useEffect(() => {
    setCurrentSensitivity(sensitivity);
  }, [sensitivity]);

  useEffect(() => {
    if (!enabled) {
      Accelerometer.removeAllListeners();
      return undefined;
    }

    Accelerometer.setUpdateInterval(40);
    const level = SENSITIVITY_LEVELS[currentSensitivity] || SENSITIVITY_LEVELS.Medium;
    const { threshold, duration, minPeaks } = level;

    const subscription = Accelerometer.addListener(({ x, y, z }) => {
      const gForce = Math.sqrt(x * x + y * y + z * z) / GRAVITY;
      const now = Date.now();

      if (lastPeakRef.current !== 0 && now - lastPeakRef.current > MAX_GAP_MS) {
        peakCountRef.current = 0;
        burstStartRef.current = 0;
        lastPeakRef.current = 0;
      }

      if (gForce > threshold && now - lastPeakRef.current >= MIN_PEAK_INTERVAL_MS) {
        if (peakCountRef.current === 0) burstStartRef.current = now;
        peakCountRef.current += 1;
        lastPeakRef.current = now;

        if (
          now - burstStartRef.current >= duration &&
          peakCountRef.current >= minPeaks &&
          now - lastAlertRef.current > COOLDOWN_MS
        ) {
          lastAlertRef.current = now;
          peakCountRef.current = 0;
          burstStartRef.current = 0;
          lastPeakRef.current = 0;
          onShakeDetected?.();
        }
      }
    });

    return () => {
      subscription.remove();
      Accelerometer.removeAllListeners();
    };
  }, [enabled, currentSensitivity, onShakeDetected]);

  const setSensitivity = (level) => {
    if (SENSITIVITY_LEVELS[level]) setCurrentSensitivity(level);
  };

  return {
    sensitivity: currentSensitivity,
    setSensitivity,
    sensitivityLevels: Object.keys(SENSITIVITY_LEVELS),
  };
};
