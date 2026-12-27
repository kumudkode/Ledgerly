import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme';
import { Button, Card, InputField, Screen } from '@/components';
import { useAppStore } from '@/store/appStore';
import { setPreference, updateUserProfile, upsertBudget } from '@/database/repositories';
import { scheduleDailyReminder } from '@/services/notifications/reminderService';
import { parseAmountToMinor } from '@/utils/money';
import { getCurrentPeriod, getDeviceTimezone } from '@/utils/dates';
import type { CurrencyCode, ThemePreference } from '@/types/models';

const CURRENCIES: Array<{ code: CurrencyCode; label: string }> = [
  { code: 'INR', label: '₹ INR' },
  { code: 'USD', label: '$ USD' },
  { code: 'EUR', label: '€ EUR' },
  { code: 'GBP', label: '£ GBP' },
];

export default function ProfileOnboardingScreen() {
  const { colors, typography, radii } = useTheme();
  const user = useAppStore((s) => s.user);
  const setUser = useAppStore((s) => s.setUser);
  const themePreference = useAppStore((s) => s.themePreference);
  const setThemePreference = useAppStore((s) => s.setThemePreference);
  const setReminders = useAppStore((s) => s.setReminders);

  const [name, setName] = useState(user?.displayName ?? '');
  const [currency, setCurrency] = useState<CurrencyCode>(user?.currency ?? 'INR');
  const [timezone, setTimezone] = useState(user?.timezone ?? getDeviceTimezone());
  const [budgetStr, setBudgetStr] = useState('');
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleNext = async () => {
    if (!user) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter your display name.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const updated = await updateUserProfile(user.id, {
        displayName: trimmed,
        currency,
        timezone: timezone.trim() || getDeviceTimezone(),
      });
      setUser(updated);
      await setPreference(user.id, 'theme_preference', themePreference);
      await setPreference(user.id, 'reminders_enabled', reminderEnabled ? 'true' : 'false');
      setReminders(reminderEnabled, '20:30');
      if (reminderEnabled) {
        await scheduleDailyReminder(true, 20, 30);
      }

      if (budgetStr.trim()) {
        const budgetMinor = parseAmountToMinor(budgetStr);
        if (budgetMinor && budgetMinor > 0) {
          await upsertBudget({
            userId: user.id,
            categoryId: null,
            period: getCurrentPeriod(timezone),
            amountMinor: budgetMinor,
            alertThreshold: 0.8,
            isRecurring: true,
          });
        }
      }

      router.push('/(onboarding)/accounts');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save preferences.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll keyboardAvoiding contentContainerStyle={styles.content}>
      <Text style={[typography.overline, { color: colors.accent }]}>Step 1 of 2</Text>
      <Text style={[typography.screenTitle, { color: colors.textPrimary, marginTop: 6 }]}>
        Make Ledgerly yours
      </Text>
      <Text style={[typography.bodySmall, { color: colors.textSecondary, marginTop: 6 }]}>
        We only ask for what powers your local ledger and monthly reports.
      </Text>

      <View style={{ marginTop: 24, gap: 18 }}>
        <InputField
          label="Display name"
          placeholder="How should we greet you?"
          value={name}
          onChangeText={setName}
          errorText={error ?? undefined}
        />

        <View>
          <Text style={[typography.label, { color: colors.textSecondary, marginBottom: 8 }]}>
            Preferred currency
          </Text>
          <View style={styles.chipRow}>
            {CURRENCIES.map((item) => {
              const active = currency === item.code;
              return (
                <Pressable
                  key={item.code}
                  onPress={() => setCurrency(item.code)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.accentMuted : colors.surface,
                      borderColor: active ? colors.accent : colors.border,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <Text style={[typography.label, { color: active ? colors.accent : colors.textPrimary }]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <InputField
          label="Reporting timezone"
          value={timezone}
          onChangeText={setTimezone}
          helperText="Used to group transactions into accurate daily, monthly, and yearly reports."
        />

        <InputField
          label="Monthly budget (optional)"
          placeholder={currency === 'INR' ? 'e.g. 40,000' : 'e.g. 2,000'}
          value={budgetStr}
          onChangeText={setBudgetStr}
          keyboardType="decimal-pad"
          helperText="You can add category-specific budgets anytime."
        />

        <View>
          <Text style={[typography.label, { color: colors.textSecondary, marginBottom: 8 }]}>
            Appearance
          </Text>
          <View style={styles.chipRow}>
            {(['dark', 'light', 'system'] as ThemePreference[]).map((pref) => {
              const active = themePreference === pref;
              return (
                <Pressable
                  key={pref}
                  onPress={() => setThemePreference(pref)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.accentMuted : colors.surface,
                      borderColor: active ? colors.accent : colors.border,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <Text
                    style={[
                      typography.label,
                      {
                        color: active ? colors.accent : colors.textPrimary,
                        textTransform: 'capitalize',
                      },
                    ]}
                  >
                    {pref}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Card>
          <View style={styles.switchRow}>
            <View style={{ flex: 1, marginRight: 12 }}>
              <Text style={[typography.cardTitle, { color: colors.textPrimary }]}>
                Daily check-in reminder
              </Text>
              <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
                Gentle reminder at 8:30 PM local time
              </Text>
            </View>
            <Switch
              value={reminderEnabled}
              onValueChange={setReminderEnabled}
              trackColor={{ false: colors.surfaceElevated, true: colors.accent }}
            />
          </View>
        </Card>
      </View>

      <View style={{ marginTop: 28 }}>
        <Button title="Continue to accounts" onPress={handleNext} loading={saving} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: 20,
    paddingBottom: 36,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
