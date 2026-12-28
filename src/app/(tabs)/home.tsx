import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import {
  AnimatedEntry,
  AnimatedIconSwap,
  AnimatedMoneyText,
  Card,
  CategoryIcon,
  EmptyState,
  PeriodSelector,
  ProgressBar,
  Screen,
  SkeletonBox,
  SpendingTrendChart,
  TransactionRow,
} from '@/components';
import { useAppStore } from '@/store/appStore';
import {
  getJourneySnapshot,
  getMonthlySummary,
  listAccounts,
  listBudgetsWithProgress,
  queryTransactions,
} from '@/database/repositories';
import { computeCombinedBalance } from '@/domain/accounting/engine';
import { getGreeting, shiftPeriod } from '@/utils/dates';
import { formatMoney } from '@/utils/money';
import type {
  AccountWithBalance,
  BudgetProgress,
  EnrichedTransaction,
  JourneySnapshot,
  MonthlySummary,
} from '@/types/models';

export default function HomeDashboardScreen() {
  const { colors, typography, radii } = useTheme();
  const user = useAppStore((s) => s.user);
  const selectedPeriod = useAppStore((s) => s.selectedPeriod);
  const setSelectedPeriod = useAppStore((s) => s.setSelectedPeriod);
  const dataVersion = useAppStore((s) => s.dataVersion);
  const privacyMaskAmounts = useAppStore((s) => s.privacyMaskAmounts);
  const togglePrivacyMask = useAppStore((s) => s.togglePrivacyMask);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [summary, setSummary] = useState<MonthlySummary | null>(null);
  const [accounts, setAccounts] = useState<AccountWithBalance[]>([]);
  const [recentTx, setRecentTx] = useState<EnrichedTransaction[]>([]);
  const [overallBudget, setOverallBudget] = useState<BudgetProgress | null>(null);
  const [journey, setJourney] = useState<JourneySnapshot | null>(null);

  const currency = user?.currency ?? 'INR';

  const fetchAll = useCallback(async () => {
    if (!user) return null;
    const [sum, accts, txs, budgets, jrn] = await Promise.all([
      getMonthlySummary(user.id, selectedPeriod),
      listAccounts(user.id),
      queryTransactions(user.id, { period: selectedPeriod, limit: 6 }),
      listBudgetsWithProgress(user.id, selectedPeriod),
      getJourneySnapshot(user.id, user.timezone),
    ]);
    return {
      sum,
      accts,
      recent: txs.filter((t) => t.type !== 'opening_balance').slice(0, 5),
      budget: budgets.find((b) => b.categoryId === null) ?? null,
      jrn,
    };
  }, [user, selectedPeriod]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((res) => {
        if (!active || !res) return;
        setSummary(res.sum);
        setAccounts(res.accts);
        setRecentTx(res.recent);
        setOverallBudget(res.budget);
        setJourney(res.jrn);
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      });
    return () => {
      active = false;
    };
  }, [fetchAll, dataVersion]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchAll()
      .then((res) => {
        if (!res) return;
        setSummary(res.sum);
        setAccounts(res.accts);
        setRecentTx(res.recent);
        setOverallBudget(res.budget);
        setJourney(res.jrn);
      })
      .finally(() => setRefreshing(false));
  };

  const combined = computeCombinedBalance(accounts);
  const dailyMission = journey?.dailyMissions[0] ?? null;
  const spentMinor = summary?.totalExpenseMinor ?? 0;
  const incomeMinor = summary?.totalIncomeMinor ?? 0;
  const netFlowMinor = summary?.netCashFlowMinor ?? 0;
  const hasAnyExpense = spentMinor > 0;

  const trendPoints = (summary?.dailyTotals ?? []).map((d) => ({
    date: d.date,
    label: `Day ${d.day}`,
    valueMinor: d.expenseMinor,
  }));

  return (
    <Screen
      scroll
      contentContainerStyle={{ paddingTop: 10, paddingBottom: 112 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={handleRefresh}
          tintColor={colors.accent}
        />
      }
    >
      {/* Top Bar */}
      <View style={styles.topRow}>
        <View style={{ flex: 1, marginRight: 8 }}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {getGreeting()}
          </Text>
          <Text
            style={[typography.screenTitle, { color: colors.textPrimary, fontSize: 22 }]}
            numberOfLines={1}
          >
            {user?.displayName ?? 'Ledgerly'}
          </Text>
        </View>

        <View style={styles.topActions}>
          <Pressable
            onPress={togglePrivacyMask}
            style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}
            accessibilityRole="button"
            accessibilityLabel={privacyMaskAmounts ? 'Show amounts' : 'Hide amounts'}
          >
            <AnimatedIconSwap
              active={privacyMaskAmounts}
              from="eye-outline"
              to="eye-off-outline"
              size={18}
              color={colors.textSecondary}
            />
          </Pressable>

          <Pressable
            onPress={() => router.push('/settings')}
            style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}
            accessibilityRole="button"
            accessibilityLabel="Settings and profile"
          >
            <Ionicons name="person-outline" size={18} color={colors.textPrimary} />
          </Pressable>
        </View>
      </View>

      {/* Month selector */}
      <PeriodSelector
        period={selectedPeriod}
        onPrev={() => setSelectedPeriod(shiftPeriod(selectedPeriod, -1))}
        onNext={() => setSelectedPeriod(shiftPeriod(selectedPeriod, 1))}
      />

      {loading ? (
        <View style={{ gap: 14, marginTop: 14 }}>
          <SkeletonBox height={164} borderRadius={20} />
          <SkeletonBox height={68} borderRadius={16} />
          <SkeletonBox height={180} borderRadius={20} />
        </View>
      ) : (
        <>
          {/* Q1 & Q2: Spent this month + Recorded balance + Income / Net */}
          <AnimatedEntry offsetY={8}>
            <Card style={{ marginTop: 14 }}>
              <View style={styles.heroHeader}>
                <Text style={[typography.overline, { color: colors.textTertiary }]}>
                  Spent this month
                </Text>
                <Pressable
                  onPress={() => router.push('/accounts')}
                  style={[styles.balanceBadge, { backgroundColor: colors.surfaceElevated, borderRadius: radii.pill }]}
                  accessibilityRole="button"
                  accessibilityLabel="View account balances"
                >
                  <Ionicons name="wallet-outline" size={12} color={colors.accent} />
                  <Text style={[typography.caption, { color: colors.textPrimary, marginLeft: 5, fontWeight: '600' }]}>
                    {formatMoney(combined.netWorthMinor, { currency, compact: true, masked: privacyMaskAmounts })}
                  </Text>
                </Pressable>
              </View>

              <AnimatedMoneyText
                value={spentMinor}
                text={formatMoney(spentMinor, { currency, masked: privacyMaskAmounts })}
                style={[typography.amountHero, { color: colors.textPrimary, marginTop: 6 }]}
              />

              <View style={styles.statRow}>
                <View style={styles.statItem}>
                  <View style={[styles.dot, { backgroundColor: colors.income }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={[typography.caption, { color: colors.textSecondary }]}>Income</Text>
                    <AnimatedMoneyText
                      value={incomeMinor}
                      text={formatMoney(incomeMinor, { currency, compact: true, masked: privacyMaskAmounts })}
                      style={[typography.amountSmall, { color: colors.income }]}
                    />
                  </View>
                </View>

                <View style={[styles.statDivider, { backgroundColor: colors.borderSubtle }]} />

                <View style={styles.statItem}>
                  <View style={[styles.dot, { backgroundColor: colors.accent }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={[typography.caption, { color: colors.textSecondary }]}>Net flow</Text>
                    <AnimatedMoneyText
                      value={netFlowMinor}
                      text={formatMoney(netFlowMinor, {
                        currency,
                        showSign: true,
                        compact: true,
                        masked: privacyMaskAmounts,
                      })}
                      style={[
                        typography.amountSmall,
                        { color: netFlowMinor >= 0 ? colors.income : colors.expense },
                      ]}
                    />
                  </View>
                </View>
              </View>

              {overallBudget ? (
                <Pressable
                  onPress={() => router.push('/budgets')}
                  style={styles.inlineBudget}
                >
                  <View style={styles.budgetMeta}>
                    <Text style={[typography.caption, { color: colors.textSecondary }]}>
                      Budget · {formatMoney(overallBudget.spentMinor, { currency, compact: true, masked: privacyMaskAmounts })} of {formatMoney(overallBudget.amountMinor, { currency, compact: true, masked: privacyMaskAmounts })}
                    </Text>
                    <Text
                      style={[
                        typography.caption,
                        {
                          color: overallBudget.isOverBudget
                            ? colors.error
                            : overallBudget.isNearLimit
                              ? colors.warning
                              : colors.income,
                          fontWeight: '600',
                        },
                      ]}
                    >
                      {overallBudget.remainingMinor >= 0
                        ? `${formatMoney(overallBudget.remainingMinor, { currency, compact: true, masked: privacyMaskAmounts })} left`
                        : `${formatMoney(Math.abs(overallBudget.remainingMinor), { currency, compact: true, masked: privacyMaskAmounts })} over`}
                    </Text>
                  </View>
                  <ProgressBar
                    progress={overallBudget.utilizationRatio}
                    color={
                      overallBudget.isOverBudget
                        ? colors.error
                        : overallBudget.isNearLimit
                          ? colors.warning
                          : colors.accent
                    }
                    height={6}
                    style={{ marginTop: 6 }}
                  />
                </Pressable>
              ) : null}
            </Card>
          </AnimatedEntry>

          {/* Q4: Quick actions + compact daily check-in */}
          <AnimatedEntry delay={50} offsetY={10}>
            <View style={styles.quickRow}>
              <QuickTile
                icon="add-circle-outline"
                label="Add"
                color={colors.accent}
                onPress={() => router.push('/transaction/add')}
              />
              <QuickTile
                icon="wallet-outline"
                label="Accounts"
                color={colors.transfer}
                onPress={() => router.push('/accounts')}
              />
              <QuickTile
                icon="flag-outline"
                label="Budgets"
                color={colors.warning}
                onPress={() => router.push(overallBudget ? '/budgets' : '/budgets/edit')}
              />
              <QuickTile
                icon="flame-outline"
                label={`${journey?.currentStreak ?? 0}d streak`}
                color={colors.streak}
                onPress={() => router.push('/(tabs)/journey')}
              />
            </View>
          </AnimatedEntry>

          {/* Compact Daily Check-in */}
          {dailyMission && !journey?.todayCheckinDone ? (
            <AnimatedEntry delay={80} offsetY={10}>
              <Card
                padding={13}
                style={{ marginTop: 12 }}
                onPress={() => router.push('/(tabs)/journey')}
              >
                <View style={styles.checkinRow}>
                  <View style={[styles.checkinIcon, { backgroundColor: colors.streakBg }]}>
                    <Ionicons name="flame-outline" size={18} color={colors.streak} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[typography.cardTitle, { color: colors.textPrimary, fontSize: 14 }]}>
                      Daily check-in · +{dailyMission.xpReward} XP
                    </Text>
                    <Text style={[typography.caption, { color: colors.textSecondary }]}>
                      Review today’s entries or mark a no-spend day
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
                </View>
              </Card>
            </AnimatedEntry>
          ) : null}

          {/* Q3: Where has my money gone? (Trend + Top Categories) */}
          {hasAnyExpense ? (
            <AnimatedEntry delay={110} offsetY={10}>
              <Card style={{ marginTop: 14 }}>
                <View style={styles.sectionHead}>
                  <Text style={[typography.sectionTitle, { color: colors.textPrimary }]}>
                    Spending trend
                  </Text>
                  <Pressable onPress={() => router.push('/(tabs)/insights')} hitSlop={8}>
                    <Text style={[typography.caption, { color: colors.accent, fontWeight: '600' }]}>
                      Insights
                    </Text>
                  </Pressable>
                </View>
                <View style={{ marginTop: 10 }}>
                  <SpendingTrendChart points={trendPoints} currency={currency} height={138} />
                </View>

                {summary && summary.categoryTotals.length > 0 ? (
                  <View style={styles.catSection}>
                    {summary.categoryTotals.slice(0, 3).map((cat) => (
                      <Pressable
                        key={cat.categoryId}
                        onPress={() => router.push(`/analytics/category/${cat.categoryId}`)}
                        style={styles.catRow}
                      >
                        <CategoryIcon icon={cat.categoryIcon} color={cat.categoryColor} size={34} />
                        <View style={{ flex: 1, marginLeft: 10 }}>
                          <View style={styles.budgetMeta}>
                            <Text style={[typography.bodySmall, { color: colors.textPrimary, fontWeight: '600' }]}>
                              {cat.categoryName}
                            </Text>
                            <Text style={[typography.amountSmall, { color: colors.textPrimary, fontSize: 13 }]}>
                              {formatMoney(cat.amountMinor, { currency, compact: true, masked: privacyMaskAmounts })}
                            </Text>
                          </View>
                          <ProgressBar
                            progress={cat.percentage / 100}
                            color={cat.categoryColor}
                            height={5}
                            style={{ marginTop: 5 }}
                          />
                        </View>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </Card>
            </AnimatedEntry>
          ) : null}

          {/* Recent Transactions */}
          <AnimatedEntry delay={130} offsetY={10}>
            <Card style={{ marginTop: 14 }}>
              <View style={styles.sectionHead}>
                <Text style={[typography.sectionTitle, { color: colors.textPrimary }]}>
                  Recent activity
                </Text>
                {recentTx.length > 0 ? (
                  <Pressable onPress={() => router.push('/(tabs)/ledger')} hitSlop={8}>
                    <Text style={[typography.caption, { color: colors.accent, fontWeight: '600' }]}>
                      See ledger
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              {recentTx.length === 0 ? (
                <EmptyState
                  icon="receipt-outline"
                  title="No transactions yet"
                  description="Your financial journal starts here. Add your first expense or income entry."
                  actionTitle="Add transaction"
                  onAction={() => router.push('/transaction/add')}
                />
              ) : (
                <View style={{ marginTop: 4 }}>
                  {recentTx.map((tx, idx) => (
                    <TransactionRow
                      key={tx.id}
                      item={tx}
                      hideBorder={idx === recentTx.length - 1}
                      masked={privacyMaskAmounts}
                      onPress={() => router.push(`/transaction/${tx.id}`)}
                    />
                  ))}
                </View>
              )}
            </Card>
          </AnimatedEntry>
        </>
      )}
    </Screen>
  );
}

function QuickTile({
  icon,
  label,
  color,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  color: string;
  onPress: () => void;
}) {
  const { colors, typography, radii } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.quickTile,
        {
          backgroundColor: colors.surface,
          borderColor: colors.borderSubtle,
          borderRadius: radii.md,
          opacity: pressed ? 0.78 : 1,
          transform: pressed ? [{ scale: 0.97 }] : [],
        },
      ]}
    >
      <Ionicons name={icon} size={20} color={color} />
      <Text
        style={[typography.caption, { color: colors.textPrimary, marginTop: 5 }]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  balanceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(148,163,184,0.2)',
  },
  statItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statDivider: {
    width: 1,
    height: 30,
    marginHorizontal: 12,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  inlineBudget: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(148,163,184,0.2)',
  },
  quickRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  quickTile: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 4,
    borderWidth: 1,
  },
  checkinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  checkinIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  budgetMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  catSection: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(148,163,184,0.2)',
    gap: 12,
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
