import React, { useRef } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { useTheme } from '../theme/ThemeContext';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'danger'
  | 'destructive'
  | 'destructiveSoft'
  | 'warning'
  | 'success'
  | 'successSoft';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
  cooldownMs?: number;
}

export const Button: React.FC<ButtonProps> = ({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  style,
  size = 'md',
  leftIcon,
  rightIcon,
  fullWidth = false,
  cooldownMs = 350,
}) => {
  const { colors, isDark } = useTheme();
  const isDisabled = disabled || loading;
  const lastPressRef = useRef<number>(0);

  const handleSafePress = () => {
    if (isDisabled) return;
    const now = Date.now();
    if (now - lastPressRef.current < cooldownMs) return;
    lastPressRef.current = now;
    onPress();
  };

  let bgColor = colors.primary;
  let textColor = '#FFFFFF';
  let borderColor = 'transparent';
  let borderWidth = 0;

  switch (variant) {
    case 'primary':
      bgColor = colors.primary;
      textColor = '#FFFFFF';
      borderColor = colors.primary;
      borderWidth = 1;
      break;
    case 'secondary':
      bgColor = colors.surfaceAlt;
      textColor = colors.text;
      borderColor = colors.border;
      borderWidth = 1;
      break;
    case 'outline':
      bgColor = colors.card;
      textColor = colors.text;
      borderColor = colors.border;
      borderWidth = 1;
      break;
    case 'ghost':
      bgColor = 'transparent';
      textColor = colors.textMuted;
      borderColor = 'transparent';
      borderWidth = 0;
      break;
    case 'danger':
    case 'destructive':
      bgColor = colors.danger;
      textColor = '#FFFFFF';
      borderColor = colors.danger;
      borderWidth = 1;
      break;
    case 'destructiveSoft':
      bgColor = isDark ? 'rgba(239,68,68,0.16)' : '#FEF2F2';
      textColor = isDark ? '#FCA5A5' : '#BE123C';
      borderColor = isDark ? 'rgba(239,68,68,0.4)' : '#FECDD3';
      borderWidth = 1;
      break;
    case 'warning':
      bgColor = isDark ? 'rgba(245,158,11,0.16)' : '#FFFBEB';
      textColor = isDark ? '#FCD34D' : '#92400E';
      borderColor = isDark ? 'rgba(245,158,11,0.4)' : '#FDE68A';
      borderWidth = 1;
      break;
    case 'success':
      bgColor = colors.success;
      textColor = '#FFFFFF';
      borderColor = colors.success;
      borderWidth = 1;
      break;
    case 'successSoft':
      bgColor = isDark ? 'rgba(16,185,129,0.16)' : '#ECFDF5';
      textColor = isDark ? '#6EE7B7' : '#047857';
      borderColor = isDark ? 'rgba(16,185,129,0.4)' : '#A7F3D0';
      borderWidth = 1;
      break;
  }

  const minHeight = size === 'xs' ? 32 : size === 'sm' ? 38 : size === 'lg' ? 50 : 48;
  const padX = size === 'xs' ? 10 : size === 'sm' ? 12 : size === 'lg' ? 20 : 16;
  const fontSize = size === 'xs' ? 11 : size === 'sm' ? 12 : 14;

  return (
    <TouchableOpacity
      activeOpacity={0.78}
      onPress={handleSafePress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={[
        styles.base,
        {
          backgroundColor: bgColor,
          borderColor,
          borderWidth,
          minHeight,
          paddingHorizontal: padX,
          opacity: isDisabled ? 0.55 : 1,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <View style={styles.content}>
          {leftIcon ? <View style={styles.iconWrap}>{leftIcon}</View> : null}
          <Text numberOfLines={1} style={[styles.text, { color: textColor, fontSize }]}>
            {title}
          </Text>
          {rightIcon ? <View style={styles.iconWrap}>{rightIcon}</View> : null}
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  base: {
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    shadowColor: '#0F172A',
    shadowOpacity: 0.04,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  iconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontWeight: '700',
    letterSpacing: 0.1,
  },
});
