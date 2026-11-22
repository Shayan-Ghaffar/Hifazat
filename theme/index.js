import { useColorScheme } from 'react-native';
import { lightColors, darkColors, brand } from './colors';
import { spacing, hitSlop } from './spacing';
import { type, fontFamily } from './typography';
import { radius } from './radius';
import { motion } from './motion';

export { brand, spacing, hitSlop, type, fontFamily, radius, motion, lightColors, darkColors };

export const useTheme = () => {
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';
  return {
    isDark,
    colors: isDark ? darkColors : lightColors,
    spacing,
    type,
    fontFamily,
    radius,
    motion,
    brand,
  };
};
