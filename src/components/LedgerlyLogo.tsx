import React from 'react';
import { View } from 'react-native';
import Svg, { Rect, Path } from 'react-native-svg';
import { useTheme } from '@/theme';

interface LedgerlyLogoProps {
  size?: number;
}

export function LedgerlyLogo({ size = 48 }: LedgerlyLogoProps) {
  const { colors } = useTheme();
  const bg = colors.isDark ? '#182637' : '#267A60';
  const stroke = colors.isDark ? '#A3E6C4' : '#FFFFFF';
  const accent = colors.isDark ? '#4ADE80' : '#A3E6C4';

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.28,
        overflow: 'hidden',
        borderWidth: colors.isDark ? 1 : 0,
        borderColor: colors.border,
      }}
    >
      <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
        <Rect width="64" height="64" rx="18" fill={bg} />
        <Path
          d="M20 16V44H44"
          stroke={stroke}
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M28 33L35 26L40 31L46 21"
          stroke={accent}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}
