import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';

interface ScreenProps {
  children: React.ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  paddingHorizontal?: number;
  contentContainerStyle?: ViewStyle;
  keyboardAvoiding?: boolean;
  keyboardVerticalOffset?: number;
  style?: ViewStyle;
  refreshControl?: React.ReactElement;
}

export function Screen({
  children,
  scroll = false,
  edges = ['top', 'left', 'right'],
  paddingHorizontal,
  contentContainerStyle,
  keyboardAvoiding = false,
  keyboardVerticalOffset = 0,
  style,
  refreshControl,
}: ScreenProps) {
  const { colors, spacing } = useTheme();
  const hPad = paddingHorizontal ?? spacing.md;

  const inner = scroll ? (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[
        { paddingHorizontal: hPad, paddingBottom: spacing.xxxl },
        contentContainerStyle,
      ]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      automaticallyAdjustKeyboardInsets={Platform.OS === 'ios' && keyboardAvoiding}
      refreshControl={refreshControl as never}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, { paddingHorizontal: hPad }, contentContainerStyle]}>
      {children}
    </View>
  );

  const body = keyboardAvoiding ? (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={keyboardVerticalOffset}
    >
      {inner}
    </KeyboardAvoidingView>
  ) : (
    inner
  );

  return (
    <SafeAreaView
      edges={edges}
      style={[styles.flex, { backgroundColor: colors.background }, style]}
    >
      {body}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
