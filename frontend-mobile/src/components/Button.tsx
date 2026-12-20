import React, { useRef } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  ViewStyle,
} from 'react-native';
import { useTheme } from '../theme/ThemeContext';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  size?: 'sm' | 'md' | 'lg';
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
  cooldownMs = 350,
}) => {
  const { colors } = useTheme();
  const isDisabled = disabled || loading;
  const lastPressRef = useRef<number>(0);

  const handleSafePress = () => {
    if (isDisabled) return;
    const now = Date.now();
    if (now - lastPressRef.current < cooldownMs) return;
    lastPressRef.current = now;
    onPress();
  };

  const bgColor =
    variant === 'primary'
      ? colors.primary
      : variant === 'danger'
        ? colors.danger
        : variant === 'secondary'
          ? colors.surfaceAlt
          : 'transparent';

  const textColor =
    variant === 'primary' || variant === 'danger'
      ? '#FFFFFF'
      : variant === 'outline'
        ? colors.primary
        : colors.text;

  const borderColor =
    variant === 'outline'
      ? colors.primary
      : variant === 'secondary'
        ? colors.border
        : 'transparent';

  const padY = size === 'sm' ? 8 : size === 'lg' ? 15 : 12;

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={handleSafePress}
      disabled={isDisabled}
      style={[
        styles.base,
        {
          backgroundColor: bgColor,
          borderColor,
          borderWidth: variant === 'outline' || variant === 'secondary' ? 1 : 0,
          paddingVertical: padY,
          opacity: isDisabled ? 0.55 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <Text style={[styles.text, { color: textColor, fontSize: size === 'sm' ? 12 : 14 }]}>
          {title}
        </Text>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  base: {
    borderRadius: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  text: {
    fontWeight: '700',
  },
});
