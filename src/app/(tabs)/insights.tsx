import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import {
  AnimatedEntry,
  Card,
  CategoryDonutChart,
  CategoryIcon,
  EmptyState,
  HeaderBar,
  MonthlyComparisonBarChart,
  PeriodSelector,
  Screen,
  SpendingTrendChart,
} from '@/components';
import { useAppStore } from '@/store/appStore';
import {
  getMonthlySummary,
  listBudgetsWithProgress,
  queryTransactions,
} from '@/database/repositories';
import { generatePersonalInsights } from '@/domain/analytics/insights';
import { formatPeriodLabel, shiftPeriod } from '@/utils/dates';
import { formatMoney } from '@/utils/money';
import type { BudgetProgress, MonthlySummary } from '@/types/models';

export default function InsightsScreen() {
  const { colors, typography, radii } = useTheme();
  const user = useAppStore((s) => s.user);
  const selectedPeriod = useAppStore((s) => s.selectedPeriod);
  const setSelectedPeriod = useAppStore((s) => s.setSelectedPeriod);
  const dataVersion = useAppStore((s) => s.dataVersion);
  const privacyMaskAmounts = useAppStore((s) => s.privacyMaskAmounts);

  const [summary, setSummary] = useState<MonthlySummary | null>(null);
  const [prevSummary, setPrevSummary] = useState<MonthlySummary | null>(null);
  const [overallBudget, setOverallBudget] = useState<BudgetProgress | null>(null);
  const [uncategorizedCount, setUncategorizedCount] = useState(0);
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);

  const currency = user?.currency ?? 'INR';

  useEffect(() => {
    let active = true;
    if (!user) return;
    const prev = shiftPeriod(selectedPeriod, -1);
    Promise.all([
      getMonthlySummary(user.id, selectedPeriod),
      getMonthlySummary(user.id, prev),
      listBudgetsWithProgress(user.id, selectedPeriod),
      queryTransactions(user.id, { period: selectedPeriod }),
    ]).then(([cur, prv, budgets, txs]) => {
      if (!active) return;
      setSummary(cur);
      setPrevSummary(prv);
      setOverallBudget(budgets.find((b) => b.categoryId === null) ?? null);
      setUncategorizedCount(
        txs.filter(
          (t) =>
            t.status === 'confirmed' &&
            !t.categoryId &&
            (t.type === 'expense' || t.type === 'credit_card_purchase'),
        ).length,
      );
      setSelectedCatId(null);
    });
    return () => {
      active = false;
    };
  }, [user, selectedPeriod, dataVersion]);

  const hasCurrentActivity =
    Boolean(summary) && ((summary?.totalExpenseMinor ?? 0) > 0 || (summary?.totalIncomeMinor ?? 0) > 0);
  const hasPrevData =
    Boolean(prevSummary) &&
    ((prevSummary?.totalExpenseMinor ?? 0) > 0 || (prevSummary?.totalIncomeMinor ?? 0) > 0);

  const expenseDelta =
    summary && prevSummary && hasPrevData
      ? summary.totalExpenseMinor - prevSummary.totalExpenseMinor
      : null;

  const insights = useMemo(() => {
    if (!summary) return [];
    return generatePersonalInsights({
      summary,
      prevSummary: hasPrevData ? prevSummary : null,
      overallBudget,
      uncategorizedCount,
      currency,
      masked: privacyMaskAmounts,
    });
  }, [summary, prevSummary, hasPrevData, overallBudget, uncategorizedCount, currency, privacyMaskAmounts]);

  const donutSlices = (summary?.categoryTotals ?? []).map((c) => ({
    id: c.categoryId,
    label: c.categoryName,
    valueMinor: c.amountMinor,
    color: c.categoryColor,
    percentage: c.percentage,
  }));

  const trendPoints = (summary?.dailyTotals ?? []).map((d) => ({
    date: d.date,
    label: `${formatPeriodLabel(selectedPeriod, true).slice(0, 3)} ${d.day}`,
    valueMinor: d.expenseMinor,
  }));

  return (
    <Screen scroll contentContainerStyle={{ paddingTop: 8 }}>
      <HeaderBar
        title="Insights"
        right={
          <View style={styles.headerLinks}>
            <Pressable
              onPress={() => router.push('/analytics/annual')}
              style={[
                styles.pillBtn,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.borderSubtle,
                  borderRadius: radii.pill,
                },
              ]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="View yearly insights"
            >
              <Ionicons name="calendar-outline" size={14} color={colors.accent} />
              <Text
                style={[
                  typography.caption,
                  { color: colors.accent, marginLeft: 5, fontWeight: '600' },
                ]}
              >
                Yearly
              </Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/budgets')}
              style={[
                styles.pillBtn,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.borderSubtle,
                  borderRadius: radii.pill,
                },
              ]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Open budgets"
            >
              <Text style={[typography.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
                Budgets
              </Text>
            </Pressable>
          </View>
        }
      />

      <PeriodSelector
        period={selectedPeriod}
        onPrev={() => setSelectedPeriod(shiftPeriod(selectedPeriod, -1))}
        onNext={() => setSelectedPeriod(shiftPeriod(selectedPeriod, 1))}
      />

      {!hasCurrentActivity ? (
        <Card style={{ marginTop: 14 }}>
          <EmptyState
            icon="analytics-outline"
            title="No monthly spending yet"
            description="Charts and personal insights appear automatically once you record expenses or income for this month."
            actionTitle="Add transaction"
            onAction={() => router.push('/transaction/add')}
          />
        </Card>
      ) : (
        <>
          {/* Local Deterministic Personal Insights */}
          {insights.length > 0 ? (
            <AnimatedEntry offsetY={8}>
              <Card style={{ marginTop: 14 }}>
                <Text style={[typography.sectionTitle, { color: colors.textPrimary, marginBottom: 10 }]}>
                  Key observations
                </Text>
                <View style={{ gap: 10 }}>
                  {insights.map((ins) => {
                    const toneColor =
                      ins.tone === 'positive'
                        ? colors.income
                        : ins.tone === 'warning'
                          ? colors.warning
                          : colors.accent;
                    const toneBg =
                      ins.tone === 'positive'
                        ? colors.incomeBg
                        : ins.tone === 'warning'
                          ? colors.warningBg
                          : colors.accentMuted;
                    return (
                      <View
                        key={ins.id}
                        style={[
                          styles.insightRow,
                          { backgroundColor: colors.surfaceElevated, borderRadius: radii.md },
                        ]}
                      >
                        <View style={[styles.insightIcon, { backgroundColor: toneBg }]}>
                          <Ionicons name={ins.icon} size={17} color={toneColor} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[typography.bodySmall, { color: colors.textPrimary, fontWeight: '600' }]}>
                            {ins.title}
                          </Text>
                          <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 2, lineHeight: 16 }]}>
                            {ins.detail}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </Card>
            </AnimatedEntry>
          ) : null}

          {/* Income vs Expense Comparison */}
          <AnimatedEntry delay={60} offsetY={10}>
            <Card style={{ marginTop: 14 }}>
              <Text style={[typography.sectionTitle, { color: colors.textPrimary }]}>
                Income vs expense
              </Text>
              {hasPrevData ? (
                <View style={{ marginTop: 10 }}>
                  <MonthlyComparisonBarChart
                    currency={currency}
                    height={145}
                    data={[
                      {
                        label: formatPeriodLabel(shiftPeriod(selectedPeriod, -1), true).slice(0, 3),
                        incomeMinor: prevSummary?.totalIncomeMinor ?? 0,
                        expenseMinor: prevSummary?.totalExpenseMinor ?? 0,
                      },
                      {
                        label: formatPeriodLabel(selectedPeriod, true).slice(0, 3),
                        incomeMinor: summary?.totalIncomeMinor ?? 0,
                        expenseMinor: summary?.totalExpenseMinor ?? 0,
                      },
                    ]}
                  />
                </View>
              ) : (
                <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 8, lineHeight: 18 }]}>
                  A previous-month comparison will become available once additional months have recorded transactions.
                </Text>
              )}

              <View style={styles.metricRow}>
                <View style={styles.metricBox}>
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>Avg daily spend</Text>
                  <Text style={[typography.amountSmall, { color: colors.textPrimary, marginTop: 2 }]}>
                    {formatMoney(summary?.averageDailyExpenseMinor ?? 0, { currency, compact: true, masked: privacyMaskAmounts })}
                  </Text>
                </View>
                <View style={styles.metricBox}>
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>vs last month</Text>
                  <Text
                    style={[
                      typography.amountSmall,
                      {
                        color:
                          expenseDelta === null
                            ? colors.textTertiary
                            : expenseDelta <= 0
                              ? colors.income
                              : colors.expense,
                        marginTop: 2,
                      },
                    ]}
                  >
                    {expenseDelta === null
                      ? '—'
                      : formatMoney(expenseDelta, { currency, showSign: true, compact: true, masked: privacyMaskAmounts })}
                  </Text>
                </View>
                <View style={styles.metricBox}>
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>Peak day</Text>
                  <Text style={[typography.amountSmall, { color: colors.textPrimary, marginTop: 2 }]}>
                    {summary?.highestSpendingDay
                      ? formatMoney(summary.highestSpendingDay.amountMinor, { currency, compact: true, masked: privacyMaskAmounts })
                      : '—'}
                  </Text>
                </View>
              </View>
            </Card>
          </AnimatedEntry>

          {/* Daily Trend */}
          {(summary?.totalExpenseMinor ?? 0) > 0 ? (
            <AnimatedEntry delay={100} offsetY={10}>
              <Card style={{ marginTop: 14 }}>
                <Text style={[typography.sectionTitle, { color: colors.textPrimary }]}>
                  Daily spending trend
                </Text>
                <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
                  Tap any point along the chart to inspect that day’s spending
                </Text>
                <View style={{ marginTop: 10 }}>
                  <SpendingTrendChart points={trendPoints} currency={currency} height={150} />
                </View>
              </Card>
            </AnimatedEntry>
          ) : null}

          {/* Category Donut */}
          <AnimatedEntry delay={130} offsetY={10}>
            <Card style={{ marginTop: 14 }}>
              <Text style={[typography.sectionTitle, { color: colors.textPrimary }]}>
                Spending by category
              </Text>
              {donutSlices.length === 0 ? (
                <EmptyState
                  icon="pie-chart-outline"
                  title="No expenses recorded"
                  description="Record expenses this month to see your interactive category breakdown."
                />
              ) : (
                <>
                  <CategoryDonutChart
                    slices={donutSlices}
                    totalMinor={summary?.totalExpenseMinor ?? 0}
                    currency={currency}
                    selectedId={selectedCatId}
                    onSelect={setSelectedCatId}
                  />
                  <View style={{ marginTop: 12, gap: 6 }}>
                    {summary?.categoryTotals.map((cat) => {
                      const active = selectedCatId === cat.categoryId;
                      return (
                        <Pressable
                          key={cat.categoryId}
                          onPress={() => router.push(`/analytics/category/${cat.categoryId}`)}
                          style={[
                            styles.legendRow,
                            {
                              backgroundColor: active ? colors.surfaceElevated : 'transparent',
                              borderRadius: radii.sm,
                            },
                          ]}
                        >
                          <CategoryIcon icon={cat.categoryIcon} color={cat.categoryColor} size={34} />
                          <View style={{ flex: 1, marginLeft: 10 }}>
                            <Text style={[typography.bodySmall, { color: colors.textPrimary, fontWeight: '600' }]}>
                              {cat.categoryName}
                            </Text>
                            <Text style={[typography.caption, { color: colors.textSecondary }]}>
                              {Math.round(cat.percentage)}% · {cat.transactionCount} tx
                            </Text>
                          </View>
                          <Text style={[typography.amountSmall, { color: colors.textPrimary }]}>
                            {formatMoney(cat.amountMinor, { currency, masked: privacyMaskAmounts })}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              )}
            </Card>
          </AnimatedEntry>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerLinks: {
    flexDirection: 'row',
    gap: 8,
  },
  pillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    minHeight: 44,
    borderWidth: 1,
  },
  insightRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 12,
    gap: 10,
  },
  insightIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  metricRow: {
    flexDirection: 'row',
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(148,163,184,0.2)',
    gap: 8,
  },
  metricBox: {
    flex: 1,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 6,
  },
});
