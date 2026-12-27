import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeInDown,
  FadeOutDown,
  useReducedMotion,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { useToastStore } from '@/store/toastStore';

export function ToastHost() {
  const { colors, radii, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const toast = useToastStore((s) => s.current);
  const dismiss = useToastStore((s) => s.dismiss);

  useEffect(() => {
    if (!toast) return;
    const ms = toast.action ? 5200 : 3200;
    const timer = setTimeout(dismiss, ms);
    return () => clearTimeout(timer);
  }, [toast, dismiss]);

  if (!toast) return null;

  const toneColor =
    toast.tone === 'success'
      ? colors.income
      : toast.tone === 'error'
        ? colors.error
        : toast.tone === 'warning'
          ? colors.warning
          : colors.accent;

  const iconName =
    toast.tone === 'success'
      ? 'checkmark-circle'
      : toast.tone === 'error'
        ? 'alert-circle'
        : toast.tone === 'warning'
          ? 'warning'
          : 'information-circle';

  return (
    <View
      style={[styles.wrap, { bottom: Math.max(insets.bottom + 78, 90) }]}
      pointerEvents="box-none"
    >
      <Animated.View
        key={toast.id}
        entering={reducedMotion ? undefined : FadeInDown.duration(200)}
        exiting={reducedMotion ? undefined : FadeOutDown.duration(160)}
      >
        <Pressable
          onPress={dismiss}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[
            styles.toast,
            {
              backgroundColor: colors.surfaceElevated,
              borderColor: colors.border,
              borderRadius: radii.md,
            },
          ]}
        >
          <Ionicons name={iconName} size={20} color={toneColor} />
          <Text
            style={[
              typography.bodySmall,
              { color: colors.textPrimary, flex: 1, marginLeft: 10 },
            ]}
          >
            {toast.message}
          </Text>
          {toast.action ? (
            <Pressable
              onPress={() => {
                const fn = toast.action?.onPress;
                dismiss();
                if (fn) void fn();
              }}
              hitSlop={10}
              style={[styles.actionBtn, { backgroundColor: colors.accentMuted, borderRadius: radii.sm }]}
            >
              <Text style={[typography.caption, { color: colors.accent, fontWeight: '700' }]}>
                {toast.action.label}
              </Text>
            </Pressable>
          ) : null}
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 999,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
  },
  actionBtn: {
    marginLeft: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
});
