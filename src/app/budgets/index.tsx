import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import {
  Card,
  CategoryIcon,
  EmptyState,
  HeaderBar,
  PeriodSelector,
  ProgressBar,
  Screen,
} from '@/components';
import { useAppStore } from '@/store/appStore';
import { listBudgetsWithProgress } from '@/database/repositories';
import { shiftPeriod } from '@/utils/dates';
import { formatMoney } from '@/utils/money';
import type { BudgetProgress } from '@/types/models';

export default function BudgetsOverviewScreen() {
  const { colors, typography, radii } = useTheme();
  const user = useAppStore((s) => s.user);
  const selectedPeriod = useAppStore((s) => s.selectedPeriod);
  const setSelectedPeriod = useAppStore((s) => s.setSelectedPeriod);
  const dataVersion = useAppStore((s) => s.dataVersion);
  const privacyMaskAmounts = useAppStore((s) => s.privacyMaskAmounts);

  const [budgets, setBudgets] = useState<BudgetProgress[]>([]);
  const currency = user?.currency ?? 'INR';

  useEffect(() => {
    let active = true;
    if (!user) return;
    listBudgetsWithProgress(user.id, selectedPeriod).then((rows) => {
      if (active) setBudgets(rows);
    });
    return () => {
      active = false;
    };
  }, [user, selectedPeriod, dataVersion]);

  return (
    <Screen scroll contentContainerStyle={{ paddingBottom: 40 }}>
      <HeaderBar
        title="Budgets"
        subtitle="Plan gently without guilt"
        onBack={() => router.back()}
        right={
          <Pressable
            onPress={() => router.push('/budgets/edit')}
            style={[styles.addBtn, { backgroundColor: colors.accentMuted, borderRadius: radii.md }]}
            accessibilityLabel="Add budget"
          >
            <Ionicons name="add" size={22} color={colors.accent} />
          </Pressable>
        }
      />

      <PeriodSelector
        period={selectedPeriod}
        onPrev={() => setSelectedPeriod(shiftPeriod(selectedPeriod, -1))}
        onNext={() => setSelectedPeriod(shiftPeriod(selectedPeriod, 1))}
      />

      {budgets.length === 0 ? (
        <View style={{ marginTop: 20 }}>
          <EmptyState
            icon="flag-outline"
            title="No budgets configured"
            description="Set an overall monthly plan or individual category guardrails to see live progress."
            actionTitle="Create budget"
            onAction={() => router.push('/budgets/edit')}
          />
        </View>
      ) : (
        <View style={{ marginTop: 14, gap: 12 }}>
          {budgets.map((b) => {
            const barColor = b.isOverBudget
              ? colors.error
              : b.isNearLimit
                ? colors.warning
                : b.categoryColor;
            const statusText = b.isOverBudget
              ? `${formatMoney(Math.abs(b.remainingMinor), { currency, compact: true, masked: privacyMaskAmounts })} above target`
              : b.isNearLimit
                ? `Approaching limit · ${formatMoney(b.remainingMinor, { currency, compact: true, masked: privacyMaskAmounts })} left`
                : `${formatMoney(b.remainingMinor, { currency, compact: true, masked: privacyMaskAmounts })} remaining`;

            return (
              <Card
                key={b.id}
                onPress={() =>
                  router.push(
                    `/budgets/edit?id=${b.id}&categoryId=${b.categoryId ?? ''}&amount=${b.amountMinor}&threshold=${b.alertThreshold}&recurring=${b.isRecurring ? '1' : '0'}`,
                  )
                }
              >
                <View style={styles.row}>
                  <CategoryIcon icon={b.categoryIcon} color={barColor} size={40} />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={[typography.cardTitle, { color: colors.textPrimary }]}>
                      {b.categoryName}
                    </Text>
                    <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
                      {formatMoney(b.spentMinor, { currency, compact: true, masked: privacyMaskAmounts })} of{' '}
                      {formatMoney(b.amountMinor, { currency, compact: true, masked: privacyMaskAmounts })}
                      {b.isRecurring ? ' · Monthly' : ''}
                    </Text>
                  </View>
                  <Text style={[typography.amountSmall, { color: barColor }]}>
                    {Math.round(b.utilizationRatio * 100)}%
                  </Text>
                </View>

                <ProgressBar progress={b.utilizationRatio} color={barColor} style={{ marginTop: 12 }} />
                <Text style={[typography.caption, { color: b.isOverBudget ? colors.error : b.isNearLimit ? colors.warning : colors.textSecondary, marginTop: 6 }]}>
                  {statusText}
                </Text>
              </Card>
            );
          })}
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
