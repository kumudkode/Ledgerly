import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import {
  Card,
  CategoryIcon,
  EmptyState,
  ErrorState,
  HeaderBar,
  Screen,
  TransactionRow,
} from '@/components';
import { useAppStore } from '@/store/appStore';
import { listAccounts, queryTransactions } from '@/database/repositories';
import { ACCOUNT_TYPE_META } from '@/domain/accounting/defaults';
import { formatMoney } from '@/utils/money';
import type { AccountWithBalance, EnrichedTransaction } from '@/types/models';

export default function AccountDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, typography, radii } = useTheme();
  const user = useAppStore((s) => s.user);
  const dataVersion = useAppStore((s) => s.dataVersion);
  const privacyMaskAmounts = useAppStore((s) => s.privacyMaskAmounts);

  const [account, setAccount] = useState<AccountWithBalance | null>(null);
  const [txs, setTxs] = useState<EnrichedTransaction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    if (!user || !id) return;
    Promise.all([
      listAccounts(user.id, true),
      queryTransactions(user.id, { accountId: id, limit: 100 }),
    ])
      .then(([accts, history]) => {
        if (!active) return;
        setAccount(accts.find((a) => a.id === id) ?? null);
        setTxs(history);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, id, dataVersion]);

  if (!loading && !account) {
    return (
      <Screen>
        <HeaderBar title="Account" onBack={() => router.back()} />
        <ErrorState message="Account not found." onRetry={() => router.back()} />
      </Screen>
    );
  }

  const currency = account?.currency ?? 'INR';

  return (
    <Screen scroll contentContainerStyle={{ paddingBottom: 40 }}>
      <HeaderBar
        title={account?.name ?? 'Account'}
        subtitle={account ? `${ACCOUNT_TYPE_META[account.accountType].label} · Manual balance` : ''}
        onBack={() => router.back()}
        right={
          account ? (
            <Pressable
              onPress={() => router.push(`/accounts/edit?id=${account.id}`)}
              style={[styles.editBtn, { backgroundColor: colors.surface, borderColor: colors.borderSubtle, borderRadius: radii.md }]}
            >
              <Ionicons name="pencil-outline" size={18} color={colors.textPrimary} />
            </Pressable>
          ) : null
        }
      />

      {account ? (
        <>
          <Card>
            <View style={styles.heroRow}>
              <CategoryIcon icon={account.icon} color={account.color} size={46} />
              <View style={{ marginLeft: 12, flex: 1 }}>
                <Text style={[typography.overline, { color: colors.textTertiary }]}>
                  Current Recorded Balance
                </Text>
                <Text style={[typography.amountLarge, { color: colors.textPrimary, marginTop: 2 }]}>
                  {formatMoney(account.currentBalanceMinor, { currency, masked: privacyMaskAmounts })}
                </Text>
              </View>
            </View>

            <View style={styles.statsRow}>
              <View style={styles.stat}>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>Opening</Text>
                <Text style={[typography.amountSmall, { color: colors.textPrimary }]}>
                  {formatMoney(account.openingBalanceMinor, { currency, compact: true, masked: privacyMaskAmounts })}
                </Text>
              </View>
              <View style={styles.stat}>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>Inflows</Text>
                <Text style={[typography.amountSmall, { color: colors.income }]}>
                  {formatMoney(account.totalInflowMinor, { currency, compact: true, masked: privacyMaskAmounts })}
                </Text>
              </View>
              <View style={styles.stat}>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>Outflows</Text>
                <Text style={[typography.amountSmall, { color: colors.expense }]}>
                  {formatMoney(account.totalOutflowMinor, { currency, compact: true, masked: privacyMaskAmounts })}
                </Text>
              </View>
            </View>
          </Card>

          <Card style={{ marginTop: 14 }}>
            <Text style={[typography.sectionTitle, { color: colors.textPrimary, marginBottom: 6 }]}>
              Account activity
            </Text>
            {txs.length === 0 ? (
              <EmptyState
                icon="swap-horizontal-outline"
                title="No transactions yet"
                description="Expenses, income, and transfers linked to this account will appear here."
              />
            ) : (
              txs.map((tx, idx) => (
                <TransactionRow
                  key={tx.id}
                  item={tx}
                  showDate
                  hideBorder={idx === txs.length - 1}
                  masked={privacyMaskAmounts}
                  onPress={() => router.push(`/transaction/${tx.id}`)}
                />
              ))
            )}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  editBtn: {
    width: 40,
    height: 40,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(148,163,184,0.2)',
  },
  stat: {
    flex: 1,
  },
});
