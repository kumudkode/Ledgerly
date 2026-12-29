import React, { useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { Ionicons } from '@expo/vector-icons';
import { LedgerlyThemeProvider, useTheme } from '@/theme';
import { useAppStore } from '@/store/appStore';
import { Button, DemoBanner, LedgerlyLogo, ToastHost } from '@/components';
import { authenticateWithBiometrics } from '@/services/security/securityService';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

function RootContent() {
  const { colors, typography } = useTheme();
  const biometricLockEnabled = useAppStore((s) => s.biometricLockEnabled);
  const isAppLocked = useAppStore((s) => s.isAppLocked);
  const setAppLocked = useAppStore((s) => s.setAppLocked);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' && biometricLockEnabled) {
        setAppLocked(true);
      }
    });
    return () => sub.remove();
  }, [biometricLockEnabled, setAppLocked]);

  const handleUnlock = async () => {
    setUnlockError(null);
    const res = await authenticateWithBiometrics('Unlock your Ledgerly data');
    if (res.success) {
      setAppLocked(false);
    } else {
      setUnlockError(res.error ?? 'Authentication required.');
    }
  };

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <StatusBar style={colors.isDark ? 'light' : 'dark'} />
      <DemoBanner />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
        <Stack.Screen name="(onboarding)" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen
          name="transaction/add"
          options={{
            presentation: 'formSheet',
            sheetAllowedDetents: [0.85, 1],
            sheetInitialDetentIndex: 1,
            sheetGrabberVisible: true,
            sheetCornerRadius: 28,
          }}
        />
        <Stack.Screen name="transaction/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="categories/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="accounts/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="accounts/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen
          name="accounts/edit"
          options={{
            presentation: 'formSheet',
            sheetAllowedDetents: [0.85, 1],
            sheetInitialDetentIndex: 1,
            sheetGrabberVisible: true,
            sheetCornerRadius: 28,
          }}
        />
        <Stack.Screen name="analytics/annual" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="analytics/category/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="budgets/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen
          name="budgets/edit"
          options={{
            presentation: 'formSheet',
            sheetAllowedDetents: [0.85, 1],
            sheetInitialDetentIndex: 1,
            sheetGrabberVisible: true,
            sheetCornerRadius: 28,
          }}
        />
        <Stack.Screen name="journey/mission/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="journey/achievements" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen
          name="journey/wrapped"
          options={{ presentation: 'fullScreenModal', animation: 'fade_from_bottom' }}
        />
        <Stack.Screen name="settings/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="settings/security" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="settings/backup" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="settings/export" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="settings/profile" options={{ animation: 'slide_from_right' }} />
      </Stack>

      {isAppLocked ? (
        <View style={[StyleSheet.absoluteFill, styles.lockOverlay, { backgroundColor: colors.background }]}>
          <LedgerlyLogo size={68} />
          <Text style={[typography.screenTitle, { color: colors.textPrimary, marginTop: 22 }]}>
            Ledgerly is locked
          </Text>
          <Text
            style={[
              typography.bodySmall,
              { color: colors.textSecondary, textAlign: 'center', marginTop: 8, maxWidth: 260 },
            ]}
          >
            Authenticate to view your local financial records.
          </Text>
          {unlockError ? (
            <Text style={[typography.caption, { color: colors.error, marginTop: 12 }]}>
              {unlockError}
            </Text>
          ) : null}
          <View style={{ width: '100%', maxWidth: 260, marginTop: 26 }}>
            <Button
              title="Unlock with biometrics"
              onPress={handleUnlock}
              leftIcon={<Ionicons name="finger-print-outline" size={18} color={colors.accentText} />}
            />
          </View>
        </View>
      ) : null}

      <ToastHost />
    </View>
  );
}

export default function RootLayout() {
  const themePreference = useAppStore((s) => s.themePreference);
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded) {
      SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [fontsLoaded]);

  if (!fontsLoaded) {
    return null;
  }

  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaProvider>
        <LedgerlyThemeProvider preference={themePreference}>
          <RootContent />
        </LedgerlyThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  lockOverlay: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    zIndex: 1000,
  },
});
