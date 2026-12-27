import React, { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { Button, Card, HeaderBar, InputField, Screen } from '@/components';
import { useAppStore } from '@/store/appStore';
import { useToastStore } from '@/store/toastStore';
import { clearFinancialDataForUser, updateUserProfile } from '@/database/repositories';
import { closeActiveDatabase } from '@/database/client';
import { clearAuthSession } from '@/services/firebase/authService';

export default function ProfileScreen() {
  const { colors, typography } = useTheme();
  const user = useAppStore((s) => s.user);
  const setUser = useAppStore((s) => s.setUser);
  const resetSession = useAppStore((s) => s.resetSession);
  const showToast = useToastStore((s) => s.show);

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [timezone, setTimezone] = useState(user?.timezone ?? 'Asia/Kolkata');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!user || !displayName.trim()) return;
    setSaving(true);
    try {
      const updated = await updateUserProfile(user.id, {
        displayName: displayName.trim(),
        timezone: timezone.trim() || user.timezone,
      });
      setUser(updated);
      showToast('Profile saved', 'success');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = () => {
    Alert.alert(
      'Sign out of Ledgerly?',
      'Your isolated local database stays safe on this device. Switching accounts will never mix financial data.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign out',
          onPress: async () => {
            await clearAuthSession();
            await closeActiveDatabase();
            resetSession();
            router.replace('/(auth)/welcome');
          },
        },
      ],
    );
  };

  const handleDeleteAccount = () => {
    if (!user) return;
    Alert.alert(
      'Delete local profile & data?',
      'This permanently clears all financial records for this account on this device and signs you out.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete permanently',
          style: 'destructive',
          onPress: async () => {
            await clearFinancialDataForUser(user.id);
            await clearAuthSession();
            await closeActiveDatabase();
            resetSession();
            router.replace('/(auth)/welcome');
          },
        },
      ],
    );
  };

  return (
    <Screen scroll keyboardAvoiding contentContainerStyle={{ paddingBottom: 40 }}>
      <HeaderBar title="Profile & account" onBack={() => router.back()} />

      <Card style={{ marginBottom: 16 }}>
        <View style={styles.row}>
          <View style={[styles.avatar, { backgroundColor: colors.accentMuted }]}>
            <Text style={[typography.screenTitle, { color: colors.accent }]}>
              {(user?.displayName ?? 'L').slice(0, 1).toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1, marginLeft: 14 }}>
            <Text style={[typography.cardTitle, { color: colors.textPrimary }]}>
              {user?.email ?? 'local@ledgerly.device'}
            </Text>
            <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
              Isolated local DB · Currency: {user?.currency ?? 'INR'}
            </Text>
          </View>
        </View>
      </Card>

      <View style={{ gap: 14 }}>
        <InputField
          label="Display name"
          value={displayName}
          onChangeText={setDisplayName}
        />
        <InputField
          label="Reporting timezone"
          value={timezone}
          onChangeText={setTimezone}
          helperText="Used for daily check-in streaks and monthly/yearly reporting boundaries."
        />
      </View>

      <View style={{ marginTop: 22, gap: 10 }}>
        <Button title="Save profile" onPress={handleSave} loading={saving} />
        <Button
          title="Sign out"
          variant="secondary"
          onPress={handleSignOut}
          leftIcon={<Ionicons name="log-out-outline" size={18} color={colors.textPrimary} />}
        />
        <Button
          title="Delete profile & local data"
          variant="danger"
          onPress={handleDeleteAccount}
          leftIcon={<Ionicons name="trash-outline" size={18} color={colors.error} />}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
