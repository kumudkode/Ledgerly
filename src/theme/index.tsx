import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { darkColors, lightColors, type ThemeColors } from './colors';
import { spacing, radii, typography, fontFamilies, subtleShadow } from './tokens';
import type { ThemePreference } from '@/types/models';

export interface ThemeValue {
  colors: ThemeColors;
  spacing: typeof spacing;
  radii: typeof radii;
  typography: typeof typography;
  fontFamilies: typeof fontFamilies;
  shadow: typeof subtleShadow;
  preference: ThemePreference;
}

const ThemeContext = createContext<ThemeValue | null>(null);

export interface ThemeProviderProps {
  preference: ThemePreference;
  children: React.ReactNode;
}

export function LedgerlyThemeProvider({ preference, children }: ThemeProviderProps) {
  const systemScheme = useColorScheme();
  const value = useMemo<ThemeValue>(() => {
    const resolvedDark =
      preference === 'dark' ? true : preference === 'light' ? false : systemScheme !== 'light';
    return {
      colors: resolvedDark ? darkColors : lightColors,
      spacing,
      radii,
      typography,
      fontFamilies,
      shadow: subtleShadow,
      preference,
    };
  }, [preference, systemScheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      colors: darkColors,
      spacing,
      radii,
      typography,
      fontFamilies,
      shadow: subtleShadow,
      preference: 'dark',
    };
  }
  return ctx;
}

export { darkColors, lightColors, spacing, radii, typography, fontFamilies, subtleShadow };
export type { ThemeColors };
