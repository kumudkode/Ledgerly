import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { Button, Card, ErrorState, HeaderBar, ProgressBar, Screen } from '@/components';
import { useAppStore } from '@/store/appStore';
import { getJourneySnapshot } from '@/database/repositories';
import type { MissionProgress } from '@/types/models';

export default function MissionDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, typography } = useTheme();
  const user = useAppStore((s) => s.user);
  const dataVersion = useAppStore((s) => s.dataVersion);

  const [mission, setMission] = useState<MissionProgress | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!user || !id) return;
    getJourneySnapshot(user.id, user.timezone)
      .then((snap) => {
        const all = [...snap.dailyMissions, ...snap.weeklyMissions];
        setMission(all.find((m) => m.id === id) ?? null);
      })
      .finally(() => setLoaded(true));
  }, [user, id, dataVersion]);

  if (loaded && !mission) {
    return (
      <Screen>
        <HeaderBar title="Mission" onBack={() => router.back()} />
        <ErrorState message="Mission not found." onRetry={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen scroll contentContainerStyle={{ paddingBottom: 40 }}>
      <HeaderBar title="Mission details" onBack={() => router.back()} />
      {mission ? (
        <>
          <Card>
            <View style={styles.top}>
              <View
                style={[
                  styles.iconBox,
                  { backgroundColor: mission.isCompleted ? colors.incomeBg : colors.accentMuted },
                ]}
              >
                <Ionicons
                  name={mission.isCompleted ? 'checkmark-circle' : 'compass-outline'}
                  size={28}
                  color={mission.isCompleted ? colors.income : colors.accent}
                />
              </View>
              <View style={{ marginLeft: 12, flex: 1 }}>
                <Text style={[typography.overline, { color: colors.textTertiary }]}>
                  {mission.missionType} mission · {mission.periodKey}
                </Text>
                <Text style={[typography.sectionTitle, { color: colors.textPrimary, marginTop: 2 }]}>
                  {mission.title}
                </Text>
              </View>
            </View>

            <View style={{ marginTop: 18 }}>
              <View style={styles.rowBetween}>
                <Text style={[typography.label, { color: colors.textSecondary }]}>Progress</Text>
                <Text style={[typography.label, { color: colors.accent }]}>
                  {mission.current} / {mission.target} · +{mission.xpReward} XP
                </Text>
              </View>
              <ProgressBar
                progress={mission.current / mission.target}
                color={mission.isCompleted ? colors.income : colors.accent}
                style={{ marginTop: 8 }}
              />
            </View>
          </Card>

          <Card style={{ marginTop: 14 }}>
            <Text style={[typography.cardTitle, { color: colors.textPrimary }]}>How to complete</Text>
            <Text style={[typography.bodySmall, { color: colors.textSecondary, marginTop: 6, lineHeight: 21 }]}>
              {mission.instructions}
            </Text>
          </Card>

          {!mission.isCompleted ? (
            <View style={{ marginTop: 22 }}>
              <Button
                title={mission.actionLabel}
                onPress={() => router.push(mission.actionRoute as never)}
              />
            </View>
          ) : (
            <Card style={{ marginTop: 14, borderColor: colors.income }}>
              <Text style={[typography.bodySmall, { color: colors.income, fontWeight: '600' }]}>
                Completed! XP has been credited to your Ledgerly Journey.
              </Text>
            </Card>
          )}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBox: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
