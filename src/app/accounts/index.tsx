import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { Card, CategoryIcon, EmptyState, HeaderBar, Screen } from '@/components';
import { useAppStore } from '@/store/appStore';
import { listAccounts } from '@/database/repositories';
import { computeCombinedBalance } from '@/domain/accounting/engine';
import { ACCOUNT_TYPE_META } from '@/domain/accounting/defaults';
import { formatMoney } from '@/utils/money';
import type { AccountWithBalance } from '@/types/models';

export default function AccountsOverviewScreen() {
  const { colors, typography, radii } = useTheme();
  const user = useAppStore((s) => s.user);
  const dataVersion = useAppStore((s) => s.dataVersion);
  const privacyMaskAmounts = useAppStore((s) => s.privacyMaskAmounts);

  const [accounts, setAccounts] = useState<AccountWithBalance[]>([]);
  const currency = user?.currency ?? 'INR';

  useEffect(() => {
    let active = true;
    if (!user) return;
    listAccounts(user.id, true).then((rows) => {
      if (active) setAccounts(rows);
    });
    return () => {
      active = false;
    };
  }, [user, dataVersion]);

  const activeAccounts = accounts.filter((a) => !a.isArchived);
  const combined = computeCombinedBalance(activeAccounts);

  return (
    <Screen scroll contentContainerStyle={{ paddingBottom: 40 }}>
      <HeaderBar
        title="Accounts"
        subtitle="Manually maintained balances"
        onBack={() => router.back()}
        right={
          <Pressable
            onPress={() => router.push('/accounts/edit')}
            style={[styles.addBtn, { backgroundColor: colors.accentMuted, borderRadius: radii.md }]}
            accessibilityLabel="Add account"
          >
            <Ionicons name="add" size={22} color={colors.accent} />
          </Pressable>
        }
      />

      <Card style={{ marginBottom: 16 }}>
        <Text style={[typography.overline, { color: colors.textTertiary }]}>
          Combined Net Balance
        </Text>
        <Text style={[typography.amountHero, { color: colors.textPrimary, marginTop: 6 }]}>
          {formatMoney(combined.netWorthMinor, { currency, masked: privacyMaskAmounts })}
        </Text>
        <View style={styles.metaRow}>
          <View>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>Assets</Text>
            <Text style={[typography.amountSmall, { color: colors.income }]}>
              {formatMoney(combined.totalAssetsMinor, { currency, compact: true, masked: privacyMaskAmounts })}
            </Text>
          </View>
          <View>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>Card balances owed</Text>
            <Text style={[typography.amountSmall, { color: colors.expense }]}>
              {formatMoney(combined.totalLiabilitiesMinor, { currency, compact: true, masked: privacyMaskAmounts })}
            </Text>
          </View>
        </View>
      </Card>

      {accounts.length === 0 ? (
        <EmptyState
          icon="wallet-outline"
          title="No accounts yet"
          description="Add a cash, bank, wallet, or credit card account to start tracking."
          actionTitle="Create account"
          onAction={() => router.push('/accounts/edit')}
        />
      ) : (
        <View style={{ gap: 10 }}>
          {accounts.map((acct) => (
            <Card
              key={acct.id}
              onPress={() => router.push(`/accounts/${acct.id}`)}
              style={{ opacity: acct.isArchived ? 0.55 : 1 }}
            >
              <View style={styles.acctRow}>
                <CategoryIcon icon={acct.icon} color={acct.color} size={44} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[typography.cardTitle, { color: colors.textPrimary }]}>
                    {acct.name}
                  </Text>
                  <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
                    {ACCOUNT_TYPE_META[acct.accountType].label}
                    {acct.isArchived ? ' · Archived' : ' · Manual'}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text
                    style={[
                      typography.amountSmall,
                      {
                        color: acct.currentBalanceMinor < 0 ? colors.expense : colors.textPrimary,
                      },
                    ]}
                  >
                    {formatMoney(acct.currentBalanceMinor, { currency: acct.currency, masked: privacyMaskAmounts })}
                  </Text>
                </View>
              </View>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  addBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(148,163,184,0.2)',
  },
  acctRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
