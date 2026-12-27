import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';
import { useAppStore } from '@/store/appStore';
import { useToastStore } from '@/store/toastStore';
import { closeActiveDatabase } from '@/database/client';
import { resetDemoModeData } from '@/services/demo/demoMode';

export function DemoBanner() {
  const { colors, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const isDemoMode = useAppStore((s) => s.isDemoMode);
  const user = useAppStore((s) => s.user);
  const bumpDataVersion = useAppStore((s) => s.bumpDataVersion);
  const resetSession = useAppStore((s) => s.resetSession);
  const showToast = useToastStore((s) => s.show);
  const [resetting, setResetting] = useState(false);

  if (!isDemoMode || !user) return null;

  const handleReset = () => {
    Alert.alert(
      'Reset demo data?',
      'Sample accounts, transactions, and budgets will be restored to their starting state. Your real data is never affected.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          onPress: async () => {
            setResetting(true);
            try {
              await resetDemoModeData(user);
              bumpDataVersion();
              showToast('Demo data reset', 'info');
            } finally {
              setResetting(false);
            }
          },
        },
      ],
    );
  };

  const handleExit = async () => {
    await closeActiveDatabase();
    resetSession();
    router.replace('/(auth)/welcome');
  };

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.warningBg,
          borderBottomColor: colors.warning,
          paddingTop: Math.max(insets.top, 6),
        },
      ]}
    >
      <View style={styles.left}>
        <Ionicons name="flask-outline" size={14} color={colors.warning} />
        <Text style={[typography.caption, { color: colors.warning, marginLeft: 6, fontWeight: '700' }]}>
          DEMO MODE · Sample data only
        </Text>
      </View>
      <View style={styles.actions}>
        <Pressable onPress={handleReset} disabled={resetting} hitSlop={8}>
          <Text style={[typography.caption, { color: colors.textPrimary, fontWeight: '600' }]}>
            {resetting ? '...' : 'Reset'}
          </Text>
        </Pressable>
        <Text style={[typography.caption, { color: colors.textTertiary }]}>·</Text>
        <Pressable onPress={handleExit} hitSlop={8}>
          <Text style={[typography.caption, { color: colors.warning, fontWeight: '700' }]}>
            Exit
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginLeft: 8,
  },
});
