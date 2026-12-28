import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, TouchableOpacity, View } from 'react-native';

export type EdziaState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'searching'
  | 'working'
  | 'responding'
  | 'success'
  | 'error'
  | 'sleeping';

const STYLES = ['aperture', 'wave', 'prism', 'aurora'] as const;
type CoreStyle = (typeof STYLES)[number];

const PALETTE: Record<EdziaState, { primary: string; secondary: string }> = {
  idle: { primary: '#38BDF8', secondary: '#2563EB' },
  listening: { primary: '#60A5FA', secondary: '#3B82F6' },
  thinking: { primary: '#818CF8', secondary: '#38BDF8' },
  searching: { primary: '#22D3EE', secondary: '#2563EB' },
  working: { primary: '#06B6D4', secondary: '#6366F1' },
  responding: { primary: '#38BDF8', secondary: '#818CF8' },
  success: { primary: '#34D399', secondary: '#06B6D4' },
  error: { primary: '#FB7185', secondary: '#F43F5E' },
  sleeping: { primary: '#64748B', secondary: '#334155' },
};

interface Props {
  state?: EdziaState;
  size?: number;
  interactive?: boolean;
}

/**
 * EDZIA Luminous Neural Core for React Native.
 * Sleek obsidian glass orb with rotating electric-blue/cyan geometry — zero robot head or cartoon face.
 * Tap when `interactive` is true to switch between Aperture, Wave, Prism, and Aurora styles.
 */
export const EdziaMascot: React.FC<Props> = ({ state = 'idle', size = 38, interactive = false }) => {
  const [styleIdx, setStyleIdx] = useState(0);
  const spinAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const { primary, secondary } = PALETTE[state] || PALETTE.idle;
  const coreStyle: CoreStyle = STYLES[styleIdx];
  const isBusy = state === 'thinking' || state === 'searching' || state === 'working';

  useEffect(() => {
    const spin = Animated.loop(
      Animated.timing(spinAnim, {
        toValue: 1,
        duration: isBusy ? 1800 : 7500,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    spin.start();
    return () => spin.stop();
  }, [spinAnim, isBusy]);

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: isBusy ? 1.09 : 1.03,
          duration: isBusy ? 460 : 1600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.98,
          duration: isBusy ? 460 : 1600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [pulseAnim, isBusy]);

  const rotate = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const renderInner = () => {
    if (coreStyle === 'wave') {
      const heights = isBusy ? [0.28, 0.56, 0.42, 0.62, 0.24] : [0.2, 0.38, 0.54, 0.36, 0.22];
      return (
        <View style={styles.waveRow}>
          {heights.map((h, i) => (
            <View
              key={i}
              style={{
                width: Math.max(2, size * 0.07),
                height: size * h,
                borderRadius: 99,
                backgroundColor: i % 2 === 0 ? primary : secondary,
              }}
            />
          ))}
        </View>
      );
    }

    if (coreStyle === 'prism') {
      return (
        <Animated.View
          style={{
            width: size * 0.44,
            height: size * 0.44,
            borderRadius: 4,
            borderWidth: 1.8,
            borderColor: primary,
            backgroundColor: 'rgba(56,189,248,0.18)',
            transform: [{ rotate: '45deg' }, { scale: pulseAnim }],
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View
            style={{
              width: size * 0.16,
              height: size * 0.16,
              borderRadius: 99,
              backgroundColor: '#E0F2FE',
            }}
          />
        </Animated.View>
      );
    }

    if (coreStyle === 'aurora') {
      return (
        <>
          <Animated.View
            style={{
              position: 'absolute',
              width: size * 0.68,
              height: size * 0.68,
              borderRadius: size * 0.34,
              borderWidth: 2.2,
              borderColor: 'transparent',
              borderTopColor: primary,
              borderBottomColor: secondary,
              transform: [{ rotate }],
            }}
          />
          <View
            style={{
              width: size * 0.26,
              height: size * 0.26,
              borderRadius: size * 0.13,
              backgroundColor: primary,
            }}
          />
        </>
      );
    }

    // Default: Aperture (concentric luminous iris + tilted orbital ring)
    return (
      <>
        <Animated.View
          style={{
            position: 'absolute',
            width: size * 0.72,
            height: size * 0.42,
            borderRadius: size * 0.21,
            borderWidth: 1.4,
            borderColor: primary,
            opacity: 0.78,
            transform: [{ rotate }],
          }}
        />
        <View
          style={{
            width: size * 0.42,
            height: size * 0.42,
            borderRadius: size * 0.21,
            borderWidth: 1.5,
            borderColor: secondary,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View
            style={{
              width: size * 0.2,
              height: size * 0.2,
              borderRadius: size * 0.1,
              backgroundColor: '#E0F2FE',
            }}
          />
        </View>
      </>
    );
  };

  const orb = (
    <Animated.View
      style={[
        styles.orb,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor: primary,
          shadowColor: primary,
          transform: [{ scale: pulseAnim }],
        },
      ]}
    >
      {renderInner()}
    </Animated.View>
  );

  if (!interactive) return orb;

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={() => setStyleIdx((i) => (i + 1) % STYLES.length)}
      accessibilityLabel={`EDZIA ${coreStyle} core. Tap to change style.`}
    >
      {orb}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  orb: {
    backgroundColor: '#050B18',
    borderWidth: 1.4,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.42,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 5,
  },
  waveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2.5,
  },
});
