import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { Button, Card, InputField, Screen } from '@/components';
import { useAppStore } from '@/store/appStore';
import { createAccountWithOpeningBalance, setPreference } from '@/database/repositories';
import { ACCOUNT_TYPE_META } from '@/domain/accounting/defaults';
import { parseAmountToMinor } from '@/utils/money';
import { getLocalDateString } from '@/utils/dates';
import type { AccountType } from '@/types/models';

const PRESET_TYPES: AccountType[] = ['cash', 'bank', 'credit_card', 'wallet'];

export default function InitialAccountsScreen() {
  const { colors, typography, radii } = useTheme();
  const user = useAppStore((s) => s.user);
  const setOnboardingCompleted = useAppStore((s) => s.setOnboardingCompleted);
  const bumpDataVersion = useAppStore((s) => s.bumpDataVersion);

  const [selected, setSelected] = useState<Record<AccountType, boolean>>({
    cash: true,
    bank: true,
    credit_card: false,
    wallet: false,
  });
  const [balances, setBalances] = useState<Record<AccountType, string>>({
    cash: '',
    bank: '',
    credit_card: '',
    wallet: '',
  });
  const [saving, setSaving] = useState(false);

  const finishSetup = async (useDefaultCashOnly: boolean) => {
    if (!user) return;
    setSaving(true);
    try {
      const today = getLocalDateString(new Date(), user.timezone);
      const typesToCreate: AccountType[] = useDefaultCashOnly
        ? ['cash']
        : PRESET_TYPES.filter((t) => selected[t]);

      const finalTypes: AccountType[] = typesToCreate.length > 0 ? typesToCreate : ['cash'];

      for (const acctType of finalTypes) {
        const meta = ACCOUNT_TYPE_META[acctType];
        const parsed = useDefaultCashOnly ? 0 : parseAmountToMinor(balances[acctType] ?? '');
        const openingBalanceMinor = parsed ?? 0;

        await createAccountWithOpeningBalance({
          userId: user.id,
          name: meta.label,
          accountType: acctType,
          currency: user.currency,
          openingBalanceMinor,
          openingDate: today,
          icon: meta.icon,
          color: meta.defaultColor,
        });
      }

      await setPreference(user.id, 'onboarding_completed', 'true');
      setOnboardingCompleted(true);
      bumpDataVersion();
      router.replace('/(tabs)/home');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll keyboardAvoiding contentContainerStyle={styles.content}>
      <Text style={[typography.overline, { color: colors.accent }]}>Step 2 of 2</Text>
      <Text style={[typography.screenTitle, { color: colors.textPrimary, marginTop: 6 }]}>
        Set up your accounts
      </Text>
      <Text style={[typography.bodySmall, { color: colors.textSecondary, marginTop: 6 }]}>
        Select the accounts you track manually. No bank login, PINs, OTPs, or card numbers are ever requested.
      </Text>

      <View style={{ marginTop: 22, gap: 12 }}>
        {PRESET_TYPES.map((type) => {
          const meta = ACCOUNT_TYPE_META[type];
          const isOn = selected[type];
          return (
            <Card
              key={type}
              style={{
                borderColor: isOn ? colors.accent : colors.borderSubtle,
              }}
            >
              <Pressable
                onPress={() => setSelected((s) => ({ ...s, [type]: !s[type] }))}
                style={styles.row}
              >
                <View
                  style={[
                    styles.iconBox,
                    { backgroundColor: `${meta.defaultColor}22`, borderRadius: radii.sm },
                  ]}
                >
                  <Ionicons
                    name={meta.icon as keyof typeof Ionicons.glyphMap}
                    size={20}
                    color={meta.defaultColor}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[typography.cardTitle, { color: colors.textPrimary }]}>
                    {meta.label}
                  </Text>
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>
                    {meta.helper}
                  </Text>
                </View>
                <Ionicons
                  name={isOn ? 'checkmark-circle' : 'ellipse-outline'}
                  size={24}
                  color={isOn ? colors.accent : colors.textTertiary}
                />
              </Pressable>

              {isOn ? (
                <View style={{ marginTop: 12 }}>
                  <InputField
                    label={type === 'credit_card' ? 'Current owed balance (use negative, e.g. -2500)' : 'Opening balance (optional)'}
                    placeholder="0"
                    keyboardType="numbers-and-punctuation"
                    value={balances[type]}
                    onChangeText={(val) => setBalances((b) => ({ ...b, [type]: val }))}
                  />
                </View>
              ) : null}
            </Card>
          );
        })}
      </View>

      <View style={{ marginTop: 26, gap: 10 }}>
        <Button
          title="Finish & open Ledgerly"
          onPress={() => finishSetup(false)}
          loading={saving}
        />
        <Button
          title="Skip and start with Cash account"
          variant="ghost"
          onPress={() => finishSetup(true)}
          disabled={saving}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: 20,
    paddingBottom: 36,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBox: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
});
