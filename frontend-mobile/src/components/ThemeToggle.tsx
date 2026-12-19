import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { Moon, Sun } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';

export const ThemeToggle: React.FC = () => {
  const { isDark, colors, toggleTheme } = useTheme();
  return (
    <TouchableOpacity
      onPress={toggleTheme}
      accessibilityLabel={isDark ? 'Switch to Day theme' : 'Switch to Night theme'}
      style={[styles.btn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
    >
      {isDark ? <Sun size={18} color="#FBBF24" /> : <Moon size={18} color={colors.text} />}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  btn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
