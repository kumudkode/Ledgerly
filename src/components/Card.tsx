import React from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type ViewStyle,
  type StyleProp,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '@/theme';
import { motion } from '@/theme/tokens';

interface CardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  elevated?: boolean;
  onPress?: () => void;
  padding?: number;
  accessibilityLabel?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Card({
  children,
  style,
  elevated = false,
  onPress,
  padding,
  accessibilityLabel,
}: CardProps) {
  const { colors, radii, spacing, shadow } = useTheme();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const containerStyle: ViewStyle = {
    backgroundColor: elevated ? colors.surfaceElevated : colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: elevated ? colors.border : colors.borderSubtle,
    padding: padding ?? spacing.md,
    ...(colors.isDark ? {} : shadow),
  };

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  if (onPress) {
    return (
      <AnimatedPressable
        onPress={onPress}
        onPressIn={() => {
          if (!reducedMotion) {
            scale.set(withTiming(0.985, { duration: motion.duration.button }));
          }
        }}
        onPressOut={() => {
          if (!reducedMotion) {
            scale.set(withSpring(1, motion.spring.snappy));
          }
        }}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={[styles.base, containerStyle, animStyle, style]}
      >
        {children}
      </AnimatedPressable>
    );
  }

  return <View style={[styles.base, containerStyle, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  base: {
    overflow: 'hidden',
  },
});
