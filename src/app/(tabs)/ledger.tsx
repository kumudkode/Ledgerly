import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import {
  Card,
  EmptyState,
  HeaderBar,
  InputField,
  PeriodSelector,
  Screen,
  TransactionRow,
} from '@/components';
import { useAppStore } from '@/store/appStore';
import { useToastStore } from '@/store/toastStore';
import {
  getMonthlySummary,
  listAccounts,
  listCategories,
  queryTransactions,
  recordLedgerReviewAction,
} from '@/database/repositories';
import { formatDayHeading, shiftPeriod } from '@/utils/dates';
import { formatMoney } from '@/utils/money';
import type {
  AccountWithBalance,
  Category,
  EnrichedTransaction,
  MonthlySummary,
} from '@/types/models';

type TypeFilter = 'all' | 'expense' | 'income' | 'transfer';
type SortOption = 'newest' | 'oldest' | 'highest' | 'lowest';

interface DaySection {
  title: string;
  date: string;
  netExpenseMinor: number;
  data: EnrichedTransaction[];
}

export default function MonthlyLedgerScreen() {
  const { colors, typography, radii } = useTheme();
  const user = useAppStore((s) => s.user);
  const selectedPeriod = useAppStore((s) => s.selectedPeriod);
  const setSelectedPeriod = useAppStore((s) => s.setSelectedPeriod);
  const dataVersion = useAppStore((s) => s.dataVersion);
  const privacyMaskAmounts = useAppStore((s) => s.privacyMaskAmounts);
  const showToast = useToastStore((s) => s.show);

  const [transactions, setTransactions] = useState<EnrichedTransaction[]>([]);
  const [summary, setSummary] = useState<MonthlySummary | null>(null);
  const [accounts, setAccounts] = useState<AccountWithBalance[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [accountFilter, setAccountFilter] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [sort, setSort] = useState<SortOption>('newest');
  const [showFilters, setShowFilters] = useState(false);

  const currency = user?.currency ?? 'INR';

  useEffect(() => {
    let active = true;
    if (!user) return;
    Promise.all([
      queryTransactions(user.id, {
        period: selectedPeriod,
        typeFilter,
        accountId: accountFilter ?? undefined,
        categoryId: categoryFilter ?? undefined,
        search,
        sort,
      }),
      getMonthlySummary(user.id, selectedPeriod),
      listAccounts(user.id, true),
      listCategories(user.id, true),
    ]).then(([txs, sum, accts, cats]) => {
      if (!active) return;
      setTransactions(txs);
      setSummary(sum);
      setAccounts(accts);
      setCategories(cats);
    });
    return () => {
      active = false;
    };
  }, [user, selectedPeriod, typeFilter, accountFilter, categoryFilter, search, sort, dataVersion]);

  // Visiting the ledger counts as a real spending review mission action (deduped once/day)
  useEffect(() => {
    if (!user) return;
    recordLedgerReviewAction(user.id, 'spending_review', user.timezone)
      .then((xp) => {
        if (xp > 0) showToast(`Daily ledger reviewed · +${xp} XP`, 'success');
      })
      .catch(() => undefined);
  }, [user, showToast]);

  const sections = useMemo<DaySection[]>(() => {
    if (sort === 'highest' || sort === 'lowest') {
      return transactions.length
        ? [
            {
              title: sort === 'highest' ? 'Highest to lowest' : 'Lowest to highest',
              date: selectedPeriod,
              netExpenseMinor: summary?.totalExpenseMinor ?? 0,
              data: transactions,
            },
          ]
        : [];
    }
    const groups = new Map<string, EnrichedTransaction[]>();
    for (const tx of transactions) {
      const list = groups.get(tx.transactionDate) ?? [];
      list.push(tx);
      groups.set(tx.transactionDate, list);
    }
    return Array.from(groups.entries()).map(([date, data]) => {
      let dayExpense = 0;
      for (const t of data) {
        if (t.type === 'expense' || t.type === 'credit_card_purchase') dayExpense += t.amountMinor;
        else if (t.type === 'refund') dayExpense = Math.max(0, dayExpense - t.amountMinor);
      }
      return {
        title: formatDayHeading(date),
        date,
        netExpenseMinor: dayExpense,
        data,
      };
    });
  }, [transactions, sort, selectedPeriod, summary]);

  const activeFilterCount =
    (typeFilter !== 'all' ? 1 : 0) + (accountFilter ? 1 : 0) + (categoryFilter ? 1 : 0);

  return (
    <Screen edges={['top', 'left', 'right']}>
      <HeaderBar
        title="Ledger"
        right={
          <Pressable
            onPress={() => setShowFilters((s) => !s)}
            style={[
              styles.filterBtn,
              {
                backgroundColor: activeFilterCount > 0 ? colors.accentMuted : colors.surface,
                borderColor: activeFilterCount > 0 ? colors.accent : colors.borderSubtle,
                borderRadius: radii.md,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Show filters"
            hitSlop={8}
          >
            <Ionicons
              name="options-outline"
              size={18}
              color={activeFilterCount > 0 ? colors.accent : colors.textPrimary}
            />
            {activeFilterCount > 0 ? (
              <Text
                style={[
                  typography.caption,
                  { color: colors.accent, marginLeft: 4, fontWeight: '700' },
                ]}
              >
                {activeFilterCount}
              </Text>
            ) : null}
          </Pressable>
        }
      />

      <View style={styles.periodBar}>
        <PeriodSelector
          period={selectedPeriod}
          onPrev={() => setSelectedPeriod(shiftPeriod(selectedPeriod, -1))}
          onNext={() => setSelectedPeriod(shiftPeriod(selectedPeriod, 1))}
        />
        <View style={styles.totalsMini}>
          <Text style={[typography.caption, { color: colors.income }]}>
            +{formatMoney(summary?.totalIncomeMinor ?? 0, { currency, compact: true, masked: privacyMaskAmounts })}
          </Text>
          <Text style={[typography.caption, { color: colors.expense }]}>
            −{formatMoney(summary?.totalExpenseMinor ?? 0, { currency, compact: true, masked: privacyMaskAmounts })}
          </Text>
        </View>
      </View>

      <View style={{ marginTop: 12 }}>
        <InputField
          placeholder="Search merchant, category, or note..."
          value={search}
          onChangeText={setSearch}
          leftAdornment={<Ionicons name="search-outline" size={18} color={colors.textTertiary} />}
          rightAdornment={
            search ? (
              <Pressable onPress={() => setSearch('')}>
                <Ionicons name="close-circle" size={18} color={colors.textTertiary} />
              </Pressable>
            ) : undefined
          }
        />
      </View>

      {/* Type quick chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsScroll}
        contentContainerStyle={{ gap: 8, paddingVertical: 10 }}
      >
        {(['all', 'expense', 'income', 'transfer'] as TypeFilter[]).map((tf) => {
          const active = typeFilter === tf;
          return (
            <Pressable
              key={tf}
              onPress={() => setTypeFilter(tf)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? colors.accent : colors.surface,
                  borderColor: active ? colors.accent : colors.borderSubtle,
                  borderRadius: radii.pill,
                },
              ]}
            >
              <Text
                style={[
                  typography.caption,
                  {
                    color: active ? colors.accentText : colors.textSecondary,
                    textTransform: 'capitalize',
                    fontWeight: '600',
                  },
                ]}
              >
                {tf}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {showFilters ? (
        <Card style={{ marginBottom: 12, padding: 12 }}>
          <Text style={[typography.overline, { color: colors.textTertiary, marginBottom: 6 }]}>
            Sort by
          </Text>
          <View style={styles.filterWrap}>
            {(['newest', 'oldest', 'highest', 'lowest'] as SortOption[]).map((sOpt) => (
              <Pressable
                key={sOpt}
                onPress={() => setSort(sOpt)}
                style={[
                  styles.miniChip,
                  {
                    backgroundColor: sort === sOpt ? colors.accentMuted : colors.surfaceElevated,
                    borderColor: sort === sOpt ? colors.accent : 'transparent',
                  },
                ]}
              >
                <Text style={[typography.caption, { color: sort === sOpt ? colors.accent : colors.textSecondary, textTransform: 'capitalize' }]}>
                  {sOpt}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={[typography.overline, { color: colors.textTertiary, marginTop: 12, marginBottom: 6 }]}>
            Account
          </Text>
          <View style={styles.filterWrap}>
            <Pressable
              onPress={() => setAccountFilter(null)}
              style={[
                styles.miniChip,
                { backgroundColor: !accountFilter ? colors.accentMuted : colors.surfaceElevated },
              ]}
            >
              <Text style={[typography.caption, { color: !accountFilter ? colors.accent : colors.textSecondary }]}>
                All
              </Text>
            </Pressable>
            {accounts.map((a) => (
              <Pressable
                key={a.id}
                onPress={() => setAccountFilter(accountFilter === a.id ? null : a.id)}
                style={[
                  styles.miniChip,
                  { backgroundColor: accountFilter === a.id ? colors.accentMuted : colors.surfaceElevated },
                ]}
              >
                <Text style={[typography.caption, { color: accountFilter === a.id ? colors.accent : colors.textSecondary }]}>
                  {a.name}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={[typography.overline, { color: colors.textTertiary, marginTop: 12, marginBottom: 6 }]}>
            Category
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            <Pressable
              onPress={() => setCategoryFilter(null)}
              style={[
                styles.miniChip,
                { backgroundColor: !categoryFilter ? colors.accentMuted : colors.surfaceElevated },
              ]}
            >
              <Text style={[typography.caption, { color: !categoryFilter ? colors.accent : colors.textSecondary }]}>
                All
              </Text>
            </Pressable>
            {categories.map((c) => (
              <Pressable
                key={c.id}
                onPress={() => setCategoryFilter(categoryFilter === c.id ? null : c.id)}
                style={[
                  styles.miniChip,
                  { backgroundColor: categoryFilter === c.id ? colors.accentMuted : colors.surfaceElevated },
                ]}
              >
                <Text style={[typography.caption, { color: categoryFilter === c.id ? colors.accent : colors.textSecondary }]}>
                  {c.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </Card>
      ) : null}

      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 40 }}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <View style={[styles.sectionHeader, { backgroundColor: colors.background }]}>
            <Text style={[typography.label, { color: colors.textSecondary }]}>
              {section.title}
            </Text>
            {section.netExpenseMinor > 0 ? (
              <Text style={[typography.caption, { color: colors.textTertiary }]}>
                Spent {formatMoney(section.netExpenseMinor, { currency, compact: true, masked: privacyMaskAmounts })}
              </Text>
            ) : null}
          </View>
        )}
        renderItem={({ item, index, section }) => (
          <View
            style={{
              backgroundColor: colors.surface,
              paddingHorizontal: 14,
              borderTopLeftRadius: index === 0 ? radii.lg : 0,
              borderTopRightRadius: index === 0 ? radii.lg : 0,
              borderBottomLeftRadius: index === section.data.length - 1 ? radii.lg : 0,
              borderBottomRightRadius: index === section.data.length - 1 ? radii.lg : 0,
              borderLeftWidth: 1,
              borderRightWidth: 1,
              borderTopWidth: index === 0 ? 1 : 0,
              borderBottomWidth: index === section.data.length - 1 ? 1 : 0,
              borderColor: colors.borderSubtle,
            }}
          >
            <TransactionRow
              item={item}
              hideBorder={index === section.data.length - 1}
              showDate={sort === 'highest' || sort === 'lowest'}
              masked={privacyMaskAmounts}
              onPress={() => router.push(`/transaction/${item.id}`)}
            />
          </View>
        )}
        ListEmptyComponent={
          <EmptyState
            icon="journal-outline"
            title="No records for this month"
            description="Each month stays isolated so your financial journal stays crystal clear."
            actionTitle="Add transaction"
            onAction={() => router.push('/transaction/add')}
          />
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 44,
    borderWidth: 1,
  },
  periodBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalsMini: {
    alignItems: 'flex-end',
    gap: 2,
  },
  chipsScroll: {
    flexGrow: 0,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderWidth: 1,
  },
  filterWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  miniChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 14,
    paddingBottom: 6,
    paddingHorizontal: 4,
  },
});
