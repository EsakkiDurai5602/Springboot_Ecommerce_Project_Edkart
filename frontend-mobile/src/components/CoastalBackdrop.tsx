import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

type CoastalVariant = 'buyer' | 'seller' | 'admin';

/**
 * Lightweight, zero-lag coastal light-mode atmospheric backdrop.
 * Renders soft sky-blue, seafoam, turquoise, and sandy-beige translucent washes.
 * Automatically renders nothing in Dark Mode so the dark theme stays untouched.
 */
export const CoastalBackdrop: React.FC<{ variant?: CoastalVariant }> = ({ variant = 'buyer' }) => {
  const { isDark } = useTheme();
  if (isDark) return null;

  const palette =
    variant === 'seller'
      ? {
          topLeft: 'rgba(94, 234, 212, 0.20)', // Seafoam mint
          topRight: 'rgba(147, 197, 253, 0.18)', // Pale sky
          bottom: 'rgba(245, 224, 185, 0.24)', // Warm sand
        }
      : variant === 'admin'
      ? {
          topLeft: 'rgba(125, 211, 252, 0.22)', // Pale ocean blue
          topRight: 'rgba(253, 224, 171, 0.22)', // Champagne sand
          bottom: 'rgba(153, 246, 228, 0.18)', // Light turquoise
        }
      : {
          topLeft: 'rgba(125, 211, 252, 0.22)', // Clear sky blue
          topRight: 'rgba(110, 231, 183, 0.18)', // Light aqua seafoam
          bottom: 'rgba(250, 226, 184, 0.26)', // Subtle sandy beige
        };

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[styles.orbTopLeft, { backgroundColor: palette.topLeft }]} />
      <View style={[styles.orbTopRight, { backgroundColor: palette.topRight }]} />
      <View style={[styles.orbBottom, { backgroundColor: palette.bottom }]} />
      <View style={styles.waveBand} />
    </View>
  );
};

const styles = StyleSheet.create({
  orbTopLeft: {
    position: 'absolute',
    top: -80,
    left: -70,
    width: 240,
    height: 240,
    borderRadius: 120,
  },
  orbTopRight: {
    position: 'absolute',
    top: 40,
    right: -90,
    width: 220,
    height: 220,
    borderRadius: 110,
  },
  orbBottom: {
    position: 'absolute',
    bottom: -90,
    left: -40,
    width: 280,
    height: 280,
    borderRadius: 140,
  },
  waveBand: {
    position: 'absolute',
    top: 210,
    left: -60,
    right: -60,
    height: 90,
    borderRadius: 45,
    backgroundColor: 'rgba(230, 247, 245, 0.45)',
    transform: [{ rotate: '-3deg' }],
  },
});
