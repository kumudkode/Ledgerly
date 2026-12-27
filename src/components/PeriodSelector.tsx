import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { formatPeriodLabel } from '@/utils/dates';

interface PeriodSelectorProps {
  period: string; // YYYY-MM
  onPrev: () => void;
  onNext: () => void;
  disableNext?: boolean;
  compact?: boolean;
}

export function PeriodSelector({
  period,
  onPrev,
  onNext,
  disableNext = false,
  compact = false,
}: PeriodSelectorProps) {
  const { colors, radii, typography } = useTheme();

  return (
    <View
      style={[
        styles.wrap,
        {
          backgroundColor: colors.surface,
          borderColor: colors.borderSubtle,
          borderRadius: radii.pill,
          paddingHorizontal: compact ? 4 : 6,
          paddingVertical: compact ? 3 : 5,
        },
      ]}
    >
      <Pressable
        onPress={onPrev}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel="Previous month"
        style={({ pressed }) => [styles.arrowBtn, { opacity: pressed ? 0.6 : 1 }]}
      >
        <Ionicons name="chevron-back" size={18} color={colors.textSecondary} />
      </Pressable>

      <Text
        style={[
          compact ? typography.label : typography.cardTitle,
          { color: colors.textPrimary, minWidth: compact ? 92 : 124, textAlign: 'center' },
        ]}
      >
        {formatPeriodLabel(period, compact)}
      </Text>

      <Pressable
        onPress={onNext}
        disabled={disableNext}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel="Next month"
        style={({ pressed }) => [
          styles.arrowBtn,
          { opacity: disableNext ? 0.25 : pressed ? 0.6 : 1 },
        ]}
      >
        <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
  },
  arrowBtn: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
