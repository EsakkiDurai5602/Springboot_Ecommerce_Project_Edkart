import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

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

const FACES = ['classic', 'visor', 'pulse', 'orbit'] as const;
type FaceVariant = (typeof FACES)[number];

const STATE_COLORS: Record<EdziaState, string> = {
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
  size?: number;
  interactive?: boolean;
}

/**
 * Compact futuristic floating EDZIA mascot for React Native.
 * Tap to cycle face styles; gently floats and reacts to live AI/MCP activity.
 */
export const EdziaMascot: React.FC<Props> = ({ state = 'idle', size = 38, interactive = false }) => {
  const [faceIdx, setFaceIdx] = useState(0);
  const floatAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const accent = STATE_COLORS[state] || '#38BDF8';
  const face: FaceVariant = FACES[faceIdx];
  const isBusy = state === 'thinking' || state === 'searching' || state === 'working';

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: -2.5,
          duration: isBusy ? 550 : 1400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 2,
          duration: isBusy ? 550 : 1400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [floatAnim, isBusy]);

  useEffect(() => {
    if (!isBusy) {
      pulseAnim.setValue(1);
      return;
    }
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.07, duration: 420, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 0.98, duration: 420, useNativeDriver: true }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [isBusy, pulseAnim]);

  const body = (
    <Animated.View
      style={[
        styles.shell,
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.34),
          borderColor: accent,
          transform: [{ translateY: floatAnim }, { scale: pulseAnim }],
        },
      ]}
    >
      <View style={[styles.antennaDot, { backgroundColor: accent }]} />
      <View style={[styles.screen, { width: size * 0.74, height: size * 0.52 }]}>
        {face === 'visor' ? (
          <View style={[styles.visor, { backgroundColor: accent }]} />
        ) : state === 'error' ? (
          <Text style={{ color: accent, fontSize: size * 0.24, fontWeight: '900' }}>× ×</Text>
        ) : state === 'success' ? (
          <Text style={{ color: accent, fontSize: size * 0.24, fontWeight: '900' }}>^ ^</Text>
        ) : state === 'sleeping' ? (
          <Text style={{ color: accent, fontSize: size * 0.22, fontWeight: '900' }}>— —</Text>
        ) : (
          <View style={styles.eyeRow}>
            <View
              style={[
                face === 'orbit' ? styles.eyeSquare : styles.eyeRound,
                { backgroundColor: accent, width: size * 0.16, height: size * 0.18 },
              ]}
            />
            <View
              style={[
                face === 'orbit' ? styles.eyeSquare : styles.eyeRound,
                { backgroundColor: accent, width: size * 0.16, height: size * 0.18 },
              ]}
            />
          </View>
        )}
      </View>
    </Animated.View>
  );

  if (!interactive) return body;

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => setFaceIdx((i) => (i + 1) % FACES.length)}
      accessibilityLabel={`EDZIA mascot (${face} face). Tap to change expression.`}
    >
      {body}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  shell: {
    backgroundColor: '#0B1220',
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#38BDF8',
    shadowOpacity: 0.3,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  antennaDot: {
    position: 'absolute',
    top: -3,
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  screen: {
    backgroundColor: '#020617',
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  eyeRound: {
    borderRadius: 99,
  },
  eyeSquare: {
    borderRadius: 2,
  },
  visor: {
    width: '72%',
    height: 5,
    borderRadius: 3,
  },
});
