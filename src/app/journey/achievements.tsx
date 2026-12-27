import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { Card, HeaderBar, ProgressBar, Screen } from '@/components';
import { useAppStore } from '@/store/appStore';
import { getJourneySnapshot } from '@/database/repositories';
import type { AchievementStatus } from '@/types/models';

export default function AchievementsScreen() {
  const { colors, typography } = useTheme();
  const user = useAppStore((s) => s.user);
  const dataVersion = useAppStore((s) => s.dataVersion);

  const [achievements, setAchievements] = useState<AchievementStatus[]>([]);

  useEffect(() => {
    if (!user) return;
    getJourneySnapshot(user.id, user.timezone).then((s) => setAchievements(s.achievements));
  }, [user, dataVersion]);

  const unlockedCount = achievements.filter((a) => a.unlocked).length;

  return (
    <Screen scroll contentContainerStyle={{ paddingBottom: 40 }}>
      <HeaderBar
        title="Achievements"
        subtitle={`${unlockedCount} of ${achievements.length} unlocked`}
        onBack={() => router.back()}
      />

      <View style={{ gap: 12 }}>
        {achievements.map((a) => (
          <Card
            key={a.id}
            style={{ borderColor: a.unlocked ? a.color : colors.borderSubtle, opacity: a.unlocked ? 1 : 0.78 }}
          >
            <View style={styles.row}>
              <View
                style={[
                  styles.badge,
                  { backgroundColor: a.unlocked ? `${a.color}28` : colors.surfaceElevated },
                ]}
              >
                <Ionicons
                  name={a.icon as keyof typeof Ionicons.glyphMap}
                  size={24}
                  color={a.unlocked ? a.color : colors.textTertiary}
                />
              </View>
              <View style={{ flex: 1, marginLeft: 14 }}>
                <View style={styles.titleRow}>
                  <Text style={[typography.cardTitle, { color: colors.textPrimary }]}>{a.title}</Text>
                  {a.unlocked ? (
                    <Text style={[typography.caption, { color: a.color, fontWeight: '700' }]}>
                      Unlocked
                    </Text>
                  ) : (
                    <Text style={[typography.caption, { color: colors.textTertiary }]}>
                      {a.progress} / {a.target}
                    </Text>
                  )}
                </View>
                <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 3 }]}>
                  {a.description}
                </Text>
                <ProgressBar
                  progress={a.progress / a.target}
                  color={a.unlocked ? a.color : colors.textTertiary}
                  height={5}
                  style={{ marginTop: 8 }}
                />
              </View>
            </View>
          </Card>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  badge: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
