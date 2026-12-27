import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/theme';
import { Button, Card, HeaderBar, InputField, Screen } from '@/components';
import { useAppStore } from '@/store/appStore';
import { useToastStore } from '@/store/toastStore';
import { deleteBudget, listCategories, upsertBudget } from '@/database/repositories';
import { createBudgetSchema } from '@/domain/validation/schemas';
import { minorToInputString, parseAmountToMinor } from '@/utils/money';
import type { Category } from '@/types/models';

export default function EditBudgetScreen() {
  const params = useLocalSearchParams<{
    id?: string;
    categoryId?: string;
    amount?: string;
    threshold?: string;
    recurring?: string;
  }>();

  const { colors, typography, radii } = useTheme();
  const user = useAppStore((s) => s.user);
  const selectedPeriod = useAppStore((s) => s.selectedPeriod);
  const bumpDataVersion = useAppStore((s) => s.bumpDataVersion);
  const showToast = useToastStore((s) => s.show);

  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState<string | null>(
    params.categoryId ? params.categoryId : null,
  );
  const [amountStr, setAmountStr] = useState(
    params.amount ? minorToInputString(Number.parseInt(params.amount, 10) || 0) : '',
  );
  const [thresholdPct, setThresholdPct] = useState(
    params.threshold ? Math.round((Number.parseFloat(params.threshold) || 0.8) * 100) : 80,
  );
  const [isRecurring, setIsRecurring] = useState(params.recurring !== '0');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    listCategories(user.id).then((rows) => {
      setCategories(rows.filter((c) => c.transactionType === 'expense'));
    });
  }, [user]);

  const handleSave = async () => {
    if (!user) return;
    setError(null);
    const amountMinor = parseAmountToMinor(amountStr);
    if (!amountMinor || amountMinor <= 0) {
      setError('Enter a valid positive budget amount.');
      return;
    }

    const parsed = createBudgetSchema.safeParse({
      categoryId,
      period: selectedPeriod,
      amountMinor,
      alertThreshold: thresholdPct / 100,
      isRecurring,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid budget configuration.');
      return;
    }

    setSaving(true);
    try {
      await upsertBudget({
        id: params.id,
        userId: user.id,
        ...parsed.data,
      });
      bumpDataVersion();
      showToast('Budget saved', 'success');
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save budget.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!user || !params.id) return;
    Alert.alert('Remove budget?', 'Your transactions will remain untouched.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await deleteBudget(user.id, params.id!);
          bumpDataVersion();
          showToast('Budget removed', 'info');
          router.back();
        },
      },
    ]);
  };

  return (
    <Screen scroll keyboardAvoiding contentContainerStyle={{ paddingBottom: 40 }}>
      <HeaderBar
        title={params.id ? 'Edit budget' : 'Create budget'}
        subtitle={`Period: ${selectedPeriod}`}
        onBack={() => router.back()}
      />

      {error ? (
        <Text style={[typography.caption, { color: colors.error, marginBottom: 10 }]}>{error}</Text>
      ) : null}

      <View style={{ gap: 16 }}>
        <InputField
          label="Monthly budget amount"
          placeholder="e.g. 15,000"
          keyboardType="decimal-pad"
          value={amountStr}
          onChangeText={setAmountStr}
        />

        <View>
          <Text style={[typography.label, { color: colors.textSecondary, marginBottom: 8 }]}>
            Applies to
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            <Pressable
              onPress={() => setCategoryId(null)}
              style={[
                styles.chip,
                {
                  backgroundColor: categoryId === null ? colors.accentMuted : colors.surface,
                  borderColor: categoryId === null ? colors.accent : colors.borderSubtle,
                  borderRadius: radii.md,
                },
              ]}
            >
              <Text style={[typography.caption, { color: categoryId === null ? colors.accent : colors.textPrimary }]}>
                Overall monthly
              </Text>
            </Pressable>
            {categories.map((c) => {
              const active = categoryId === c.id;
              return (
                <Pressable
                  key={c.id}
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

        <View>
          <Text style={[typography.label, { color: colors.textSecondary, marginBottom: 8 }]}>
            Alert threshold ({thresholdPct}%)
          </Text>
          <View style={styles.threshRow}>
            {[70, 80, 90, 100].map((pct) => {
              const active = thresholdPct === pct;
              return (
                <Pressable
                  key={pct}
                  onPress={() => setThresholdPct(pct)}
                  style={[
                    styles.threshBtn,
                    {
                      backgroundColor: active ? colors.accentMuted : colors.surface,
                      borderColor: active ? colors.accent : colors.borderSubtle,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <Text style={[typography.label, { color: active ? colors.accent : colors.textSecondary }]}>
                    {pct}%
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Card>
          <View style={styles.switchRow}>
            <View style={{ flex: 1, marginRight: 12 }}>
              <Text style={[typography.cardTitle, { color: colors.textPrimary }]}>
                Repeat monthly
              </Text>
              <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
                Carry this target into future months automatically
              </Text>
            </View>
            <Switch
              value={isRecurring}
              onValueChange={setIsRecurring}
              trackColor={{ false: colors.surfaceElevated, true: colors.accent }}
            />
          </View>
        </Card>
      </View>

      <View style={{ marginTop: 24, gap: 10 }}>
        <Button title="Save budget" onPress={handleSave} loading={saving} />
        {params.id ? (
          <Button title="Remove budget" variant="danger" onPress={handleDelete} />
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderWidth: 1,
  },
  threshRow: {
    flexDirection: 'row',
    gap: 8,
  },
  threshBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderWidth: 1,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
