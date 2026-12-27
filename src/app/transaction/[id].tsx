import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { Button, Card, CategoryIcon, ErrorState, HeaderBar, InputField, Screen } from '@/components';
import { useAppStore } from '@/store/appStore';
import { useToastStore } from '@/store/toastStore';
import {
  getTransactionById,
  listAccounts,
  listCategories,
  restoreVoidedTransaction,
  updateTransaction,
  voidTransaction,
} from '@/database/repositories';
import { createTransactionSchema } from '@/domain/validation/schemas';
import { formatMoney, minorToInputString, parseAmountToMinor } from '@/utils/money';
import type { AccountWithBalance, Category, EnrichedTransaction, TransactionType } from '@/types/models';

export default function TransactionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, typography, radii } = useTheme();
  const user = useAppStore((s) => s.user);
  const bumpDataVersion = useAppStore((s) => s.bumpDataVersion);
  const showToast = useToastStore((s) => s.show);

  const [tx, setTx] = useState<EnrichedTransaction | null>(null);
  const [accounts, setAccounts] = useState<AccountWithBalance[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  const [amountStr, setAmountStr] = useState('');
  const [merchant, setMerchant] = useState('');
  const [dateStr, setDateStr] = useState('');
  const [notes, setNotes] = useState('');
  const [accountId, setAccountId] = useState('');
  const [destAccountId, setDestAccountId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !id) return;
    Promise.all([
      getTransactionById(user.id, id),
      listAccounts(user.id, true),
      listCategories(user.id, true),
    ])
      .then(([found, accts, cats]) => {
        setTx(found);
        setAccounts(accts);
        setCategories(cats);
        if (found) {
          setAmountStr(minorToInputString(found.amountMinor));
          setMerchant(found.merchant);
          setDateStr(found.transactionDate);
          setNotes(found.notes ?? '');
          setAccountId(found.accountId);
          setDestAccountId(found.destinationAccountId);
          setCategoryId(found.categoryId);
        }
      })
      .finally(() => setLoading(false));
  }, [user, id]);

  const handleSave = async () => {
    if (!user || !tx) return;
    setError(null);
    const amountMinor = parseAmountToMinor(amountStr);
    if (!amountMinor || amountMinor <= 0) {
      setError('Enter a valid amount greater than zero.');
      return;
    }

    const parsed = createTransactionSchema.safeParse({
      type: tx.type,
      amountMinor,
      currency: tx.currency,
      accountId,
      destinationAccountId: destAccountId,
      categoryId,
      merchant: merchant.trim(),
      notes: notes.trim() || null,
      transactionDate: dateStr.trim(),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid values.');
      return;
    }

    setSaving(true);
    try {
      await updateTransaction({
        id: tx.id,
        userId: user.id,
        ...parsed.data,
        type: tx.type as TransactionType,
      });
      bumpDataVersion();
      showToast('Transaction updated (balances adjusted)', 'success');
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update transaction.');
    } finally {
      setSaving(false);
    }
  };

  const confirmVoid = () => {
    if (!user || !tx) return;
    Alert.alert(
      'Void this transaction?',
      'Its double-entry accounting effect will be reversed cleanly so all balances and reports remain accurate.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Void record',
          style: 'destructive',
          onPress: async () => {
            await voidTransaction(user.id, tx.id);
            bumpDataVersion();
            showToast('Transaction voided & reversed', 'info', {
              label: 'Undo',
              onPress: async () => {
                await restoreVoidedTransaction(user.id, tx.id);
                bumpDataVersion();
                showToast('Transaction restored', 'success');
              },
            });
            router.back();
          },
        },
      ],
    );
  };

  if (loading) {
    return (
      <Screen>
        <HeaderBar title="Transaction" onBack={() => router.back()} />
      </Screen>
    );
  }

  if (!tx) {
    return (
      <Screen>
        <HeaderBar title="Transaction" onBack={() => router.back()} />
        <ErrorState message="This transaction could not be found." onRetry={() => router.back()} />
      </Screen>
    );
  }

  const isVoided = tx.status === 'voided';
  const relevantCategories = categories.filter((c) =>
    tx.type === 'income' ? c.transactionType === 'income' : c.transactionType === 'expense',
  );

  return (
    <Screen scroll keyboardAvoiding contentContainerStyle={{ paddingBottom: 40 }}>
      <HeaderBar
        title="Transaction details"
        subtitle={`Revision ${tx.revision} · ${isVoided ? 'Voided' : 'Confirmed'}`}
        onBack={() => router.back()}
      />

      <Card style={{ marginBottom: 16 }}>
        <View style={styles.summaryRow}>
          <CategoryIcon
            icon={tx.categoryIcon ?? 'receipt-outline'}
            color={tx.categoryColor ?? colors.accent}
            size={46}
          />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={[typography.overline, { color: colors.textTertiary }]}>
              {tx.type.replace(/_/g, ' ')}
            </Text>
            <Text style={[typography.amountLarge, { color: isVoided ? colors.textTertiary : colors.textPrimary }]}>
              {formatMoney(tx.amountMinor, { currency: tx.currency })}
            </Text>
          </View>
        </View>
      </Card>

      {error ? (
        <Text style={[typography.caption, { color: colors.error, marginBottom: 10 }]}>{error}</Text>
      ) : null}

      <View style={{ gap: 14 }}>
        <InputField
          label="Amount"
          value={amountStr}
          onChangeText={setAmountStr}
          keyboardType="decimal-pad"
          editable={!isVoided}
        />
        <InputField
          label="Merchant / Description"
          value={merchant}
          onChangeText={setMerchant}
          editable={!isVoided}
        />
        <InputField
          label="Date (YYYY-MM-DD)"
          value={dateStr}
          onChangeText={setDateStr}
          editable={!isVoided}
        />

        <View>
          <Text style={[typography.label, { color: colors.textSecondary, marginBottom: 6 }]}>Account</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {accounts.map((a) => {
              const active = accountId === a.id;
              return (
                <Pressable
                  key={a.id}
                  disabled={isVoided}
                  onPress={() => setAccountId(a.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.accentMuted : colors.surface,
                      borderColor: active ? colors.accent : colors.borderSubtle,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <Text style={[typography.caption, { color: active ? colors.accent : colors.textPrimary }]}>
                    {a.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {tx.type !== 'transfer' &&
        tx.type !== 'credit_card_settlement' &&
        tx.type !== 'cash_withdrawal' &&
        tx.type !== 'opening_balance' ? (
          <View>
            <Text style={[typography.label, { color: colors.textSecondary, marginBottom: 6 }]}>Category</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {relevantCategories.map((c) => {
                const active = categoryId === c.id;
                return (
                  <Pressable
                    key={c.id}
                    disabled={isVoided}
                    onPress={() => setCategoryId(c.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? `${c.color}28` : colors.surface,
                        borderColor: active ? c.color : colors.borderSubtle,
                        borderRadius: radii.md,
                      },
                    ]}
                  >
                    <Text style={[typography.caption, { color: active ? colors.textPrimary : colors.textSecondary }]}>
                      {c.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        <InputField
          label="Notes"
          value={notes}
          onChangeText={setNotes}
          multiline
          editable={!isVoided}
          style={{ minHeight: 56, textAlignVertical: 'top' }}
        />
      </View>

      {!isVoided ? (
        <View style={{ marginTop: 24, gap: 10 }}>
          <Button title="Save changes" onPress={handleSave} loading={saving} />
          <Button
            title="Void / delete transaction"
            variant="danger"
            onPress={confirmVoid}
            leftIcon={<Ionicons name="trash-outline" size={18} color={colors.error} />}
          />
        </View>
      ) : (
        <Card style={{ marginTop: 20 }}>
          <Text style={[typography.bodySmall, { color: colors.textSecondary }]}>
            This entry has been voided and reversed in your canonical ledger.
          </Text>
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
  },
});
