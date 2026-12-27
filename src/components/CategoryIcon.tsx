import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

type IoniconName = keyof typeof Ionicons.glyphMap;

interface CategoryIconProps {
  icon: string | null | undefined;
  color: string | null | undefined;
  size?: number;
}

const VALID_ICON_FALLBACK: IoniconName = 'pricetag-outline';

export function CategoryIcon({ icon, color, size = 40 }: CategoryIconProps) {
  const safeColor = color || '#94A3B8';
  const iconName = (icon && icon in Ionicons.glyphMap ? icon : VALID_ICON_FALLBACK) as IoniconName;

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.32),
        backgroundColor: `${safeColor}22`,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons name={iconName} size={Math.round(size * 0.48)} color={safeColor} />
    </View>
  );
}
