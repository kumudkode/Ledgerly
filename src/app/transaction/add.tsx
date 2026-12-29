import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, usePreventRemove } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/theme';
import {
  Button,
  CategoryIcon,
  HeaderBar,
  InputField,
  type InputFieldRef,
  KeyboardModalSheet,
  Screen,
} from '@/components';
import { useAppStore } from '@/store/appStore';
import { useToastStore } from '@/store/toastStore';
import {
  createTransaction,
  listAccounts,
  listCategories,
  recordLedgerReviewAction,
} from '@/database/repositories';
import { createTransactionSchema } from '@/domain/validation/schemas';
import { getCurrencySymbol, parseAmountToMinor } from '@/utils/money';
import { getLocalDateString } from '@/utils/dates';
import { generateId } from '@/utils/ids';
import type { AccountWithBalance, Category, TransactionType } from '@/types/models';

const TX_TABS: { type: TransactionType; label: string }[] = [
  { type: 'expense', label: 'Expense' },
  { type: 'income', label: 'Income' },
  { type: 'transfer', label: 'Transfer' },
  { type: 'refund', label: 'Refund' },
];

export default function AddTransactionScreen() {
  const { colors, typography, radii } = useTheme();
  const user = useAppStore((s) => s.user);
  const bumpDataVersion = useAppStore((s) => s.bumpDataVersion);
  const showToast = useToastStore((s) => s.show);

  const todayStr = getLocalDateString(new Date(), user?.timezone);
  const yesterdayStr = useMemo(() => {
    const dt = new Date(`${todayStr}T12:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() - 1);
    return dt.toISOString().slice(0, 10);
  }, [todayStr]);

  const [accounts, setAccounts] = useState<AccountWithBalance[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [txType, setTxType] = useState<TransactionType>('expense');
  const [amountStr, setAmountStr] = useState('');
  const [accountId, setAccountId] = useState('');
  const [destAccountId, setDestAccountId] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [catSheetOpen, setCatSheetOpen] = useState(false);
  const [merchant, setMerchant] = useState('');
  const [dateStr, setDateStr] = useState(todayStr);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [allowDiscard, setAllowDiscard] = useState(false);

  const merchantRef = useRef<InputFieldRef>(null);
  const notesRef = useRef<InputFieldRef>(null);
  const submitLockRef = useRef(false);
  const idempotencyRef = useRef(generateId('tx'));

  const currency = user?.currency ?? 'INR';
  const hasUnsavedChanges =
    Boolean(amountStr.trim() || merchant.trim() || notes.trim()) ||
    txType !== 'expense' ||
    dateStr !== todayStr;

  usePreventRemove(hasUnsavedChanges && !saving && !allowDiscard, ({ repeat }) => {
    Alert.alert('Discard transaction?', 'Your changes will be lost.', [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          setAllowDiscard(true);
          repeat();
        },
      },
    ]);
  });

  useEffect(() => {
    let active = true;
    if (!user) return;
    Promise.all([listAccounts(user.id), listCategories(user.id)]).then(([accts, cats]) => {
      if (!active) return;
      setAccounts(accts);
      setCategories(cats);
      if (accts[0]) setAccountId(accts[0].id);
      if (accts[1]) setDestAccountId(accts[1].id);
      const firstExp = cats.find((c) => c.transactionType === 'expense');
      if (firstExp) setCategoryId(firstExp.id);
    });
    return () => {
      active = false;
    };
  }, [user]);

  const filteredCategories = useMemo(
    () =>
      categories.filter((c) =>
        txType === 'income' ? c.transactionType === 'income' : c.transactionType === 'expense',
      ),
    [categories, txType],
  );

  // Derive valid category without triggering setState inside useEffect
  const effectiveCategoryId =
    txType === 'transfer'
      ? null
      : filteredCategories.some((c) => c.id === categoryId)
        ? categoryId
        : filteredCategories[0]?.id ?? null;

  const selectedCategory = filteredCategories.find((c) => c.id === effectiveCategoryId) ?? null;

  const handleSave = async () => {
    if (!user || submitLockRef.current) return;
    setError(null);

    const amountMinor = parseAmountToMinor(amountStr);
    if (!amountMinor || amountMinor <= 0) {
      setError('Enter a valid amount greater than 0.');
      return;
    }

    const effectiveType: TransactionType =
      txType === 'expense' && accounts.find((a) => a.id === accountId)?.accountType === 'credit_card'
        ? 'credit_card_purchase'
        : txType === 'transfer' &&
            accounts.find((a) => a.id === destAccountId)?.accountType === 'credit_card'
          ? 'credit_card_settlement'
          : txType;

    const validation = createTransactionSchema.safeParse({
      type: effectiveType,
      amountMinor,
      currency,
      accountId,
      destinationAccountId: txType === 'transfer' ? destAccountId || null : null,
      categoryId: effectiveCategoryId,
      merchant: merchant.trim(),
      notes: notes.trim() || null,
      transactionDate: dateStr.trim(),
    });

    if (!validation.success) {
      setError(validation.error.issues[0]?.message ?? 'Please check the entered details.');
      return;
    }

    submitLockRef.current = true;
    setSaving(true);
    try {
      await createTransaction({
        userId: user.id,
        ...validation.data,
        idempotencyId: idempotencyRef.current,
      });
      await recordLedgerReviewAction(user.id, 'categorization_review', user.timezone).catch(() => 0);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      bumpDataVersion();
      showToast('Transaction saved to ledger', 'success');
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save transaction.');
      submitLockRef.current = false;
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      scroll
      keyboardAvoiding
      keyboardVerticalOffset={Platform.OS === 'ios' ? 48 : 0}
      contentContainerStyle={{ paddingBottom: 48 }}
    >
      <HeaderBar title="Add transaction" onBack={() => router.back()} />

      {/* Type selector */}
      <View
        style={[
          styles.typeBar,
          { backgroundColor: colors.surface, borderColor: colors.borderSubtle, borderRadius: radii.md },
        ]}
      >
        {TX_TABS.map((tab) => {
          const active = txType === tab.type;
          const activeColor =
            tab.type === 'income'
              ? colors.income
              : tab.type === 'transfer'
                ? colors.transfer
                : tab.type === 'refund'
                  ? colors.accent
                  : colors.expense;
          return (
            <Pressable
              key={tab.type}
              onPress={() => {
                Haptics.selectionAsync().catch(() => undefined);
                setTxType(tab.type);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[
                styles.typeTab,
                {
                  backgroundColor: active ? `${activeColor}22` : 'transparent',
                  borderRadius: radii.sm,
                },
              ]}
            >
              <Text
                style={[
                  typography.label,
                  { color: active ? activeColor : colors.textSecondary, fontWeight: active ? '700' : '500' },
                ]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Big amount composer */}
      <View style={styles.amountBox}>
        <Text style={[typography.amountHero, { color: colors.textTertiary, marginRight: 8 }]}>
          {getCurrencySymbol(currency)}
        </Text>
        <InputField
          placeholder="0.00"
          keyboardType="decimal-pad"
          value={amountStr}
          onChangeText={setAmountStr}
          returnKeyType="next"
          onSubmitEditing={() => merchantRef.current?.focus()}
          containerStyle={{ flex: 1 }}
          style={[typography.amountHero, { fontSize: 32, paddingVertical: 6 }]}
          accessibilityLabel="Transaction amount"
        />
      </View>

      {error ? (
        <View style={[styles.errBox, { backgroundColor: colors.errorBg, borderColor: colors.error }]}>
          <Ionicons name="alert-circle-outline" size={16} color={colors.error} />
          <Text style={[typography.caption, { color: colors.error, marginLeft: 8, flex: 1 }]}>
            {error}
          </Text>
        </View>
      ) : null}

      {/* Account */}
      <Text style={[typography.label, { color: colors.textSecondary, marginTop: 18, marginBottom: 8 }]}>
        {txType === 'transfer' ? 'From account' : 'Account'}
      </Text>
      {accounts.length === 0 ? (
        <Button
          title="Create an account first"
          variant="secondary"
          size="sm"
          onPress={() => router.push('/accounts/edit')}
        />
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {accounts.map((a) => {
            const active = accountId === a.id;
            return (
              <Pressable
                key={a.id}
                onPress={() => setAccountId(a.id)}
                style={[
                  styles.optionChip,
                  {
                    backgroundColor: active ? colors.accentMuted : colors.surface,
                    borderColor: active ? colors.accent : colors.borderSubtle,
                    borderRadius: radii.md,
                  },
                ]}
              >
                <Ionicons name={a.icon as keyof typeof Ionicons.glyphMap} size={16} color={active ? colors.accent : a.color} />
                <Text style={[typography.label, { color: active ? colors.accent : colors.textPrimary, marginLeft: 6 }]}>
                  {a.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {/* Destination account or Category picker sheet */}
      {txType === 'transfer' ? (
        <>
          <Text style={[typography.label, { color: colors.textSecondary, marginTop: 16, marginBottom: 8 }]}>
            To account
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {accounts
              .filter((a) => a.id !== accountId)
              .map((a) => {
                const active = destAccountId === a.id;
                return (
                  <Pressable
                    key={a.id}
                    onPress={() => setDestAccountId(a.id)}
                    style={[
                      styles.optionChip,
                      {
                        backgroundColor: active ? colors.transferBg : colors.surface,
                        borderColor: active ? colors.transfer : colors.borderSubtle,
                        borderRadius: radii.md,
                      },
                    ]}
                  >
                    <Ionicons name={a.icon as keyof typeof Ionicons.glyphMap} size={16} color={active ? colors.transfer : a.color} />
                    <Text style={[typography.label, { color: active ? colors.transfer : colors.textPrimary, marginLeft: 6 }]}>
                      {a.name}
                    </Text>
                  </Pressable>
                );
              })}
          </ScrollView>
          {accounts.length < 2 ? (
            <Text style={[typography.caption, { color: colors.warning, marginTop: 8 }]}>
              Add a second account to record transfers between your accounts.
            </Text>
          ) : null}
        </>
      ) : (
        <View style={{ marginTop: 18 }}>
          <Text style={[typography.label, { color: colors.textSecondary, marginBottom: 8 }]}>
            Category
          </Text>
          <Pressable
            onPress={() => setCatSheetOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Choose category"
            style={[
              styles.catTrigger,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: radii.md,
              },
            ]}
          >
            {selectedCategory ? (
              <View style={styles.catTriggerLeft}>
                <CategoryIcon icon={selectedCategory.icon} color={selectedCategory.color} size={32} />
                <Text style={[typography.bodyMedium, { color: colors.textPrimary, marginLeft: 10 }]}>
                  {selectedCategory.name}
                </Text>
              </View>
            ) : (
              <Text style={[typography.body, { color: colors.textTertiary }]}>Select category</Text>
            )}
            <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
          </Pressable>
        </View>
      )}

      {/* Quick date pills + fields */}
      <View style={{ marginTop: 18, gap: 14 }}>
        <InputField
          ref={merchantRef}
          label={txType === 'transfer' ? 'Description (optional)' : 'Merchant or description (optional)'}
          placeholder={txType === 'transfer' ? 'e.g. Monthly savings move' : 'e.g. Groceries, Metro, Rent'}
          value={merchant}
          onChangeText={setMerchant}
          returnKeyType="next"
          onSubmitEditing={() => notesRef.current?.focus()}
          submitBehavior="submit"
        />

        <View>
          <View style={styles.dateLabelRow}>
            <Text style={[typography.label, { color: colors.textSecondary }]}>Date (YYYY-MM-DD)</Text>
            <View style={styles.datePills}>
              <Pressable
                onPress={() => setDateStr(todayStr)}
                style={[
                  styles.datePill,
                  {
                    backgroundColor: dateStr === todayStr ? colors.accentMuted : colors.surfaceElevated,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <Text style={[typography.caption, { color: dateStr === todayStr ? colors.accent : colors.textSecondary }]}>
                  Today
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setDateStr(yesterdayStr)}
                style={[
                  styles.datePill,
                  {
                    backgroundColor: dateStr === yesterdayStr ? colors.accentMuted : colors.surfaceElevated,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <Text style={[typography.caption, { color: dateStr === yesterdayStr ? colors.accent : colors.textSecondary }]}>
                  Yesterday
                </Text>
              </Pressable>
            </View>
          </View>
          <InputField
            value={dateStr}
            onChangeText={setDateStr}
            placeholder={todayStr}
            autoCapitalize="none"
          />
        </View>

        <InputField
          ref={notesRef}
          label="Notes (optional)"
          placeholder="Add context or receipt reference"
          value={notes}
          onChangeText={setNotes}
          multiline
          style={{ minHeight: 56, textAlignVertical: 'top' }}
        />
      </View>

      <View style={{ marginTop: 24 }}>
        <Button
          title={saving ? 'Saving...' : 'Save transaction'}
          onPress={handleSave}
          loading={saving}
          disabled={accounts.length === 0 || (txType === 'transfer' && accounts.length < 2)}
          size="lg"
        />
      </View>

      {/* Category Bottom Sheet Picker */}
      <KeyboardModalSheet
        visible={catSheetOpen}
        onClose={() => setCatSheetOpen(false)}
        title={`Select ${txType === 'income' ? 'income' : 'expense'} category`}
      >
        <View style={styles.catGrid}>
          {filteredCategories.map((c) => {
            const active = effectiveCategoryId === c.id;
            return (
              <Pressable
                key={c.id}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => undefined);
                  setCategoryId(c.id);
                  setCatSheetOpen(false);
                }}
                style={[
                  styles.catChip,
                  {
                    backgroundColor: active ? `${c.color}26` : colors.surfaceElevated,
                    borderColor: active ? c.color : 'transparent',
                    borderRadius: radii.md,
                  },
                ]}
              >
                <CategoryIcon icon={c.icon} color={c.color} size={30} />
                <Text
                  style={[
                    typography.caption,
                    {
                      color: colors.textPrimary,
                      marginLeft: 8,
                      fontWeight: active ? '700' : '500',
                    },
                  ]}
                  numberOfLines={1}
                >
                  {c.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </KeyboardModalSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  typeBar: {
    flexDirection: 'row',
    padding: 4,
    borderWidth: 1,
    gap: 4,
  },
  typeTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
  },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
  },
  errBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 12,
  },
  optionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
  },
  catTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
  },
  catTriggerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dateLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  datePills: {
    flexDirection: 'row',
    gap: 6,
  },
  datePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  catGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingBottom: 6,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 8,
    paddingRight: 12,
    borderWidth: 1.5,
  },
});
