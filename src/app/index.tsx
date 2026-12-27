import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme';
import { ErrorState, LedgerlyLogo } from '@/components';
import { useAppStore } from '@/store/appStore';
import { restoreAuthSession } from '@/services/firebase/authService';
import { openAccountDatabase } from '@/database/client';
import {
  ensureLocalUser,
  getPreference,
  getThemePreference,
} from '@/database/repositories';
import { getDeviceTimezone } from '@/utils/dates';

export default function SplashInitScreen() {
  const { colors, typography } = useTheme();
  const [error, setError] = useState<string | null>(null);
  const setInitialized = useAppStore((s) => s.setInitialized);
  const setUser = useAppStore((s) => s.setUser);
  const setOnboardingCompleted = useAppStore((s) => s.setOnboardingCompleted);
  const setThemePreference = useAppStore((s) => s.setThemePreference);
  const setBiometricLockEnabled = useAppStore((s) => s.setBiometricLockEnabled);
  const setAppLocked = useAppStore((s) => s.setAppLocked);
  const setReminders = useAppStore((s) => s.setReminders);

  const initialize = useCallback(async () => {
    setError(null);
    try {
      const session = await restoreAuthSession();
      if (!session) {
        setInitialized(true, null);
        router.replace('/(auth)/welcome');
        return;
      }

      const db = await openAccountDatabase(session.firebaseUid);
      const user = await ensureLocalUser(
        {
          firebaseUid: session.firebaseUid,
          displayName: session.displayName,
          email: session.email,
          timezone: getDeviceTimezone(),
        },
        db,
      );

      const [themePref, onboardDone, bioPref, reminderPref, reminderTime] = await Promise.all([
        getThemePreference(user.id),
        getPreference(user.id, 'onboarding_completed', db),
        getPreference(user.id, 'biometric_lock_enabled', db),
        getPreference(user.id, 'reminders_enabled', db),
        getPreference(user.id, 'reminder_time', db),
      ]);

      setUser(user);
      setThemePreference(themePref);
      setOnboardingCompleted(onboardDone === 'true');
      const bioEnabled = bioPref === 'true';
      setBiometricLockEnabled(bioEnabled);
      setAppLocked(bioEnabled);
      setReminders(reminderPref === 'true', reminderTime ?? '20:30');
      setInitialized(true, null);

      if (onboardDone === 'true') {
        router.replace('/(tabs)/home');
      } else {
        router.replace('/(onboarding)/profile');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to initialize your local database.';
      setError(msg);
      setInitialized(false, msg);
    }
  }, [setAppLocked, setBiometricLockEnabled, setInitialized, setOnboardingCompleted, setReminders, setThemePreference, setUser]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void initialize();
    }, 0);
    return () => clearTimeout(timer);
  }, [initialize]);

  if (error) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ErrorState
          title="Initialization failed"
          message={error}
          onRetry={initialize}
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <LedgerlyLogo size={72} />
      <Text style={[typography.screenTitle, { color: colors.textPrimary, marginTop: 18 }]}>
        Ledgerly
      </Text>
      <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 6 }]}>
        Your money. Your data. Your control.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
});
