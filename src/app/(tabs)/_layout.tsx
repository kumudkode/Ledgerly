import React from 'react';
import { Platform } from 'react-native';
import { useSegments } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/theme';

type TabName = 'home' | 'ledger' | 'insights' | 'journey';

export default function TabsLayout() {
  const { colors } = useTheme();
  const segments = useSegments();
  const activeTab = segments[segments.length - 1];

  const tabPressListener = (name: TabName) => ({
    tabPress: () => {
      if (activeTab !== name) {
        Haptics.selectionAsync().catch(() => undefined);
      }
    },
  });

  return (
    <NativeTabs
      tintColor={colors.accent}
      iconColor={{ default: colors.textSecondary, selected: colors.accent }}
      backgroundColor={Platform.OS === 'android' ? colors.surface : undefined}
      indicatorColor={colors.accentMuted}
      blurEffect="systemMaterial"
      labelVisibilityMode="labeled"
    >
      <NativeTabs.Trigger
        name="home"
        listeners={tabPressListener('home')}
      >
        <NativeTabs.Trigger.Icon
          sf={{ default: 'house', selected: 'house.fill' }}
          md={{ default: 'home', selected: 'home_filled' }}
        />
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger
        name="ledger"
        listeners={tabPressListener('ledger')}
      >
        <NativeTabs.Trigger.Icon
          sf={{ default: 'list.bullet.rectangle', selected: 'list.bullet.rectangle.fill' }}
          md={{ default: 'receipt_long', selected: 'receipt_long' }}
        />
        <NativeTabs.Trigger.Label>Ledger</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger
        name="insights"
        listeners={tabPressListener('insights')}
      >
        <NativeTabs.Trigger.Icon
          sf={{ default: 'chart.pie', selected: 'chart.pie.fill' }}
          md={{ default: 'pie_chart', selected: 'pie_chart' }}
        />
        <NativeTabs.Trigger.Label>Insights</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger
        name="journey"
        listeners={tabPressListener('journey')}
      >
        <NativeTabs.Trigger.Icon
          sf={{ default: 'flame', selected: 'flame.fill' }}
          md={{ default: 'local_fire_department', selected: 'local_fire_department' }}
        />
        <NativeTabs.Trigger.Label>Journey</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
