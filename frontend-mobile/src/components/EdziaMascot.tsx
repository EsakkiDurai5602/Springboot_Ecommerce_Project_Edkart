import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export type EdziaState =
  | 'idle'
  | 'happy'
  | 'listening'
  | 'thinking'
  | 'curious'
  | 'searching'
  | 'working'
  | 'responding'
  | 'surprised'
  | 'success'
  | 'concerned'
  | 'error'
  | 'sleeping';

const PALETTE: Record<EdziaState, { border: string; glow: string }> = {
  idle: { border: '#38BDF8', glow: '#6366F1' },
  happy: { border: '#22D3EE', glow: '#8B5CF6' },
  listening: { border: '#60A5FA', glow: '#C084FC' },
  thinking: { border: '#818CF8', glow: '#38BDF8' },
  curious: { border: '#22D3EE', glow: '#A855F7' },
  searching: { border: '#22D3EE', glow: '#7C3AED' },
  working: { border: '#06B6D4', glow: '#EC4899' },
  responding: { border: '#38BDF8', glow: '#A855F7' },
  surprised: { border: '#F59E0B', glow: '#8B5CF6' },
  success: { border: '#34D399', glow: '#3B82F6' },
  concerned: { border: '#FB7185', glow: '#F59E0B' },
  error: { border: '#FB7185', glow: '#8B5CF6' },
  sleeping: { border: '#64748B', glow: '#475569' },
};

const STYLES = ['bloom', 'starlight', 'minimal'] as const;

interface Props {
  state?: EdziaState;
  size?: number;
  interactive?: boolean;
}

/**
 * EDZIA Cute AI Face Avatar for React Native (face only — no body).
 * Simple, friendly, expressive eyes, gentle smile, vibrant cyan/blue/violet accent rim.
 */
export const EdziaMascot: React.FC<Props> = ({ state = 'idle', size = 38, interactive = false }) => {
  const [styleIdx, setStyleIdx] = useState(0);
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const p = PALETTE[state] || PALETTE.idle;
  const isBusy = state === 'thinking' || state === 'searching' || state === 'working';

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: isBusy ? 1.08 : 1.03,
          duration: isBusy ? 460 : 1800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: isBusy ? 460 : 1800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim, isBusy]);

  const radius = Math.round(size * 0.36);

  const renderFace = () => {
    if (state === 'success' || state === 'happy') {
      return (
        <View style={styles.faceInner}>
          <Text style={{ color: '#E0F2FE', fontSize: size * 0.28, fontWeight: '900', lineHeight: size * 0.32 }}>
            ^ ^
          </Text>
          <View style={[styles.smile, { width: size * 0.3, borderColor: '#FFFFFF' }]} />
        </View>
      );
    }
    if (state === 'concerned' || state === 'error') {
      return (
        <View style={styles.faceInner}>
          <View style={styles.eyeRow}>
            <View style={[styles.eye, { width: size * 0.16, height: size * 0.19, backgroundColor: '#F8FAFC' }]} />
            <View style={[styles.eye, { width: size * 0.16, height: size * 0.19, backgroundColor: '#F8FAFC' }]} />
          </View>
          <View style={[styles.frown, { width: size * 0.26, borderColor: '#FDE68A' }]} />
        </View>
      );
    }
    if (state === 'sleeping') {
      return (
        <View style={styles.faceInner}>
          <Text style={{ color: '#CBD5E1', fontSize: size * 0.22, fontWeight: '800' }}>— —</Text>
        </View>
      );
    }

    return (
      <View style={styles.faceInner}>
        <View style={[styles.eyeRow, { gap: size * 0.14 }]}>
          <View style={[styles.eye, { width: size * 0.17, height: size * (isBusy ? 0.14 : 0.22), backgroundColor: '#FFFFFF' }]}>
            <View style={[styles.shine, { width: size * 0.07, height: size * 0.07, backgroundColor: p.border }]} />
          </View>
          <View style={[styles.eye, { width: size * 0.17, height: size * (isBusy ? 0.14 : 0.22), backgroundColor: '#FFFFFF' }]}>
            <View style={[styles.shine, { width: size * 0.07, height: size * 0.07, backgroundColor: p.border }]} />
          </View>
        </View>
        <View style={[styles.smile, { width: size * 0.28, borderColor: '#E0F2FE' }]} />
        <View style={[styles.cheekRow, { width: size * 0.68 }]}>
          <View style={[styles.cheek, { width: size * 0.12, height: size * 0.065 }]} />
          <View style={[styles.cheek, { width: size * 0.12, height: size * 0.065 }]} />
        </View>
      </View>
    );
  };

  const avatar = (
    <Animated.View
      style={[
        styles.outer,
        {
          width: size,
          height: size,
          borderRadius: radius,
          borderColor: p.border,
          shadowColor: p.glow,
          transform: [{ scale: pulseAnim }],
        },
      ]}
    >
      <View style={[styles.inner, { borderRadius: Math.max(6, radius - 2) }]}>
        {renderFace()}
      </View>
    </Animated.View>
  );

  if (!interactive) return avatar;

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={() => setStyleIdx((i) => (i + 1) % STYLES.length)}
      accessibilityLabel={`EDZIA cute face (${STYLES[styleIdx]}). Tap to change style.`}
    >
      {avatar}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  outer: {
    borderWidth: 2,
    padding: 1.5,
    backgroundColor: '#1E1B4B',
    shadowOpacity: 0.45,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 5,
  },
  inner: {
    flex: 1,
    backgroundColor: '#090F22',
    alignItems: 'center',
    justifyContent: 'center',
  },
  faceInner: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  eyeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  eye: {
    borderRadius: 99,
    alignItems: 'flex-end',
    justifyContent: 'flex-start',
    paddingTop: 1,
    paddingRight: 1,
  },
  shine: {
    borderRadius: 99,
  },
  smile: {
    height: 5,
    borderBottomWidth: 2,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
    marginTop: 1,
  },
  frown: {
    height: 5,
    borderTopWidth: 2,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    marginTop: 2,
  },
  cheekRow: {
    position: 'absolute',
    bottom: -1,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  cheek: {
    borderRadius: 99,
    backgroundColor: 'rgba(244,114,182,0.4)',
  },
});
