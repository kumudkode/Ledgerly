import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import {
  Card,
  CategoryIcon,
  HeaderBar,
  MonthlyComparisonBarChart,
  ProgressBar,
  Screen,
} from '@/components';
import { useAppStore } from '@/store/appStore';
import { getAnnualSummary } from '@/database/repositories';
import { formatMoney } from '@/utils/money';
import type { AnnualSummary } from '@/types/models';

export default function AnnualAnalyticsScreen() {
  const { colors, typography, radii } = useTheme();
  const user = useAppStore((s) => s.user);
  const selectedYear = useAppStore((s) => s.selectedYear);
  const setSelectedYear = useAppStore((s) => s.setSelectedYear);
  const dataVersion = useAppStore((s) => s.dataVersion);
  const privacyMaskAmounts = useAppStore((s) => s.privacyMaskAmounts);

  const [summary, setSummary] = useState<AnnualSummary | null>(null);
  const currency = user?.currency ?? 'INR';

  useEffect(() => {
    let active = true;
    if (!user) return;
    getAnnualSummary(user.id, selectedYear).then((res) => {
      if (active) setSummary(res);
    });
    return () => {
      active = false;
    };
  }, [user, selectedYear, dataVersion]);

  return (
    <Screen scroll contentContainerStyle={{ paddingBottom: 40 }}>
      <HeaderBar
        title="Annual report"
        subtitle={`Jan – Dec ${selectedYear}`}
        onBack={() => router.back()}
      />

      {/* Year selector */}
      <View style={[styles.yearBar, { backgroundColor: colors.surface, borderColor: colors.borderSubtle, borderRadius: radii.pill }]}>
        <Pressable onPress={() => setSelectedYear(selectedYear - 1)} hitSlop={10} style={styles.arrow}>
          <Ionicons name="chevron-back" size={18} color={colors.textSecondary} />
        </Pressable>
        <Text style={[typography.cardTitle, { color: colors.textPrimary, minWidth: 80, textAlign: 'center' }]}>
          {selectedYear}
        </Text>
        <Pressable onPress={() => setSelectedYear(selectedYear + 1)} hitSlop={10} style={styles.arrow}>
          <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
        </Pressable>
      </View>

      <Card style={{ marginTop: 14 }}>
        <Text style={[typography.overline, { color: colors.textTertiary }]}>
          Total Annual Expenditure
        </Text>
        <Text style={[typography.amountHero, { color: colors.textPrimary, marginTop: 6 }]}>
          {formatMoney(summary?.totalExpenseMinor ?? 0, { currency, masked: privacyMaskAmounts })}
        </Text>

        <View style={styles.grid}>
          <View style={styles.cell}>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>Income</Text>
            <Text style={[typography.amountSmall, { color: colors.income }]}>
              {formatMoney(summary?.totalIncomeMinor ?? 0, { currency, compact: true, masked: privacyMaskAmounts })}
            </Text>
          </View>
          <View style={styles.cell}>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>Net flow</Text>
            <Text style={[typography.amountSmall, { color: (summary?.netCashFlowMinor ?? 0) >= 0 ? colors.income : colors.expense }]}>
              {formatMoney(summary?.netCashFlowMinor ?? 0, { currency, showSign: true, compact: true, masked: privacyMaskAmounts })}
            </Text>
          </View>
          <View style={styles.cell}>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>Avg / month</Text>
            <Text style={[typography.amountSmall, { color: colors.textPrimary }]}>
              {formatMoney(summary?.averageMonthlyExpenseMinor ?? 0, { currency, compact: true, masked: privacyMaskAmounts })}
            </Text>
          </View>
          <View style={styles.cell}>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>Peak month</Text>
            <Text style={[typography.amountSmall, { color: colors.textPrimary }]}>
              {summary?.highestSpendingMonth?.label ?? '—'}
            </Text>
          </View>
        </View>
      </Card>

      <Card style={{ marginTop: 14 }}>
        <Text style={[typography.sectionTitle, { color: colors.textPrimary }]}>
          January to December
        </Text>
        <View style={{ marginTop: 12 }}>
          <MonthlyComparisonBarChart
            currency={currency}
            height={185}
            data={(summary?.months ?? []).map((m) => ({
              label: m.label[0] ?? m.label,
              incomeMinor: m.incomeMinor,
              expenseMinor: m.expenseMinor,
            }))}
          />
        </View>
      </Card>

      {summary && summary.categoryTotals.length > 0 ? (
        <Card style={{ marginTop: 14 }}>
          <Text style={[typography.sectionTitle, { color: colors.textPrimary, marginBottom: 12 }]}>
            Annual category breakdown
          </Text>
          <View style={{ gap: 12 }}>
            {summary.categoryTotals.map((cat) => (
              <View key={cat.categoryId} style={styles.catRow}>
                <CategoryIcon icon={cat.categoryIcon} color={cat.categoryColor} size={36} />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <View style={styles.catHead}>
                    <Text style={[typography.bodySmall, { color: colors.textPrimary, fontWeight: '600' }]}>
                      {cat.categoryName}
                    </Text>
                    <Text style={[typography.amountSmall, { color: colors.textPrimary, fontSize: 13 }]}>
                      {formatMoney(cat.amountMinor, { currency, compact: true, masked: privacyMaskAmounts })} ({Math.round(cat.percentage)}%)
                    </Text>
                  </View>
                  <ProgressBar
                    progress={cat.percentage / 100}
                    color={cat.categoryColor}
                    height={5}
                    style={{ marginTop: 5 }}
                  />
                </View>
              </View>
            ))}
          </View>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  yearBar: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 5,
  },
  arrow: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(148,163,184,0.2)',
    gap: 12,
  },
  cell: {
    width: '46%',
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  catHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
