import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { ACCOUNT_COLOR_PALETTE } from '@/theme/colors';
import { Button, HeaderBar, InputField, Screen } from '@/components';
import { useAppStore } from '@/store/appStore';
import { useToastStore } from '@/store/toastStore';
import {
  createAccountWithOpeningBalance,
  listAccounts,
  updateAccount,
} from '@/database/repositories';
import { ACCOUNT_TYPE_META } from '@/domain/accounting/defaults';
import { createAccountSchema } from '@/domain/validation/schemas';
import { parseAmountToMinor } from '@/utils/money';
import { getLocalDateString } from '@/utils/dates';
import type { AccountType } from '@/types/models';

const ACCOUNT_TYPES: AccountType[] = ['cash', 'bank', 'credit_card', 'wallet'];

export default function EditAccountScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { colors, typography, radii } = useTheme();
  const user = useAppStore((s) => s.user);
  const bumpDataVersion = useAppStore((s) => s.bumpDataVersion);
  const showToast = useToastStore((s) => s.show);

  const isEditing = Boolean(id);
  const [name, setName] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('bank');
  const [openingStr, setOpeningStr] = useState('0');
  const [openingDate, setOpeningDate] = useState(getLocalDateString(new Date(), user?.timezone));
  const [color, setColor] = useState<string>(ACCOUNT_COLOR_PALETTE[0]);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user || !id) return;
    listAccounts(user.id, true).then((accts) => {
      const found = accts.find((a) => a.id === id);
      if (found) {
        setName(found.name);
        setAccountType(found.accountType);
        setColor(found.color);
        setOpeningDate(found.openingDate);
        setNotes(found.notes ?? '');
      }
    });
  }, [user, id]);

  const handleSave = async () => {
    if (!user) return;
    setError(null);

    const openingBalanceMinor = isEditing ? 0 : (parseAmountToMinor(openingStr) ?? NaN);
    if (!isEditing && !Number.isSafeInteger(openingBalanceMinor)) {
      setError('Enter a valid opening balance (use negative for owed credit card balance).');
      return;
    }

    const meta = ACCOUNT_TYPE_META[accountType];
    const parsed = createAccountSchema.safeParse({
      name,
      accountType,
      currency: user.currency,
      openingBalanceMinor: isEditing ? 0 : openingBalanceMinor,
      openingDate: openingDate.trim(),
      icon: meta.icon,
      color,
      notes: notes.trim() || null,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid account details.');
      return;
    }

    setSaving(true);
    try {
      if (isEditing && id) {
        await updateAccount({
          id,
          userId: user.id,
          name: parsed.data.name,
          accountType: parsed.data.accountType,
          icon: meta.icon,
          color,
          notes: parsed.data.notes,
        });
        showToast('Account updated', 'success');
      } else {
        await createAccountWithOpeningBalance({
          userId: user.id,
          ...parsed.data,
        });
        showToast('Account added', 'success');
      }
      bumpDataVersion();
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save account.');
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = () => {
    if (!user || !id) return;
    Alert.alert(
      'Archive account?',
      'Existing transactions stay preserved in your ledger and reports.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Archive',
          style: 'destructive',
          onPress: async () => {
            await updateAccount({
              id,
              userId: user.id,
              name: name || 'Account',
              accountType,
              icon: ACCOUNT_TYPE_META[accountType].icon,
              color,
              isArchived: true,
            });
            bumpDataVersion();
            showToast('Account archived', 'info');
            router.back();
          },
        },
      ],
    );
  };

  return (
    <Screen scroll keyboardAvoiding contentContainerStyle={{ paddingBottom: 40 }}>
      <HeaderBar
        title={isEditing ? 'Edit account' : 'Add account'}
        subtitle="Never enter card numbers, PINs, or OTPs"
        onBack={() => router.back()}
      />

      {error ? (
        <Text style={[typography.caption, { color: colors.error, marginBottom: 10 }]}>{error}</Text>
      ) : null}

      <View style={{ gap: 16 }}>
        <InputField
          label="Account name"
          placeholder="e.g. HDFC Savings, Cash Wallet"
          value={name}
          onChangeText={setName}
        />

        <View>
          <Text style={[typography.label, { color: colors.textSecondary, marginBottom: 8 }]}>
            Account type
          </Text>
          <View style={styles.typeGrid}>
            {ACCOUNT_TYPES.map((type) => {
              const meta = ACCOUNT_TYPE_META[type];
              const active = accountType === type;
              return (
                <Pressable
                  key={type}
                  onPress={() => {
                    setAccountType(type);
                    if (!isEditing) setColor(meta.defaultColor);
                  }}
                  style={[
                    styles.typeCard,
                    {
                      backgroundColor: active ? colors.accentMuted : colors.surface,
                      borderColor: active ? colors.accent : colors.borderSubtle,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <Ionicons
                    name={meta.icon as keyof typeof Ionicons.glyphMap}
                    size={20}
                    color={active ? colors.accent : colors.textSecondary}
                  />
                  <Text style={[typography.caption, { color: active ? colors.accent : colors.textPrimary, marginTop: 6, fontWeight: '600' }]}>
                    {meta.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {!isEditing ? (
          <>
            <InputField
              label={accountType === 'credit_card' ? 'Opening balance (negative if owed)' : 'Opening balance'}
              placeholder="0"
              keyboardType="numbers-and-punctuation"
              value={openingStr}
              onChangeText={setOpeningStr}
              helperText="Recorded as a balanced opening equity journal entry."
            />
            <InputField
              label="Opening balance date (YYYY-MM-DD)"
              value={openingDate}
              onChangeText={setOpeningDate}
            />
          </>
        ) : null}

        <View>
          <Text style={[typography.label, { color: colors.textSecondary, marginBottom: 8 }]}>
            Color
          </Text>
          <View style={styles.swatches}>
            {ACCOUNT_COLOR_PALETTE.map((c) => (
              <Pressable
                key={c}
                onPress={() => setColor(c)}
                style={[
                  styles.swatch,
                  { backgroundColor: c, borderColor: color === c ? colors.textPrimary : 'transparent' },
                ]}
              />
            ))}
          </View>
        </View>

        <InputField
          label="Notes (optional)"
          placeholder="Optional personal note"
          value={notes}
          onChangeText={setNotes}
        />
      </View>

      <View style={{ marginTop: 26, gap: 10 }}>
        <Button title={isEditing ? 'Save changes' : 'Create account'} onPress={handleSave} loading={saving} />
        {isEditing ? (
          <Button title="Archive account" variant="danger" onPress={handleArchive} />
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  typeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  typeCard: {
    width: '48%',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderWidth: 1,
    alignItems: 'flex-start',
  },
  swatches: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  swatch: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2.5,
  },
});
