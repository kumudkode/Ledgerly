import React, { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '@/theme';

export interface InputFieldRef {
  focus: () => void;
  blur: () => void;
}

interface InputFieldProps extends TextInputProps {
  label?: string;
  helperText?: string;
  errorText?: string;
  leftAdornment?: React.ReactNode;
  rightAdornment?: React.ReactNode;
  containerStyle?: ViewStyle;
}

export const InputField = forwardRef<InputFieldRef, InputFieldProps>(function InputField(
  {
    label,
    helperText,
    errorText,
    leftAdornment,
    rightAdornment,
    containerStyle,
    style,
    onFocus,
    onBlur,
    ...rest
  },
  ref,
) {
  const { colors, radii, typography } = useTheme();
  const [focused, setFocused] = useState(false);
  const innerRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const hasError = Boolean(errorText);

  useImperativeHandle(ref, () => ({
    focus: () => innerRef.current?.focus(),
    blur: () => innerRef.current?.blur(),
  }));

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? (
        <Text
          style={[
            typography.label,
            { color: focused ? colors.accent : colors.textSecondary, marginBottom: 6 },
          ]}
        >
          {label}
        </Text>
      ) : null}
      <View
        style={[
          styles.inputWrap,
          {
            backgroundColor: colors.surface,
            borderColor: hasError
              ? colors.error
              : focused
                ? colors.accent
                : colors.border,
            borderRadius: radii.md,
          },
        ]}
      >
        {leftAdornment ? <View style={styles.adornmentLeft}>{leftAdornment}</View> : null}
        <TextInput
          ref={innerRef}
          placeholderTextColor={colors.textTertiary}
          selectionColor={colors.accent}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            styles.input,
            typography.body,
            { color: colors.textPrimary },
            style,
          ]}
          {...rest}
        />
        {rightAdornment ? <View style={styles.adornmentRight}>{rightAdornment}</View> : null}
      </View>
      {errorText ? (
        <Text style={[typography.caption, { color: colors.error, marginTop: 4 }]}>
          {errorText}
        </Text>
      ) : helperText ? (
        <Text style={[typography.caption, { color: colors.textTertiary, marginTop: 4 }]}>
          {helperText}
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    minHeight: 48,
    paddingHorizontal: 14,
  },
  input: {
    flex: 1,
    paddingVertical: 10,
  },
  adornmentLeft: {
    marginRight: 8,
  },
  adornmentRight: {
    marginLeft: 8,
  },
});
