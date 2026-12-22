import { type Appearance } from 'react-native';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAppSettingsStore } from '@/features/settings/data/appSettingsStore';

import { type ThemesType } from './themes';
import { useThemeStore } from './themeStore';

const appearance = vi.hoisted(() => ({
  addChangeListener: vi.fn<typeof Appearance.addChangeListener>(),
  getColorScheme: vi.fn<typeof Appearance.getColorScheme>().mockReturnValue('dark'),
  setColorScheme: vi.fn<typeof Appearance.setColorScheme>(),
}));

vi.mock('react-native', () => ({ Appearance: appearance }));
vi.mock('@/styles/colors', () => ({ lightModeThemeColors: {}, darkModeThemeColors: {} }));
vi.mock('@/features/settings/data/appSettingsStore', async () => {
  const { createBaseStore } = await import('@storesjs/stores');
  return { useAppSettingsStore: createBaseStore<{ theme: ThemesType }>(() => ({ theme: 'dark' })) };
});

beforeEach(() => {
  appearance.setColorScheme.mockReset();
  appearance.getColorScheme.mockReturnValue('dark');
  useAppSettingsStore.setState({ theme: 'dark' });
});

describe('system appearance', () => {
  it('reads the window appearance after clearing a dark override', () => {
    appearance.setColorScheme.mockImplementation(scheme => {
      if (scheme === null) appearance.getColorScheme.mockReturnValue('light');
    });

    useAppSettingsStore.setState({ theme: 'system' });
    expect(useThemeStore.getState().colorMode).toBe('light');
  });

  it('follows a late window change in System but not under an explicit override', async () => {
    const [[onAppearanceChange]] = appearance.addChangeListener.mock.calls;
    const onColorModeChange = vi.fn();
    const unsubscribe = useThemeStore.subscribe(s => s.colorMode, onColorModeChange);

    useAppSettingsStore.setState({ theme: 'system' });
    expect(useThemeStore.getState().colorMode).toBe('dark');

    appearance.getColorScheme.mockReturnValue('light');
    onAppearanceChange({ colorScheme: 'light' });
    await vi.waitFor(() => expect(onColorModeChange.mock.lastCall?.[0]).toBe('light'));
    expect(useAppSettingsStore.getState().theme).toBe('system');

    useAppSettingsStore.setState({ theme: 'dark' });
    onAppearanceChange({ colorScheme: 'light' });
    expect(useThemeStore.getState().colorMode).toBe('dark');
    unsubscribe();
  });
});
