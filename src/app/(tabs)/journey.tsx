import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/theme';
import { Button, Card, HeaderBar, ProgressBar, Screen } from '@/components';
import { useAppStore } from '@/store/appStore';
import { useToastStore } from '@/store/toastStore';
import { getJourneySnapshot, recordDailyCheckin } from '@/database/repositories';
import { getLocalDateString } from '@/utils/dates';
import type { JourneySnapshot } from '@/types/models';

export default function JourneyScreen() {
  const { colors, typography, radii } = useTheme();
  const user = useAppStore((s) => s.user);
  const dataVersion = useAppStore((s) => s.dataVersion);
  const bumpDataVersion = useAppStore((s) => s.bumpDataVersion);
  const showToast = useToastStore((s) => s.show);

  const [snapshot, setSnapshot] = useState<JourneySnapshot | null>(null);
  const [checkingIn, setCheckingIn] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    const data = await getJourneySnapshot(user.id, user.timezone);
    setSnapshot(data);
  }, [user]);

  useEffect(() => {
    let active = true;
    if (!user) return;
    getJourneySnapshot(user.id, user.timezone).then((data) => {
      if (active) setSnapshot(data);
    });
    return () => {
      active = false;
    };
  }, [user, dataVersion]);

  const handleCheckin = async (mode: 'reviewed' | 'no_spend') => {
    if (!user || checkingIn) return;
    setCheckingIn(true);
    try {
      const res = await recordDailyCheckin(user.id, mode, user.timezone);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      if (res.alreadyDone) {
        showToast('Today’s check-in is already recorded!', 'info');
      } else {
        const msg = res.streakBonusEarned
          ? `Checked in + 5-day bonus! +${res.xpEarned} XP`
          : `Check-in complete · +${res.xpEarned} XP`;
        showToast(msg, 'success');
      }
      bumpDataVersion();
      await load();
    } finally {
      setCheckingIn(false);
    }
  };

  // Build 14-day rolling consistency calendar
  const todayStr = getLocalDateString(new Date(), user?.timezone);
  const completedSet = new Set(snapshot?.completedDates ?? []);
  const last14Days = Array.from({ length: 14 }, (_, i) => {
    const dt = new Date(`${todayStr}T12:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() - (13 - i));
    const dateKey = dt.toISOString().slice(0, 10);
    return {
      dateKey,
      dayNum: dt.getUTCDate(),
      done: completedSet.has(dateKey),
      isToday: dateKey === todayStr,
    };
  });

  const level = snapshot?.levelInfo;

  return (
    <Screen scroll contentContainerStyle={{ paddingTop: 8 }}>
      <HeaderBar
        title="Journey"
        right={
          <Pressable
            onPress={() => router.push('/journey/wrapped')}
            style={[
              styles.wrappedBtn,
              { backgroundColor: colors.accentMuted, borderRadius: radii.pill },
            ]}
            accessibilityRole="button"
            accessibilityLabel="View annual journey"
            hitSlop={8}
          >
            <Ionicons name="sparkles" size={14} color={colors.accent} />
            <Text
              style={[typography.caption, { color: colors.accent, marginLeft: 5, fontWeight: '700' }]}
            >
              Wrapped
            </Text>
          </Pressable>
        }
      />

      {/* Streak & Level Hero */}
      <Card>
        <View style={styles.heroTop}>
          <View style={styles.streakBox}>
            <View style={[styles.flameCircle, { backgroundColor: colors.streakBg }]}>
              <Ionicons name="flame" size={26} color={colors.streak} />
            </View>
            <View style={{ marginLeft: 12 }}>
              <Text style={[typography.amountLarge, { color: colors.textPrimary }]}>
                {snapshot?.currentStreak ?? 0} days
              </Text>
              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                Current streak · Best {snapshot?.longestStreak ?? 0}
              </Text>
            </View>
          </View>
        </View>

        <View style={{ marginTop: 18 }}>
          <View style={styles.levelMeta}>
            <Text style={[typography.cardTitle, { color: colors.accent }]}>
              Level {level?.level ?? 1} · {level?.title ?? 'Money Rookie'}
            </Text>
            <Text style={[typography.label, { color: colors.textSecondary }]}>
              {level?.currentXp ?? 0} XP
              {level?.nextLevelXp ? ` / ${level.nextLevelXp}` : ' · Max'}
            </Text>
          </View>
          <ProgressBar progress={level?.progressToNext ?? 0} style={{ marginTop: 8 }} />
        </View>
      </Card>

      {/* Daily Check-in */}
      <Card style={{ marginTop: 14, borderColor: snapshot?.todayCheckinDone ? colors.income : colors.borderSubtle }}>
        <Text style={[typography.sectionTitle, { color: colors.textPrimary }]}>
          {snapshot?.todayCheckinDone ? 'Checked in today' : 'Daily check-in'}
        </Text>
        <Text style={[typography.bodySmall, { color: colors.textSecondary, marginTop: 4 }]}>
          {snapshot?.todayCheckinDone
            ? 'Your streak is protected for today. Come back tomorrow to keep building consistency.'
            : 'Healthy tracking never requires spending. Confirm today’s records or mark a no-spend day.'}
        </Text>
        {!snapshot?.todayCheckinDone ? (
          <View style={styles.checkinBtns}>
            <View style={{ flex: 1 }}>
              <Button
                title="Records reviewed"
                size="sm"
                loading={checkingIn}
                onPress={() => handleCheckin('reviewed')}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                title="No-spend day"
                variant="secondary"
                size="sm"
                loading={checkingIn}
                onPress={() => handleCheckin('no_spend')}
              />
            </View>
          </View>
        ) : null}
      </Card>

      {/* 14-day Consistency Calendar */}
      <Card style={{ marginTop: 14 }}>
        <Text style={[typography.sectionTitle, { color: colors.textPrimary, marginBottom: 12 }]}>
          Last 14 days
        </Text>
        <View style={styles.calendarGrid}>
          {last14Days.map((day) => (
            <View
              key={day.dateKey}
              style={[
                styles.calDot,
                {
                  backgroundColor: day.done ? colors.streak : colors.surfaceElevated,
                  borderColor: day.isToday ? colors.accent : 'transparent',
                  borderWidth: day.isToday ? 2 : 0,
                  borderRadius: radii.sm,
                },
              ]}
            >
              <Text
                style={[
                  typography.caption,
                  {
                    color: day.done ? '#0D1525' : colors.textSecondary,
                    fontWeight: day.done || day.isToday ? '700' : '500',
                  },
                ]}
              >
                {day.dayNum}
              </Text>
            </View>
          ))}
        </View>
      </Card>

      {/* Daily Missions */}
      <Text style={[typography.sectionTitle, { color: colors.textPrimary, marginTop: 18, marginBottom: 10 }]}>
        Daily missions
      </Text>
      <View style={{ gap: 10 }}>
        {(snapshot?.dailyMissions ?? []).map((m) => (
          <Card
            key={m.id}
            padding={14}
            onPress={() => router.push(`/journey/mission/${m.id}`)}
          >
            <View style={styles.missionRow}>
              <Ionicons
                name={m.isCompleted ? 'checkmark-circle' : 'ellipse-outline'}
                size={22}
                color={m.isCompleted ? colors.income : colors.textTertiary}
              />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={[typography.cardTitle, { color: colors.textPrimary }]}>{m.title}</Text>
                <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
                  {m.description}
                </Text>
              </View>
              <Text style={[typography.label, { color: m.isCompleted ? colors.income : colors.accent }]}>
                +{m.xpReward} XP
              </Text>
            </View>
          </Card>
        ))}
      </View>

      {/* Weekly Missions */}
      <Text style={[typography.sectionTitle, { color: colors.textPrimary, marginTop: 18, marginBottom: 10 }]}>
        Weekly missions
      </Text>
      <View style={{ gap: 10 }}>
        {(snapshot?.weeklyMissions ?? []).map((m) => (
          <Card
            key={m.id}
            padding={14}
            onPress={() => router.push(`/journey/mission/${m.id}`)}
          >
            <View style={styles.missionRow}>
              <Ionicons
                name={m.isCompleted ? 'checkmark-circle' : 'trophy-outline'}
                size={20}
                color={m.isCompleted ? colors.income : colors.warning}
              />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={[typography.cardTitle, { color: colors.textPrimary }]}>{m.title}</Text>
                <ProgressBar progress={m.current / m.target} height={5} style={{ marginTop: 6 }} />
              </View>
              <Text style={[typography.label, { color: colors.warning, marginLeft: 10 }]}>
                +{m.xpReward} XP
              </Text>
            </View>
          </Card>
        ))}
      </View>

      {/* Achievements shortcut */}
      <Card style={{ marginTop: 18 }} onPress={() => router.push('/journey/achievements')}>
        <View style={styles.achHead}>
          <Text style={[typography.sectionTitle, { color: colors.textPrimary }]}>
            Achievements
          </Text>
          <Text style={[typography.caption, { color: colors.accent }]}>View gallery</Text>
        </View>
        <View style={styles.achPreviewRow}>
          {(snapshot?.achievements ?? []).slice(0, 4).map((a) => (
            <View
              key={a.id}
              style={[
                styles.achBadge,
                {
                  backgroundColor: a.unlocked ? `${a.color}24` : colors.surfaceElevated,
                  borderColor: a.unlocked ? a.color : colors.borderSubtle,
                },
              ]}
            >
              <Ionicons
                name={a.icon as keyof typeof Ionicons.glyphMap}
                size={20}
                color={a.unlocked ? a.color : colors.textTertiary}
              />
            </View>
          ))}
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrappedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    minHeight: 44,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  streakBox: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  flameCircle: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  checkinBtns: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  calDot: {
    width: '12%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  missionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  achHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  achPreviewRow: {
    flexDirection: 'row',
    gap: 10,
  },
  achBadge: {
    flex: 1,
    aspectRatio: 1.15,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
