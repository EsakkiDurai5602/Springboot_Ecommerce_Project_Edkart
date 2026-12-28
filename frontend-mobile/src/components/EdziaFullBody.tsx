import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { EdziaMascot, EdziaState } from './EdziaMascot';
import { EdziaEmotion } from '../utils/edziaEmotionEngine';

const STATE_ACCENT: Record<EdziaState, string> = {
  idle: '#38BDF8',
  listening: '#60A5FA',
  thinking: '#818CF8',
  searching: '#22D3EE',
  working: '#06B6D4',
  responding: '#38BDF8',
  success: '#34D399',
  error: '#FB7185',
  sleeping: '#64748B',
};

interface Props {
  state?: EdziaState;
  emotion?: EdziaEmotion;
  scale?: number;
  interactive?: boolean;
}

/**
 * Compact full-body EDZIA character for React Native.
 * Preserves the approved Luminous Neural Core orb head on a sleek floating armored torso.
 */
export const EdziaFullBody: React.FC<Props> = ({
  state = 'idle',
  emotion = 'neutral',
  scale = 1,
  interactive = true,
}) => {
  const floatAnim = useRef(new Animated.Value(0)).current;
  const accent = STATE_ACCENT[state] || '#38BDF8';

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: -3,
          duration: 1600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 3,
          duration: 1600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [floatAnim]);

  const leftArmRot =
    emotion === 'celebrating' ? '42deg' : emotion === 'excited' ? '30deg' : emotion === 'concerned' || emotion === 'sad' ? '-10deg' : '10deg';
  const rightArmRot =
    emotion === 'celebrating'
      ? '-42deg'
      : emotion === 'thinking'
      ? '-56deg'
      : emotion === 'happy' || emotion === 'encouraging'
      ? '-28deg'
      : emotion === 'concerned' || emotion === 'sad'
      ? '10deg'
      : '-10deg';

  return (
    <Animated.View
      style={[
        styles.root,
        {
          transform: [{ translateY: floatAnim }, { scale }],
        },
      ]}
    >
      {/* Approved Neural Core Orb Head */}
      <View style={{ zIndex: 2, marginBottom: 2 }}>
        <EdziaMascot state={state} size={44} interactive={interactive} />
      </View>

      {/* Neck energy ring */}
      <View style={[styles.neck, { borderColor: accent }]} />

      {/* Upper body row with articulated arms */}
      <View style={styles.upperRow}>
        <View style={[styles.arm, { borderColor: accent, transform: [{ rotate: leftArmRot }] }]} />
        <View style={[styles.torso, { borderColor: accent }]}>
          <View style={[styles.chestRing, { borderColor: accent }]}>
            <View style={[styles.chestDot, { backgroundColor: accent }]} />
          </View>
        </View>
        <View style={[styles.arm, { borderColor: accent, transform: [{ rotate: rightArmRot }] }]} />
      </View>

      {/* Tapered levitating lower core */}
      <View style={[styles.lowerCore, { borderColor: accent }]} />
      <View style={[styles.hoverGlow, { backgroundColor: accent }]} />
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  neck: {
    width: 16,
    height: 6,
    borderRadius: 4,
    backgroundColor: '#0B1220',
    borderWidth: 1,
    marginBottom: 2,
  },
  upperRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 4,
  },
  torso: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#0B1220',
    borderWidth: 1.4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chestRing: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#020617',
    borderWidth: 1.3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chestDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  arm: {
    width: 9,
    height: 30,
    borderRadius: 5,
    backgroundColor: '#0B1220',
    borderWidth: 1.1,
    marginTop: 4,
  },
  lowerCore: {
    width: 24,
    height: 16,
    marginTop: 3,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    backgroundColor: '#050B18',
    borderWidth: 1.1,
  },
  hoverGlow: {
    width: 34,
    height: 4,
    borderRadius: 99,
    opacity: 0.28,
    marginTop: 5,
  },
});
