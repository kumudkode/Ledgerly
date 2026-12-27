import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme';
import { CategoryIcon } from './CategoryIcon';
import { formatMoney } from '@/utils/money';
import type { EnrichedTransaction } from '@/types/models';

interface TransactionRowProps {
  item: EnrichedTransaction;
  onPress: () => void;
  showDate?: boolean;
  hideBorder?: boolean;
  masked?: boolean;
}

export function TransactionRow({
  item,
  onPress,
  showDate = false,
  hideBorder = false,
  masked = false,
}: TransactionRowProps) {
  const { colors, typography } = useTheme();

  const isInflow = item.type === 'income' || item.type === 'refund';
  const isTransfer =
    item.type === 'transfer' ||
    item.type === 'credit_card_settlement' ||
    item.type === 'cash_withdrawal';
  const isVoided = item.status === 'voided';

  const amountColor = isVoided
    ? colors.textTertiary
    : isInflow
      ? colors.income
      : isTransfer
        ? colors.transfer
        : colors.expense;

  const displayAmount = isInflow
    ? formatMoney(item.amountMinor, { currency: item.currency, showSign: true, masked })
    : isTransfer
      ? formatMoney(item.amountMinor, { currency: item.currency, masked })
      : formatMoney(-item.amountMinor, { currency: item.currency, masked });

  const icon = isTransfer
    ? 'swap-horizontal-outline'
    : item.categoryIcon ?? (isInflow ? 'arrow-down-outline' : 'receipt-outline');
  const iconColor = isTransfer
    ? colors.transfer
    : item.categoryColor ?? (isInflow ? colors.income : colors.expense);

  const metaLine = isTransfer
    ? `${item.accountName} → ${item.destinationAccountName ?? 'Account'}`
    : `${item.categoryName ?? formatTypeLabel(item.type)} · ${item.accountName}`;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${item.merchant}, ${displayAmount}`}
      style={({ pressed }) => [
        styles.row,
        {
          borderBottomWidth: hideBorder ? 0 : StyleSheet.hairlineWidth,
          borderBottomColor: colors.borderSubtle,
          backgroundColor: pressed ? colors.surfacePressed : 'transparent',
          opacity: isVoided ? 0.52 : 1,
        },
      ]}
    >
      <CategoryIcon icon={icon} color={iconColor} size={42} />

      <View style={styles.mid}>
        <Text
          style={[
            typography.cardTitle,
            {
              color: colors.textPrimary,
              textDecorationLine: isVoided ? 'line-through' : 'none',
            },
          ]}
          numberOfLines={1}
        >
          {item.merchant || item.categoryName || formatTypeLabel(item.type)}
        </Text>
        <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 2 }]} numberOfLines={1}>
          {isVoided ? `Voided · ${metaLine}` : showDate ? `${item.transactionDate} · ${metaLine}` : metaLine}
        </Text>
      </View>

      <View style={styles.right}>
        <Text style={[typography.amountSmall, { color: amountColor }]} numberOfLines={1}>
          {displayAmount}
        </Text>
      </View>
    </Pressable>
  );
}

function formatTypeLabel(type: EnrichedTransaction['type']): string {
  switch (type) {
    case 'credit_card_purchase':
      return 'Card purchase';
    case 'credit_card_settlement':
      return 'Card settlement';
    case 'cash_withdrawal':
      return 'Cash withdrawal';
    case 'opening_balance':
      return 'Opening balance';
    case 'balance_adjustment':
      return 'Adjustment';
    case 'refund':
      return 'Refund';
    case 'income':
      return 'Income';
    case 'transfer':
      return 'Transfer';
    default:
      return 'Expense';
  }
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 2,
    minHeight: 62,
  },
  mid: {
    flex: 1,
    marginLeft: 12,
    marginRight: 10,
  },
  right: {
    alignItems: 'flex-end',
  },
});
