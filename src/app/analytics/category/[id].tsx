import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/theme';
import { Card, CategoryIcon, EmptyState, HeaderBar, Screen, TransactionRow } from '@/components';
import { useAppStore } from '@/store/appStore';
import { getCategoryInsights } from '@/database/repositories';
import { formatPeriodLabel } from '@/utils/dates';
import { formatMoney } from '@/utils/money';
import type { Category, EnrichedTransaction } from '@/types/models';

export default function CategoryInsightsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, typography } = useTheme();
  const user = useAppStore((s) => s.user);
  const selectedPeriod = useAppStore((s) => s.selectedPeriod);
  const privacyMaskAmounts = useAppStore((s) => s.privacyMaskAmounts);

  const [data, setData] = useState<{
    category: Category | null;
    totalMinor: number;
    percentage: number;
    transactions: EnrichedTransaction[];
    topMerchants: Array<{ name: string; amountMinor: number; count: number }>;
  } | null>(null);

  const currency = user?.currency ?? 'INR';

  useEffect(() => {
    if (!user || !id) return;
    getCategoryInsights(user.id, id, selectedPeriod).then(setData);
  }, [user, id, selectedPeriod]);

  return (
    <Screen scroll contentContainerStyle={{ paddingBottom: 40 }}>
      <HeaderBar
        title={data?.category?.name ?? 'Category insights'}
        subtitle={formatPeriodLabel(selectedPeriod)}
        onBack={() => router.back()}
      />

      {data ? (
        <>
          <Card>
            <View style={styles.heroRow}>
              <CategoryIcon
                icon={data.category?.icon}
                color={data.category?.color}
                size={46}
              />
              <View style={{ marginLeft: 12 }}>
                <Text style={[typography.overline, { color: colors.textTertiary }]}>
                  Category Expenditure
                </Text>
                <Text style={[typography.amountLarge, { color: colors.textPrimary }]}>
                  {formatMoney(data.totalMinor, { currency, masked: privacyMaskAmounts })}
                </Text>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  {Math.round(data.percentage)}% of monthly spending
                </Text>
              </View>
            </View>
          </Card>

          {data.topMerchants.length > 0 ? (
            <Card style={{ marginTop: 14 }}>
              <Text style={[typography.sectionTitle, { color: colors.textPrimary, marginBottom: 10 }]}>
                Frequent merchants
              </Text>
              {data.topMerchants.map((m, idx) => (
                <View
                  key={m.name}
                  style={[
                    styles.merchantRow,
                    {
                      borderBottomWidth: idx === data.topMerchants.length - 1 ? 0 : StyleSheet.hairlineWidth,
                      borderBottomColor: colors.borderSubtle,
                    },
                  ]}
                >
                  <Text style={[typography.bodySmall, { color: colors.textPrimary, flex: 1 }]}>
                    {m.name} <Text style={{ color: colors.textTertiary }}>({m.count}×)</Text>
                  </Text>
                  <Text style={[typography.amountSmall, { color: colors.textPrimary }]}>
                    {formatMoney(m.amountMinor, { currency, masked: privacyMaskAmounts })}
                  </Text>
                </View>
              ))}
            </Card>
          ) : null}

          <Card style={{ marginTop: 14 }}>
            <Text style={[typography.sectionTitle, { color: colors.textPrimary, marginBottom: 4 }]}>
              Transactions
            </Text>
            {data.transactions.length === 0 ? (
              <EmptyState
                icon="receipt-outline"
                title="No transactions here"
                description="Nothing recorded in this category for the selected month."
              />
            ) : (
              data.transactions.map((tx, idx) => (
                <TransactionRow
                  key={tx.id}
                  item={tx}
                  showDate
                  hideBorder={idx === data.transactions.length - 1}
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
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  merchantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
});
