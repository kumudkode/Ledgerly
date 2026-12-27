import { getActiveCurrency, useAppStore } from '@/store/appStore';
import { useToastStore } from '@/store/toastStore';
import type { UserProfile } from '@/types/models';

const TEST_USER: UserProfile = {
  id: 'u_1',
  firebaseUid: 'local_test',
  displayName: 'Aarav',
  email: 'aarav@local.device',
  currency: 'USD',
  timezone: 'Asia/Kolkata',
  createdAt: '2026-12-26T00:00:00.000Z',
};

describe('appStore', () => {
  beforeEach(() => {
    useAppStore.getState().resetSession();
    useAppStore.setState({
      isInitialized: false,
      initError: null,
      themePreference: 'dark',
      privacyMaskAmounts: false,
      remindersEnabled: false,
      reminderTime: '20:30',
      dataVersion: 0,
    });
  });

  test('manages initialization, user, currency helper, and privacy mask', () => {
    expect(getActiveCurrency(null)).toBe('INR');

    const store = useAppStore.getState();
    store.setInitialized(true, null);
    store.setUser(TEST_USER);
    store.setOnboardingCompleted(true);
    store.setThemePreference('light');
    store.togglePrivacyMask();

    const next = useAppStore.getState();
    expect(next.isInitialized).toBe(true);
    expect(next.onboardingCompleted).toBe(true);
    expect(next.themePreference).toBe('light');
    expect(next.privacyMaskAmounts).toBe(true);
    expect(getActiveCurrency(next.user)).toBe('USD');
  });

  test('preserves reminder time when toggling reminders without passing time', () => {
    useAppStore.getState().setReminders(true, '09:15');
    useAppStore.getState().setReminders(false);
    expect(useAppStore.getState().remindersEnabled).toBe(false);
    expect(useAppStore.getState().reminderTime).toBe('09:15');
  });

  test('resetSession clears user/lock/biometrics and bumps dataVersion', () => {
    useAppStore.getState().setUser(TEST_USER);
    useAppStore.getState().setOnboardingCompleted(true);
    useAppStore.getState().setBiometricLockEnabled(true);
    useAppStore.getState().setAppLocked(true);

    const beforeVersion = useAppStore.getState().dataVersion;
    useAppStore.getState().resetSession();

    const after = useAppStore.getState();
    expect(after.user).toBeNull();
    expect(after.onboardingCompleted).toBe(false);
    expect(after.biometricLockEnabled).toBe(false);
    expect(after.isAppLocked).toBe(false);
    expect(after.dataVersion).toBe(beforeVersion + 1);
  });
});

describe('toastStore', () => {
  beforeEach(() => {
    useToastStore.getState().dismiss();
  });

  test('shows sequential toasts with default info tone and dismisses cleanly', () => {
    useToastStore.getState().show('Saved');
    const first = useToastStore.getState().current;
    expect(first?.message).toBe('Saved');
    expect(first?.tone).toBe('info');

    useToastStore.getState().show('Failed', 'error');
    const second = useToastStore.getState().current;
    expect(second?.message).toBe('Failed');
    expect(second?.tone).toBe('error');
    expect((second?.id ?? 0) > (first?.id ?? 0)).toBe(true);

    useToastStore.getState().dismiss();
    expect(useToastStore.getState().current).toBeNull();
  });
});
