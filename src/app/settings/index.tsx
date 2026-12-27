import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useTheme } from '@/theme';
import { Card, HeaderBar, Screen } from '@/components';
import { useAppStore } from '@/store/appStore';
import { useToastStore } from '@/store/toastStore';
import { setPreference } from '@/database/repositories';
import { scheduleDailyReminder } from '@/services/notifications/reminderService';
import { closeActiveDatabase } from '@/database/client';
import { resetDemoModeData } from '@/services/demo/demoMode';
import type { ThemePreference } from '@/types/models';

export default function SettingsScreen() {
  const { colors, typography, radii } = useTheme();
  const user = useAppStore((s) => s.user);
  const isDemoMode = useAppStore((s) => s.isDemoMode);
  const themePreference = useAppStore((s) => s.themePreference);
  const setThemePreference = useAppStore((s) => s.setThemePreference);
  const remindersEnabled = useAppStore((s) => s.remindersEnabled);
  const setReminders = useAppStore((s) => s.setReminders);
  const bumpDataVersion = useAppStore((s) => s.bumpDataVersion);
  const resetSession = useAppStore((s) => s.resetSession);
  const showToast = useToastStore((s) => s.show);

  const cycleTheme = async (pref: ThemePreference) => {
    setThemePreference(pref);
    if (user) await setPreference(user.id, 'theme_preference', pref);
  };

  const toggleReminders = async (next: boolean) => {
    const res = await scheduleDailyReminder(next, 20, 30);
    if (!res.ok && next) {
      showToast(res.message ?? 'Could not enable reminders.', 'warning');
      return;
    }
    setReminders(next, '20:30');
    if (user) await setPreference(user.id, 'reminders_enabled', next ? 'true' : 'false');
    showToast(next ? 'Daily reminder scheduled for 8:30 PM' : 'Daily reminders turned off', 'info');
  };

  const appVersion = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <Screen scroll contentContainerStyle={{ paddingBottom: 40 }}>
      <HeaderBar title="Settings" onBack={() => router.back()} />

      {/* Profile card */}
      <Card onPress={() => router.push('/settings/profile')}>
        <View style={styles.profileRow}>
          <View style={[styles.avatar, { backgroundColor: colors.accentMuted }]}>
            <Text style={[typography.sectionTitle, { color: colors.accent }]}>
              {(user?.displayName ?? 'L').slice(0, 1).toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={[typography.cardTitle, { color: colors.textPrimary }]}>
              {user?.displayName ?? 'Ledgerly User'}
            </Text>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              {user?.email ?? 'local@ledgerly.device'} · {user?.currency ?? 'INR'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
        </View>
      </Card>

      {/* Appearance */}
      <Text style={[typography.overline, { color: colors.textTertiary, marginTop: 20, marginBottom: 8 }]}>
        Appearance
      </Text>
      <Card>
        <View style={styles.themeRow}>
          {(['dark', 'light', 'system'] as ThemePreference[]).map((pref) => {
            const active = themePreference === pref;
            return (
              <Pressable
                key={pref}
                onPress={() => cycleTheme(pref)}
                style={[
                  styles.themeChip,
                  {
                    backgroundColor: active ? colors.accentMuted : colors.surfaceElevated,
                    borderColor: active ? colors.accent : 'transparent',
                    borderRadius: radii.md,
                  },
                ]}
              >
                <Text
                  style={[
                    typography.label,
                    { color: active ? colors.accent : colors.textSecondary, textTransform: 'capitalize' },
                  ]}
                >
                  {pref}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      {/* Finance setup */}
      <Text style={[typography.overline, { color: colors.textTertiary, marginTop: 20, marginBottom: 8 }]}>
        Workspace
      </Text>
      <Card padding={6}>
        <SettingsItem
          icon="wallet-outline"
          title="Accounts"
          subtitle="Manage cash, bank, wallet & credit cards"
          onPress={() => router.push('/accounts')}
        />
        <SettingsItem
          icon="pricetags-outline"
          title="Categories"
          subtitle="Create, edit, or archive categories"
          onPress={() => router.push('/categories')}
        />
        <SettingsItem
          icon="flag-outline"
          title="Budgets"
          subtitle="Monthly and category spending targets"
          onPress={() => router.push('/budgets')}
          last
        />
      </Card>

      {/* Data, security & export */}
      <Text style={[typography.overline, { color: colors.textTertiary, marginTop: 20, marginBottom: 8 }]}>
        Data & Privacy
      </Text>
      <Card padding={6}>
        <SettingsItem
          icon="shield-checkmark-outline"
          title="Security & privacy"
          subtitle="Biometric lock & local data controls"
          onPress={() => router.push('/settings/security')}
        />
        <SettingsItem
          icon="cloud-upload-outline"
          title="Backup & restore"
          subtitle="AES-256-GCM encrypted backup & Google Drive"
          onPress={() => router.push('/settings/backup')}
        />
        <SettingsItem
          icon="document-text-outline"
          title="Reports & export"
          subtitle="Generate CSV spreadsheets and PDF statements"
          onPress={() => router.push('/settings/export')}
          last
        />
      </Card>

      {/* Notifications */}
      <Text style={[typography.overline, { color: colors.textTertiary, marginTop: 20, marginBottom: 8 }]}>
        Reminders
      </Text>
      <Card>
        <View style={styles.switchRow}>
          <View style={{ flex: 1, marginRight: 12 }}>
            <Text style={[typography.cardTitle, { color: colors.textPrimary }]}>
              Daily check-in reminder
            </Text>
            <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
              Local notification at 8:30 PM (no server needed)
            </Text>
          </View>
          <Switch
            value={remindersEnabled}
            onValueChange={toggleReminders}
            trackColor={{ false: colors.surfaceElevated, true: colors.accent }}
          />
        </View>
      </Card>

      {isDemoMode && user ? (
        <>
          <Text style={[typography.overline, { color: colors.warning, marginTop: 20, marginBottom: 8 }]}>
            Demo Mode Sandbox
          </Text>
          <Card padding={6}>
            <SettingsItem
              icon="refresh-outline"
              title="Reset demo data"
              subtitle="Restore sample accounts and transactions"
              onPress={async () => {
                await resetDemoModeData(user);
                bumpDataVersion();
                showToast('Demo data reset', 'info');
              }}
            />
            <SettingsItem
              icon="exit-outline"
              title="Exit Demo Mode"
              subtitle="Return to Welcome without affecting real records"
              onPress={async () => {
                await closeActiveDatabase();
                resetSession();
                router.replace('/(auth)/welcome');
              }}
              last
            />
          </Card>
        </>
      ) : null}

      <Text style={[typography.caption, { color: colors.textTertiary, textAlign: 'center', marginTop: 24 }]}>
        Ledgerly v{appVersion} · Your money. Your data. Your control.
      </Text>
    </Screen>
  );
}

function SettingsItem({
  icon,
  title,
  subtitle,
  onPress,
  last = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  onPress: () => void;
  last?: boolean;
}) {
  const { colors, typography } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.item,
        {
          borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth,
          borderBottomColor: colors.borderSubtle,
          backgroundColor: pressed ? colors.surfacePressed : 'transparent',
          borderRadius: 12,
        },
      ]}
    >
      <View style={[styles.itemIcon, { backgroundColor: colors.surfaceElevated }]}>
        <Ionicons name={icon} size={18} color={colors.accent} />
      </View>
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={[typography.cardTitle, { color: colors.textPrimary }]}>{title}</Text>
        <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 1 }]}>
          {subtitle}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  themeChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderWidth: 1,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
  },
  itemIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
