import { create } from 'zustand';
import type { CurrencyCode, ThemePreference, UserProfile } from '@/types/models';
import { getCurrentPeriod, getDeviceTimezone } from '@/utils/dates';

interface AppState {
  isInitialized: boolean;
  initError: string | null;
  user: UserProfile | null;
  isDemoMode: boolean;
  onboardingCompleted: boolean;
  themePreference: ThemePreference;
  biometricLockEnabled: boolean;
  isAppLocked: boolean;
  privacyMaskAmounts: boolean;
  remindersEnabled: boolean;
  reminderTime: string; // HH:mm
  selectedPeriod: string; // YYYY-MM
  selectedYear: number;
  dataVersion: number;

  setInitialized: (initialized: boolean, error?: string | null) => void;
  setUser: (user: UserProfile | null) => void;
  setDemoMode: (active: boolean) => void;
  setOnboardingCompleted: (completed: boolean) => void;
  setThemePreference: (pref: ThemePreference) => void;
  setBiometricLockEnabled: (enabled: boolean) => void;
  setAppLocked: (locked: boolean) => void;
  togglePrivacyMask: () => void;
  setReminders: (enabled: boolean, time?: string) => void;
  setSelectedPeriod: (period: string) => void;
  setSelectedYear: (year: number) => void;
  bumpDataVersion: () => void;
  resetSession: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  isInitialized: false,
  initError: null,
  user: null,
  isDemoMode: false,
  onboardingCompleted: false,
  themePreference: 'dark',
  biometricLockEnabled: false,
  isAppLocked: false,
  privacyMaskAmounts: false,
  remindersEnabled: false,
  reminderTime: '20:30',
  selectedPeriod: getCurrentPeriod(getDeviceTimezone()),
  selectedYear: new Date().getFullYear(),
  dataVersion: 0,

  setInitialized: (initialized, error = null) =>
    set({ isInitialized: initialized, initError: error }),
  setUser: (user) => set({ user }),
  setDemoMode: (active) => set({ isDemoMode: active }),
  setOnboardingCompleted: (completed) => set({ onboardingCompleted: completed }),
  setThemePreference: (pref) => set({ themePreference: pref }),
  setBiometricLockEnabled: (enabled) => set({ biometricLockEnabled: enabled }),
  setAppLocked: (locked) => set({ isAppLocked: locked }),
  togglePrivacyMask: () => set((s) => ({ privacyMaskAmounts: !s.privacyMaskAmounts })),
  setReminders: (enabled, time) =>
    set((s) => ({ remindersEnabled: enabled, reminderTime: time ?? s.reminderTime })),
  setSelectedPeriod: (period) => set({ selectedPeriod: period }),
  setSelectedYear: (year) => set({ selectedYear: year }),
  bumpDataVersion: () => set((s) => ({ dataVersion: s.dataVersion + 1 })),
  resetSession: () =>
    set((s) => ({
      user: null,
      isDemoMode: false,
      onboardingCompleted: false,
      isAppLocked: false,
      biometricLockEnabled: false,
      selectedPeriod: getCurrentPeriod(getDeviceTimezone()),
      selectedYear: new Date().getFullYear(),
      dataVersion: s.dataVersion + 1,
    })),
}));

export function getActiveCurrency(user: UserProfile | null): CurrencyCode {
  return user?.currency ?? 'INR';
}
