import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { Button } from './Button';

type IoniconName = keyof typeof Ionicons.glyphMap;

interface EmptyStateProps {
  icon?: IoniconName;
  title: string;
  description: string;
  actionTitle?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon = 'sparkles-outline',
  title,
  description,
  actionTitle,
  onAction,
}: EmptyStateProps) {
  const { colors, typography, radii } = useTheme();

  return (
    <View style={styles.emptyWrap}>
      <View
        style={[
          styles.iconCircle,
          { backgroundColor: colors.accentMuted, borderRadius: radii.lg },
        ]}
      >
        <Ionicons name={icon} size={28} color={colors.accent} />
      </View>
      <Text style={[typography.sectionTitle, { color: colors.textPrimary, textAlign: 'center' }]}>
        {title}
      </Text>
      <Text
        style={[
          typography.bodySmall,
          { color: colors.textSecondary, textAlign: 'center', maxWidth: 280, marginTop: 6 },
        ]}
      >
        {description}
      </Text>
      {actionTitle && onAction ? (
        <View style={{ marginTop: 18 }}>
          <Button title={actionTitle} onPress={onAction} fullWidth={false} size="sm" />
        </View>
      ) : null}
    </View>
  );
}

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
}: ErrorStateProps) {
  const { colors, typography, radii } = useTheme();
  return (
    <View style={styles.emptyWrap}>
      <View
        style={[
          styles.iconCircle,
          { backgroundColor: colors.errorBg, borderRadius: radii.lg },
        ]}
      >
        <Ionicons name="alert-circle-outline" size={28} color={colors.error} />
      </View>
      <Text style={[typography.sectionTitle, { color: colors.textPrimary, textAlign: 'center' }]}>
        {title}
      </Text>
      <Text
        style={[
          typography.bodySmall,
          { color: colors.textSecondary, textAlign: 'center', maxWidth: 290, marginTop: 6 },
        ]}
      >
        {message}
      </Text>
      {onRetry ? (
        <View style={{ marginTop: 18 }}>
          <Button title="Try again" onPress={onRetry} variant="secondary" fullWidth={false} size="sm" />
        </View>
      ) : null}
    </View>
  );
}

interface SkeletonBoxProps {
  width?: number | `${number}%`;
  height: number;
  borderRadius?: number;
}

export function SkeletonBox({ width = '100%', height, borderRadius = 10 }: SkeletonBoxProps) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width,
        height,
        borderRadius,
        backgroundColor: colors.skeleton,
        opacity: 0.65,
      }}
    />
  );
}

interface HeaderBarProps {
  title: string;
  eyebrow?: string;
  subtitle?: string;
  onBack?: () => void;
  right?: React.ReactNode;
}

export function HeaderBar({ title, eyebrow, subtitle, onBack, right }: HeaderBarProps) {
  const { colors, typography } = useTheme();
  return (
    <View style={styles.headerRow}>
      <View style={styles.headerLeft}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={({ pressed }) => [
              styles.backBtn,
              {
                backgroundColor: colors.surface,
                borderColor: colors.borderSubtle,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }}>
          {eyebrow ? (
            <Text style={[typography.caption, { color: colors.textSecondary, marginBottom: 2 }]}>
              {eyebrow}
            </Text>
          ) : null}
          <Text
            style={[
              typography.screenTitle,
              { color: colors.textPrimary, fontSize: onBack ? 21 : 26 },
            ]}
            numberOfLines={2}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text style={[typography.bodySmall, { color: colors.textSecondary, marginTop: 2 }]} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      {right ? <View style={{ marginLeft: 12 }}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    paddingHorizontal: 20,
  },
  iconCircle: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    paddingBottom: 14,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  backBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
});
