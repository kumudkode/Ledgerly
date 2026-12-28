import React, { useEffect, useRef } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';
import { motion } from '@/theme/tokens';

type IoniconName = keyof typeof Ionicons.glyphMap;

export function AnimatedIconSwap({
  active,
  from,
  to,
  size,
  color,
}: {
  active: boolean;
  from: IoniconName;
  to: IoniconName;
  size: number;
  color: string;
}) {
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(active ? 1 : 0);

  useEffect(() => {
    const target = active ? 1 : 0;
    progress.set(
      reducedMotion
        ? target
        : withTiming(target, {
            duration: motion.duration.micro,
            easing: Easing.bezier(0.23, 1, 0.32, 1),
          }),
    );
  }, [active, progress, reducedMotion]);

  const fromStyle = useAnimatedStyle(() => {
    const value = progress.get();
    return {
      opacity: 1 - value,
      transform: [{ scale: 1 - value * 0.05 }],
    };
  });
  const toStyle = useAnimatedStyle(() => {
    const value = progress.get();
    return {
      opacity: value,
      transform: [{ scale: 0.95 + value * 0.05 }],
    };
  });

  return (
    <View style={{ width: size, height: size }}>
      <Animated.View
        accessible={false}
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.iconLayer, fromStyle]}
      >
        <Ionicons name={from} size={size} color={color} />
      </Animated.View>
      <Animated.View
        accessible={false}
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.iconLayer, toStyle]}
      >
        <Ionicons name={to} size={size} color={color} />
      </Animated.View>
    </View>
  );
}

/**
 * Subtle one-shot entrance fade + lift respecting system reduced motion.
 */
export function AnimatedEntry({
  children,
  delay = 0,
  offsetY = 10,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  offsetY?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(reducedMotion ? 1 : 0);
  const translateY = useSharedValue(reducedMotion ? 0 : offsetY);

  useEffect(() => {
    if (reducedMotion) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    const timer = setTimeout(() => {
      opacity.value = withTiming(1, { duration: motion.duration.screen });
      translateY.value = withSpring(0, motion.spring.gentle);
    }, delay);
    return () => clearTimeout(timer);
  }, [delay, opacity, reducedMotion, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return <Animated.View style={[style, animStyle]}>{children}</Animated.View>;
}

/**
 * Animated financial amount text that subtly pulses ONLY when the underlying numeric value changes.
 * Never re-animates on unrelated renders or initial mount.
 */
export function AnimatedMoneyText({
  value,
  text,
  style,
  numberOfLines = 1,
  adjustsFontSizeToFit = true,
  minimumFontScale = 0.72,
}: {
  value: number;
  text: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  adjustsFontSizeToFit?: boolean;
  minimumFontScale?: number;
}) {
  const reducedMotion = useReducedMotion();
  const prevRef = useRef<number>(value);
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (prevRef.current === value) return;
    prevRef.current = value;
    if (reducedMotion) return;
    scale.value = withSequence(
      withTiming(1.035, { duration: motion.duration.button }),
      withSpring(1, motion.spring.snappy),
    );
    opacity.value = withSequence(
      withTiming(0.7, { duration: 90 }),
      withTiming(1, { duration: motion.duration.micro }),
    );
  }, [value, opacity, reducedMotion, scale]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.Text
      style={[style, animStyle]}
      numberOfLines={numberOfLines}
      adjustsFontSizeToFit={adjustsFontSizeToFit}
      minimumFontScale={minimumFontScale}
    >
      {text}
    </Animated.Text>
  );
}

/**
 * Reusable keyboard-aware bottom-sheet Modal built for iPhone 13 & small Android phones.
 * Keeps inputs, scroll area, and primary actions visible above the software keyboard.
 */
export function KeyboardModalSheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const { colors, typography, radii } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.modalFlex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Dismiss dialog" />
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderTopLeftRadius: radii.xl,
                borderTopRightRadius: radii.xl,
                paddingBottom: Math.max(insets.bottom + 14, 22),
              },
            ]}
          >
            <View style={[styles.grabber, { backgroundColor: colors.border }]} />
            <Text style={[typography.sectionTitle, { color: colors.textPrimary }]}>
              {title}
            </Text>
            {subtitle ? (
              <Text style={[typography.bodySmall, { color: colors.textSecondary, marginTop: 4 }]}>
                {subtitle}
              </Text>
            ) : null}
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="interactive"
              bounces={false}
              contentContainerStyle={styles.sheetScroll}
            >
              {children}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  iconLayer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalFlex: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '90%',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  grabber: {
    width: 38,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 14,
  },
  sheetScroll: {
    paddingTop: 14,
    paddingBottom: 6,
  },
});
