import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  Rect,
  Stop,
  Line,
} from 'react-native-svg';
import { useTheme } from '@/theme';
import { formatMoney } from '@/utils/money';
import type { CurrencyCode } from '@/types/models';

export interface DailySeriesPoint {
  date: string;
  label: string;
  valueMinor: number;
}

interface SpendingTrendChartProps {
  points: DailySeriesPoint[];
  currency?: CurrencyCode;
  height?: number;
  accentColor?: string;
}

export function SpendingTrendChart({
  points,
  currency = 'INR',
  height = 150,
  accentColor,
}: SpendingTrendChartProps) {
  const { colors, typography } = useTheme();
  const [width, setWidth] = useState(300);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const stroke = accentColor ?? colors.accent;
  const maxVal = Math.max(100, ...points.map((p) => p.valueMinor));
  const padTop = 14;
  const padBottom = 18;
  const usableHeight = Math.max(40, height - padTop - padBottom);
  const stepX = points.length > 1 ? width / (points.length - 1) : width;

  const coords = points.map((pt, idx) => ({
    x: points.length > 1 ? idx * stepX : width / 2,
    y: padTop + usableHeight - (pt.valueMinor / maxVal) * usableHeight,
    pt,
  }));

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1]!.x.toFixed(1)} ${(padTop + usableHeight).toFixed(1)} L ${coords[0]!.x.toFixed(1)} ${(padTop + usableHeight).toFixed(1)} Z`
      : '';

  const activePoint =
    selectedIdx !== null && coords[selectedIdx]
      ? coords[selectedIdx]!
      : coords.length > 0
        ? coords[coords.length - 1]!
        : null;

  return (
    <View>
      <View style={styles.chartHeader}>
        <Text style={[typography.caption, { color: colors.textSecondary }]}>
          {activePoint ? activePoint.pt.label : 'No activity'}
        </Text>
        <Text style={[typography.amountSmall, { color: colors.textPrimary }]}>
          {activePoint ? formatMoney(activePoint.pt.valueMinor, { currency, compact: false }) : formatMoney(0, { currency })}
        </Text>
      </View>

      <View
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (w > 20) setWidth(w);
        }}
        style={{ height, width: '100%' }}
      >
        {points.length > 0 ? (
          <Svg width={width} height={height}>
            <Defs>
              <LinearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={stroke} stopOpacity="0.28" />
                <Stop offset="1" stopColor={stroke} stopOpacity="0.01" />
              </LinearGradient>
            </Defs>
            <Line
              x1={0}
              y1={padTop + usableHeight * 0.5}
              x2={width}
              y2={padTop + usableHeight * 0.5}
              stroke={colors.borderSubtle}
              strokeDasharray="4 4"
              strokeWidth={1}
            />
            <Line
              x1={0}
              y1={padTop + usableHeight}
              x2={width}
              y2={padTop + usableHeight}
              stroke={colors.borderSubtle}
              strokeWidth={1}
            />
            {areaPath ? <Path d={areaPath} fill="url(#trendGrad)" /> : null}
            {linePath ? (
              <Path
                d={linePath}
                stroke={stroke}
                strokeWidth={2.5}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null}
            {activePoint ? (
              <>
                <Line
                  x1={activePoint.x}
                  y1={padTop}
                  x2={activePoint.x}
                  y2={padTop + usableHeight}
                  stroke={stroke}
                  strokeOpacity={0.35}
                  strokeDasharray="3 3"
                  strokeWidth={1}
                />
                <Circle
                  cx={activePoint.x}
                  cy={activePoint.y}
                  r={5}
                  fill={stroke}
                  stroke={colors.surface}
                  strokeWidth={2}
                />
              </>
            ) : null}
          </Svg>
        ) : null}

        {/* Touch columns for scrubbing/tapping exact days */}
        {points.length > 1 ? (
          <View style={StyleSheet.absoluteFill}>
            <View style={{ flex: 1, flexDirection: 'row' }}>
              {points.map((pt, idx) => (
                <Pressable
                  key={pt.date}
                  style={{ flex: 1 }}
                  onPress={() => setSelectedIdx(idx)}
                  accessibilityLabel={`${pt.label}: ${formatMoney(pt.valueMinor, { currency })}`}
                />
              ))}
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

export interface DonutSlice {
  id: string;
  label: string;
  valueMinor: number;
  color: string;
  percentage: number;
}

interface CategoryDonutChartProps {
  slices: DonutSlice[];
  totalMinor: number;
  currency?: CurrencyCode;
  size?: number;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
}

export function CategoryDonutChart({
  slices,
  totalMinor,
  currency = 'INR',
  size = 180,
  selectedId = null,
  onSelect,
}: CategoryDonutChartProps) {
  const { colors, typography } = useTheme();
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  const activeSlice = selectedId ? slices.find((s) => s.id === selectedId) : null;

  let cumulativeOffset = 0;

  return (
    <View style={styles.donutWrap}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size}>
          <Circle
            cx={center}
            cy={center}
            r={radius}
            stroke={colors.surfaceElevated}
            strokeWidth={strokeWidth}
            fill="none"
          />
          {totalMinor > 0
            ? slices.map((slice) => {
                const ratio = slice.valueMinor / totalMinor;
                const dash = Math.max(0, ratio * circumference - 2);
                const offset = -cumulativeOffset;
                cumulativeOffset += ratio * circumference;
                const isSelected = selectedId === slice.id;
                const dimmed = selectedId !== null && !isSelected;
                return (
                  <Circle
                    key={slice.id}
                    cx={center}
                    cy={center}
                    r={radius}
                    stroke={slice.color}
                    strokeWidth={isSelected ? strokeWidth + 4 : strokeWidth}
                    strokeOpacity={dimmed ? 0.3 : 1}
                    strokeDasharray={`${dash} ${circumference}`}
                    strokeDashoffset={offset}
                    strokeLinecap="butt"
                    fill="none"
                    rotation={-90}
                    origin={`${center}, ${center}`}
                    onPress={() => onSelect?.(isSelected ? null : slice.id)}
                  />
                );
              })
            : null}
        </Svg>
        <View style={styles.donutCenter} pointerEvents="none">
          <Text style={[typography.caption, { color: colors.textSecondary }]} numberOfLines={1}>
            {activeSlice ? activeSlice.label : 'Total spent'}
          </Text>
          <Text style={[typography.amountMedium, { color: colors.textPrimary, marginTop: 2 }]} numberOfLines={1}>
            {formatMoney(activeSlice ? activeSlice.valueMinor : totalMinor, { currency, compact: true })}
          </Text>
          {activeSlice ? (
            <Text style={[typography.caption, { color: activeSlice.color, marginTop: 1 }]}>
              {Math.round(activeSlice.percentage)}%
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

export interface ComparisonBarItem {
  label: string;
  incomeMinor: number;
  expenseMinor: number;
}

interface MonthlyComparisonBarChartProps {
  data: ComparisonBarItem[];
  currency?: CurrencyCode;
  height?: number;
}

export function MonthlyComparisonBarChart({
  data,
  currency = 'INR',
  height = 170,
}: MonthlyComparisonBarChartProps) {
  const { colors, typography } = useTheme();
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [width, setWidth] = useState(320);

  const maxVal = Math.max(
    100,
    ...data.flatMap((d) => [d.incomeMinor, d.expenseMinor]),
  );

  const chartH = height - 28;
  const colW = data.length > 0 ? width / data.length : width;
  const barW = Math.max(5, Math.min(14, (colW - 6) / 2));

  const active =
    selectedIdx !== null && data[selectedIdx]
      ? data[selectedIdx]!
      : null;

  return (
    <View>
      {active ? (
        <View style={[styles.tooltip, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
          <Text style={[typography.label, { color: colors.textPrimary }]}>{active.label}</Text>
          <Text style={[typography.caption, { color: colors.income }]}>
            In: {formatMoney(active.incomeMinor, { currency, compact: true })}
          </Text>
          <Text style={[typography.caption, { color: colors.expense }]}>
            Out: {formatMoney(active.expenseMinor, { currency, compact: true })}
          </Text>
        </View>
      ) : (
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.income }]} />
            <Text style={[typography.caption, { color: colors.textSecondary }]}>Income</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.expense }]} />
            <Text style={[typography.caption, { color: colors.textSecondary }]}>Expense</Text>
          </View>
          <Text style={[typography.caption, { color: colors.textTertiary, marginLeft: 'auto' }]}>
            Tap a month
          </Text>
        </View>
      )}

      <View
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (w > 40) setWidth(w);
        }}
        style={{ height, marginTop: 8 }}
      >
        <Svg width={width} height={chartH}>
          <Line
            x1={0}
            y1={chartH - 1}
            x2={width}
            y2={chartH - 1}
            stroke={colors.borderSubtle}
            strokeWidth={1}
          />
          {data.map((item, idx) => {
            const xCenter = idx * colW + colW / 2;
            const incH = Math.max(item.incomeMinor > 0 ? 3 : 0, (item.incomeMinor / maxVal) * (chartH - 10));
            const expH = Math.max(item.expenseMinor > 0 ? 3 : 0, (item.expenseMinor / maxVal) * (chartH - 10));
            const isActive = selectedIdx === idx;
            const opacity = selectedIdx === null || isActive ? 1 : 0.35;
            return (
              <React.Fragment key={item.label}>
                <Rect
                  x={xCenter - barW - 1}
                  y={chartH - incH}
                  width={barW}
                  height={incH}
                  rx={3}
                  fill={colors.income}
                  opacity={opacity}
                />
                <Rect
                  x={xCenter + 1}
                  y={chartH - expH}
                  width={barW}
                  height={expH}
                  rx={3}
                  fill={colors.expense}
                  opacity={opacity}
                />
              </React.Fragment>
            );
          })}
        </Svg>
        <View style={styles.barLabels}>
          {data.map((item, idx) => (
            <Pressable
              key={item.label}
              style={{ flex: 1, alignItems: 'center', paddingTop: 6 }}
              onPress={() => setSelectedIdx(selectedIdx === idx ? null : idx)}
            >
              <Text
                style={[
                  typography.caption,
                  {
                    fontSize: data.length > 6 ? 10 : 12,
                    color: selectedIdx === idx ? colors.accent : colors.textTertiary,
                    fontWeight: selectedIdx === idx ? '700' : '500',
                  },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  donutWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  donutCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: 120,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  tooltip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  barLabels: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
