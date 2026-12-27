import React, { useEffect, useState } from 'react';
import { Pressable, Share, StyleSheet, Switch, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { Button, Card, ProgressBar, Screen } from '@/components';
import { useAppStore } from '@/store/appStore';
import { useToastStore } from '@/store/toastStore';
import {
  getJourneySnapshot,
  getMonthlySummary,
  recordLedgerReviewAction,
} from '@/database/repositories';
import { formatPeriodLabel, shiftPeriod } from '@/utils/dates';
import { formatMoney } from '@/utils/money';
import type { JourneySnapshot, MonthlySummary } from '@/types/models';

export default function WrappedRecapScreen() {
  const { scope } = useLocalSearchParams<{ scope?: string }>();
  const { colors, typography, radii } = useTheme();
  const user = useAppStore((s) => s.user);
  const selectedPeriod = useAppStore((s) => s.selectedPeriod);
  const bumpDataVersion = useAppStore((s) => s.bumpDataVersion);
  const showToast = useToastStore((s) => s.show);

  const [step, setStep] = useState(0);
  const [hideAmountsOnShare, setHideAmountsOnShare] = useState(true);
  const [summary, setSummary] = useState<MonthlySummary | null>(null);
  const [prevSummary, setPrevSummary] = useState<MonthlySummary | null>(null);
  const [journey, setJourney] = useState<JourneySnapshot | null>(null);

  const currency = user?.currency ?? 'INR';
  const periodLabel = scope === 'weekly' ? 'Weekly Recap' : formatPeriodLabel(selectedPeriod);

  useEffect(() => {
    if (!user) return;
    const prev = shiftPeriod(selectedPeriod, -1);
    Promise.all([
      getMonthlySummary(user.id, selectedPeriod),
      getMonthlySummary(user.id, prev),
      getJourneySnapshot(user.id, user.timezone),
    ]).then(([cur, prv, jrn]) => {
      setSummary(cur);
      setPrevSummary(prv);
      setJourney(jrn);
    });

    recordLedgerReviewAction(
      user.id,
      scope === 'weekly' ? 'weekly_review' : 'monthly_review',
      user.timezone,
    ).then((xp) => {
      if (xp > 0) {
        bumpDataVersion();
        showToast(`${scope === 'weekly' ? 'Weekly' : 'Monthly'} review complete · +${xp} XP`, 'success');
      }
    });
  }, [user, selectedPeriod, scope, bumpDataVersion, showToast]);

  const topCat = summary?.categoryTotals[0] ?? null;
  const delta =
    summary && prevSummary ? summary.totalExpenseMinor - prevSummary.totalExpenseMinor : 0;

  const slides = [
    {
      kicker: periodLabel,
      title: 'Your spending snapshot',
      value: formatMoney(summary?.totalExpenseMinor ?? 0, {
        currency,
        masked: hideAmountsOnShare,
      }),
      detail: `${summary?.transactionCount ?? 0} confirmed entries recorded locally on your device.`,
      icon: 'wallet-outline' as const,
      color: colors.accent,
    },
    {
      kicker: 'Top Category',
      title: topCat ? topCat.categoryName : 'No spending yet',
      value: topCat ? `${Math.round(topCat.percentage)}%` : '0%',
      detail: topCat
        ? `${formatMoney(topCat.amountMinor, { currency, masked: hideAmountsOnShare })} across ${topCat.transactionCount} entries.`
        : 'Record expenses to uncover your spending rhythm.',
      icon: 'pie-chart-outline' as const,
      color: topCat?.categoryColor ?? colors.accent,
    },
    {
      kicker: 'Compared to Last Period',
      title: delta <= 0 ? 'Lighter spending' : 'Slightly higher spending',
      value: formatMoney(Math.abs(delta), { currency, compact: true, masked: hideAmountsOnShare }),
      detail:
        delta <= 0
          ? 'Your recorded spending is lower than or equal to the previous month.'
          : 'Higher spending than the previous month — review your categories anytime.',
      icon: delta <= 0 ? 'trending-down-outline' as const : 'trending-up-outline' as const,
      color: delta <= 0 ? colors.income : colors.expense,
    },
    {
      kicker: 'Consistency & Habits',
      title: `Level ${journey?.levelInfo.level ?? 1} · ${journey?.levelInfo.title ?? 'Money Rookie'}`,
      value: `${journey?.currentStreak ?? 0}-day streak`,
      detail: `${journey?.totalXp ?? 0} XP earned through calm daily awareness.`,
      icon: 'flame-outline' as const,
      color: colors.streak,
    },
  ];

  const active = slides[step]!;

  const handleShare = async () => {
    const shareText = hideAmountsOnShare
      ? `My ${periodLabel} on Ledgerly: ${summary?.transactionCount ?? 0} entries tracked, top category ${topCat?.categoryName ?? '—'}, ${journey?.currentStreak ?? 0}-day streak! (Amounts hidden for privacy)`
      : `My ${periodLabel} on Ledgerly: Spent ${formatMoney(summary?.totalExpenseMinor ?? 0, { currency })}, top category ${topCat?.categoryName ?? '—'}, ${journey?.currentStreak ?? 0}-day streak.`;
    await Share.share({ message: shareText }).catch(() => undefined);
  };

  return (
    <Screen contentContainerStyle={styles.container}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.closeBtn}>
          <Ionicons name="close" size={24} color={colors.textPrimary} />
        </Pressable>
        <View style={{ flex: 1, marginHorizontal: 14 }}>
          <ProgressBar progress={(step + 1) / slides.length} color={active.color} height={5} />
        </View>
        <Text style={[typography.caption, { color: colors.textSecondary }]}>
          {step + 1}/{slides.length}
        </Text>
      </View>

      <View style={styles.stage}>
        <Card elevated style={[styles.storyCard, { borderColor: `${active.color}55` }]}>
          <View style={[styles.storyIcon, { backgroundColor: `${active.color}22`, borderRadius: radii.lg }]}>
            <Ionicons name={active.icon} size={32} color={active.color} />
          </View>
          <Text style={[typography.overline, { color: active.color, marginTop: 22 }]}>
            {active.kicker}
          </Text>
          <Text style={[typography.sectionTitle, { color: colors.textPrimary, marginTop: 8, textAlign: 'center' }]}>
            {active.title}
          </Text>
          <Text style={[typography.amountHero, { color: colors.textPrimary, marginTop: 14, fontSize: 40 }]}>
            {active.value}
          </Text>
          <Text
            style={[
              typography.bodySmall,
              { color: colors.textSecondary, textAlign: 'center', marginTop: 14, maxWidth: 260, lineHeight: 20 },
            ]}
          >
            {active.detail}
          </Text>
        </Card>
      </View>

      <Card padding={12} style={{ marginBottom: 14 }}>
        <View style={styles.shareToggle}>
          <View style={{ flex: 1, marginRight: 10 }}>
            <Text style={[typography.label, { color: colors.textPrimary }]}>
              Hide private amounts
            </Text>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              Recommended when sharing your recap
            </Text>
          </View>
          <Switch
            value={hideAmountsOnShare}
            onValueChange={setHideAmountsOnShare}
            trackColor={{ false: colors.surfaceElevated, true: colors.accent }}
          />
        </View>
      </Card>

      <View style={styles.actions}>
        <Button
          title={step < slides.length - 1 ? 'Next' : 'Share recap'}
          onPress={() => {
            if (step < slides.length - 1) setStep((s) => s + 1);
            else handleShare();
          }}
        />
        {step > 0 ? (
          <Button title="Previous" variant="ghost" onPress={() => setStep((s) => s - 1)} />
        ) : (
          <Button title="Share now" variant="secondary" onPress={handleShare} />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingBottom: 24,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 16,
  },
  closeBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stage: {
    flex: 1,
    justifyContent: 'center',
  },
  storyCard: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 24,
  },
  storyIcon: {
    width: 68,
    height: 68,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareToggle: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actions: {
    gap: 8,
  },
});
