import { useState, useEffect, useRef } from 'react';
import { Accelerometer } from 'expo-sensors';

const SENSITIVITY_LEVELS = {
  Low: { threshold: 2.5, duration: 3000 },
  Medium: { threshold: 1.78, duration: 2500 },
  High: { threshold: 1.2, duration: 2000 }
};

export const useShakeDetector = ({ onShakeDetected, enabled = true, sensitivity = 'Medium' }) => {
  const [currentSensitivity, setCurrentSensitivity] = useState(sensitivity);
  const shakeCountRef = useRef(0);
  const lastShakeTimeRef = useRef(0);
  const lastAlertTimeRef = useRef(0);
  const intervalRef = useRef(null);

  useEffect(() => {
    if (!enabled) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
      Accelerometer.removeAllListeners();
      return;
    }

    const subscription = Accelerometer.addListener(accelerometerData => {
      const { x, y, z } = accelerometerData;
      
      // Calculate g-force magnitude: A = sqrt(x^2 + y^2 + z^2)
      const gForce = Math.sqrt(x * x + y * y + z * z);
      
      const threshold = SENSITIVITY_LEVELS[currentSensitivity].threshold;
      const duration = SENSITIVITY_LEVELS[currentSensitivity].duration;
      
      if (gForce > threshold) {
        const now = Date.now();
        shakeCountRef.current++;
        lastShakeTimeRef.current = now;
        
        // Trigger immediately on 3rd shake if within duration window
        if (shakeCountRef.current >= 3 && (now - lastAlertTimeRef.current) > 10000) {
          onShakeDetected();
          lastAlertTimeRef.current = now;
          shakeCountRef.current = 0;
          lastShakeTimeRef.current = 0;
        }
      }
    });

    // Reset count if too much time has passed since last shake
    intervalRef.current = setInterval(() => {
      const now = Date.now();
      const duration = SENSITIVITY_LEVELS[currentSensitivity].duration;
      
      if (now - lastShakeTimeRef.current > duration) {
        shakeCountRef.current = 0;
      }
    }, 500);

    return () => {
      subscription.remove();
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
      Accelerometer.removeAllListeners();
    };
  }, [enabled, currentSensitivity, onShakeDetected]);

  const setSensitivity = (level) => {
    if (SENSITIVITY_LEVELS[level]) {
      setCurrentSensitivity(level);
      console.log(`Sensitivity set to: ${level}`);
    }
  };

  return {
    sensitivity: currentSensitivity,
    setSensitivity,
    sensitivityLevels: Object.keys(SENSITIVITY_LEVELS)
  };
};
