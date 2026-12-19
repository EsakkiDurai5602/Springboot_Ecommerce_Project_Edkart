import React, { createContext, useContext, useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { AppColors, DARK_COLORS, LIGHT_COLORS } from './colors';
import { CurrencyCode, ThemeMode } from '../types';

const THEME_KEY = 'edkart_theme_mode';
const CURRENCY_KEY = 'edkart_currency_code';

interface ThemeContextValue {
  theme: ThemeMode;
  isDark: boolean;
  colors: AppColors;
  currency: CurrencyCode;
  toggleTheme: () => void;
  setTheme: (mode: ThemeMode) => void;
  setCurrency: (currency: CurrencyCode) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const systemScheme = useColorScheme();
  const [theme, setThemeState] = useState<ThemeMode>(systemScheme === 'dark' ? 'dark' : 'light');
  const [currency, setCurrencyState] = useState<CurrencyCode>('INR');

  useEffect(() => {
    (async () => {
      try {
        const savedTheme = await SecureStore.getItemAsync(THEME_KEY);
        if (savedTheme === 'light' || savedTheme === 'dark') {
          setThemeState(savedTheme);
        }
        const savedCurrency = await SecureStore.getItemAsync(CURRENCY_KEY);
        if (savedCurrency === 'INR' || savedCurrency === 'USD') {
          setCurrencyState(savedCurrency);
        }
      } catch {
        // Ignore storage read failure on first boot
      }
    })();
  }, []);

  const setTheme = (mode: ThemeMode) => {
    setThemeState(mode);
    SecureStore.setItemAsync(THEME_KEY, mode).catch(() => {});
  };

  const toggleTheme = () => {
    setTheme(theme === 'light' ? 'dark' : 'light');
  };

  const setCurrency = (next: CurrencyCode) => {
    setCurrencyState(next);
    SecureStore.setItemAsync(CURRENCY_KEY, next).catch(() => {});
  };

  const colors = theme === 'dark' ? DARK_COLORS : LIGHT_COLORS;

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDark: theme === 'dark',
        colors,
        currency,
        toggleTheme,
        setTheme,
        setCurrency,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
