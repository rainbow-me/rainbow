import { Appearance } from 'react-native';

import { createBaseStore, createDerivedStore } from '@storesjs/stores';

import { useAppSettingsStore } from '@/features/settings/data/appSettingsStore';
import { darkModeThemeColors, lightModeThemeColors, type Colors } from '@/styles/colors';

import { Themes } from './themes';

// ============ Types ========================================================== //

/** Effective application appearance; colors reference an existing shared palette. */
export type ThemeState = {
  readonly colorMode: 'light' | 'dark';
  readonly colors: Colors;
  readonly isDarkMode: boolean;
};

// ============ Theme Store ==================================================== //

const lightTheme: ThemeState = { colorMode: 'light', colors: lightModeThemeColors, isDarkMode: false };
const darkTheme: ThemeState = { colorMode: 'dark', colors: darkModeThemeColors, isDarkMode: true };

const nativeAppearanceStore = createBaseStore(Appearance.getColorScheme);

/** The effective theme, derived from the saved preference and native appearance. */
export const useThemeStore = createDerivedStore<ThemeState>($ => {
  const preference = $(useAppSettingsStore, s => s.theme);
  const colorScheme = preference === Themes.SYSTEM ? $(nativeAppearanceStore, s => s) : preference;
  return colorScheme === Themes.DARK ? darkTheme : lightTheme;
});

// ============ Global Theme Tracking ========================================== //

Appearance.addChangeListener(({ colorScheme }) => nativeAppearanceStore.setState(colorScheme));

useAppSettingsStore.subscribe(
  s => s.theme,
  theme => {
    Appearance.setColorScheme(theme === Themes.SYSTEM ? null : theme);
    nativeAppearanceStore.setState(Appearance.getColorScheme());
  },
  { fireImmediately: true }
);
