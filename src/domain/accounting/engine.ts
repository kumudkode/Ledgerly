import type {
  AccountType,
  AnnualSummary,
  CurrencyCode,
  FinancialAccount,
  LedgerEntry,
  LedgerPostingDraft,
  MonthlySummary,
  TransactionRecord,
  TransactionType,
} from '@/types/models';
import {
  MONTH_SHORT_LABELS,
  getDaysCountInPeriod,
  getPeriodKey,
} from '@/utils/dates';

/**
 * Ledger account namespace conventions for simplified double-entry accounting:
 *   acct:<accountId>        - Real financial asset/liability account (cash/bank/wallet/credit card)
 *   cat:<categoryId>        - Expense or Income category nominal account
 *   cat:uncategorized_exp   - Default expense account when no category assigned
 *   cat:uncategorized_inc   - Default income account when no category assigned
 *   equity:opening_balances - Counter-entry for initial opening balances
 *   equity:adjustments      - Counter-entry for manual balance adjustments
 */
export function ledgerAssetId(accountId: string): string {
  return `acct:${accountId}`;
}

export function ledgerExpenseId(categoryId: string | null): string {
  return categoryId ? `exp:${categoryId}` : 'exp:uncategorized';
}

export function ledgerIncomeId(categoryId: string | null): string {
  return categoryId ? `inc:${categoryId}` : 'inc:uncategorized';
}

export const LEDGER_EQUITY_OPENING = 'equity:opening_balances';
export const LEDGER_EQUITY_ADJUSTMENT = 'equity:adjustments';

export interface BuildPostingsInput {
  type: TransactionType;
  amountMinor: number; // positive integer minor units (except adjustments may use signed via metadata if needed)
  currency: CurrencyCode;
  accountId: string;
  destinationAccountId?: string | null;
  categoryId?: string | null;
  adjustmentDirection?: 'increase' | 'decrease';
}

/**
 * Builds balanced double-entry postings for every supported V1 financial operation.
 * Always guarantees: SUM(debit_minor) === SUM(credit_minor).
 *
 * Sign conventions:
 * - Asset accounts (cash, bank, wallet): Debit increases balance, Credit decreases balance.
 * - Credit card accounts: stored as a liability where spending Credits the card (making balance more negative/owed),
 *   and settling Debits the card (reducing liability back toward 0).
 *   That keeps total balance = SUM(debit - credit) consistent across all accounts!
 */
export function buildBalancedPostings(input: BuildPostingsInput): LedgerPostingDraft[] {
  const {
    type,
    amountMinor,
    currency,
    accountId,
    destinationAccountId,
    categoryId = null,
    adjustmentDirection = 'increase',
  } = input;

  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    throw new Error('Posting amount must be a positive integer in minor units.');
  }

  let postings: LedgerPostingDraft[];

  switch (type) {
    case 'expense':
    case 'credit_card_purchase':
      postings = [
        {
          ledgerAccountId: ledgerExpenseId(categoryId),
          debitMinor: amountMinor,
          creditMinor: 0,
          currency,
        },
        {
          ledgerAccountId: ledgerAssetId(accountId),
          debitMinor: 0,
          creditMinor: amountMinor,
          currency,
        },
      ];
      break;

    case 'income':
      postings = [
        {
          ledgerAccountId: ledgerAssetId(accountId),
          debitMinor: amountMinor,
          creditMinor: 0,
          currency,
        },
        {
          ledgerAccountId: ledgerIncomeId(categoryId),
          debitMinor: 0,
          creditMinor: amountMinor,
          currency,
        },
      ];
      break;

    case 'refund':
      // Refund reduces expense category and increases the receiving account.
      postings = [
        {
          ledgerAccountId: ledgerAssetId(accountId),
          debitMinor: amountMinor,
          creditMinor: 0,
          currency,
        },
        {
          ledgerAccountId: ledgerExpenseId(categoryId),
          debitMinor: 0,
          creditMinor: amountMinor,
          currency,
        },
      ];
      break;

    case 'transfer':
    case 'credit_card_settlement':
    case 'cash_withdrawal':
      if (!destinationAccountId || destinationAccountId === accountId) {
        throw new Error('Transfers require two distinct accounts.');
      }
      postings = [
        {
          ledgerAccountId: ledgerAssetId(destinationAccountId),
          debitMinor: amountMinor,
          creditMinor: 0,
          currency,
        },
        {
          ledgerAccountId: ledgerAssetId(accountId),
          debitMinor: 0,
          creditMinor: amountMinor,
          currency,
        },
      ];
      break;

    case 'opening_balance':
      postings =
        adjustmentDirection === 'decrease'
          ? [
              {
                ledgerAccountId: LEDGER_EQUITY_OPENING,
                debitMinor: amountMinor,
                creditMinor: 0,
                currency,
              },
              {
                ledgerAccountId: ledgerAssetId(accountId),
                debitMinor: 0,
                creditMinor: amountMinor,
                currency,
              },
            ]
          : [
              {
                ledgerAccountId: ledgerAssetId(accountId),
                debitMinor: amountMinor,
                creditMinor: 0,
                currency,
              },
              {
                ledgerAccountId: LEDGER_EQUITY_OPENING,
                debitMinor: 0,
                creditMinor: amountMinor,
                currency,
              },
            ];
      break;

    case 'balance_adjustment':
      postings =
        adjustmentDirection === 'decrease'
          ? [
              {
                ledgerAccountId: LEDGER_EQUITY_ADJUSTMENT,
                debitMinor: amountMinor,
                creditMinor: 0,
                currency,
              },
              {
                ledgerAccountId: ledgerAssetId(accountId),
                debitMinor: 0,
                creditMinor: amountMinor,
                currency,
              },
            ]
          : [
              {
                ledgerAccountId: ledgerAssetId(accountId),
                debitMinor: amountMinor,
                creditMinor: 0,
                currency,
              },
              {
                ledgerAccountId: LEDGER_EQUITY_ADJUSTMENT,
                debitMinor: 0,
                creditMinor: amountMinor,
                currency,
              },
            ];
      break;
  }

  assertBalancedPostings(postings);
  return postings;
}

/**
 * Reverses a list of ledger entries (used when voiding or revising a transaction).
 */
export function reversePostings(entries: Array<Pick<LedgerEntry, 'ledgerAccountId' | 'debitMinor' | 'creditMinor' | 'currency'>>): LedgerPostingDraft[] {
  const reversed = entries.map((e) => ({
    ledgerAccountId: e.ledgerAccountId,
    debitMinor: e.creditMinor,
    creditMinor: e.debitMinor,
    currency: e.currency,
  }));
  assertBalancedPostings(reversed);
  return reversed;
}

export function assertBalancedPostings(postings: LedgerPostingDraft[]): void {
  if (postings.length < 2) {
    throw new Error('A journal entry must contain at least two postings.');
  }
  const currency = postings[0]!.currency;
  let totalDebit = 0;
  let totalCredit = 0;
  for (const p of postings) {
    if (p.currency !== currency) {
      throw new Error('Cross-currency postings are not supported in V1.');
    }
    if (p.debitMinor < 0 || p.creditMinor < 0) {
      throw new Error('Posting values cannot be negative.');
    }
    totalDebit += p.debitMinor;
    totalCredit += p.creditMinor;
  }
  if (totalDebit !== totalCredit) {
    throw new Error(
      `Unbalanced journal entry: debits (${totalDebit}) do not equal credits (${totalCredit}).`,
    );
  }
}

/**
 * Computes account balances directly from canonical ledger entries.
 * Always yields exact deterministic balances matching accounting history.
 */
export function computeAccountBalancesFromLedger(
  accounts: FinancialAccount[],
  entries: LedgerEntry[],
): Map<string, { balanceMinor: number; inflowMinor: number; outflowMinor: number }> {
  const result = new Map<
    string,
    { balanceMinor: number; inflowMinor: number; outflowMinor: number }
  >();
  for (const acct of accounts) {
    result.set(acct.id, { balanceMinor: 0, inflowMinor: 0, outflowMinor: 0 });
  }

  for (const e of entries) {
    if (!e.ledgerAccountId.startsWith('acct:')) continue;
    const acctId = e.ledgerAccountId.slice(5);
    const current = result.get(acctId);
    if (!current) continue;
    current.balanceMinor += e.debitMinor - e.creditMinor;
    current.inflowMinor += e.debitMinor;
    current.outflowMinor += e.creditMinor;
  }

  return result;
}

export function isExpenseType(type: TransactionType): boolean {
  return type === 'expense' || type === 'credit_card_purchase';
}

export function isIncomeType(type: TransactionType): boolean {
  return type === 'income';
}

export function isRefundType(type: TransactionType): boolean {
  return type === 'refund';
}

export function isTransferType(type: TransactionType): boolean {
  return (
    type === 'transfer' ||
    type === 'credit_card_settlement' ||
    type === 'cash_withdrawal'
  );
}

/**
 * Computes net worth summary across accounts (assets minus credit card liabilities).
 * Since credit card balances are tracked as negative when owed, sum equals net worth directly.
 */
export function computeCombinedBalance(
  accountBalances: Array<{ accountType: AccountType; currentBalanceMinor: number }>,
): { totalAssetsMinor: number; totalLiabilitiesMinor: number; netWorthMinor: number } {
  let totalAssetsMinor = 0;
  let totalLiabilitiesMinor = 0;
  for (const a of accountBalances) {
    if (a.accountType === 'credit_card') {
      if (a.currentBalanceMinor < 0) {
        totalLiabilitiesMinor += Math.abs(a.currentBalanceMinor);
      } else {
        totalAssetsMinor += a.currentBalanceMinor;
      }
    } else {
      totalAssetsMinor += a.currentBalanceMinor;
    }
  }
  return {
    totalAssetsMinor,
    totalLiabilitiesMinor,
    netWorthMinor: totalAssetsMinor - totalLiabilitiesMinor,
  };
}

export interface CategoryMeta {
  id: string;
  name: string;
  icon: string;
  color: string;
}

/**
 * Builds canonical MonthlySummary strictly from confirmed transactions within the given YYYY-MM period.
 * Transfers, card settlements, cash withdrawals, opening balances, and voided entries
 * do NOT inflate spending or income totals. Refunds reduce spending.
 */
export function computeMonthlySummary(
  period: string,
  transactions: TransactionRecord[],
  categoryMap: Map<string, CategoryMeta>,
): MonthlySummary {
  const confirmed = transactions.filter(
    (tx) => tx.status === 'confirmed' && getPeriodKey(tx.transactionDate) === period,
  );

  let totalExpenseMinor = 0;
  let totalIncomeMinor = 0;

  const daysInMonth = getDaysCountInPeriod(period);
  const dailyMap = new Map<string, { expenseMinor: number; incomeMinor: number }>();
  for (let d = 1; d <= daysInMonth; d++) {
    const dateKey = `${period}-${String(d).padStart(2, '0')}`;
    dailyMap.set(dateKey, { expenseMinor: 0, incomeMinor: 0 });
  }

  const catTotals = new Map<string, { amountMinor: number; count: number }>();

  for (const tx of confirmed) {
    const dayBucket = dailyMap.get(tx.transactionDate);
    if (isExpenseType(tx.type)) {
      totalExpenseMinor += tx.amountMinor;
      if (dayBucket) dayBucket.expenseMinor += tx.amountMinor;
      const catKey = tx.categoryId ?? 'uncategorized';
      const entry = catTotals.get(catKey) ?? { amountMinor: 0, count: 0 };
      entry.amountMinor += tx.amountMinor;
      entry.count += 1;
      catTotals.set(catKey, entry);
    } else if (isRefundType(tx.type)) {
      totalExpenseMinor = Math.max(0, totalExpenseMinor - tx.amountMinor);
      if (dayBucket) dayBucket.expenseMinor = Math.max(0, dayBucket.expenseMinor - tx.amountMinor);
      const catKey = tx.categoryId ?? 'uncategorized';
      const entry = catTotals.get(catKey) ?? { amountMinor: 0, count: 0 };
      entry.amountMinor = Math.max(0, entry.amountMinor - tx.amountMinor);
      catTotals.set(catKey, entry);
    } else if (isIncomeType(tx.type)) {
      totalIncomeMinor += tx.amountMinor;
      if (dayBucket) dayBucket.incomeMinor += tx.amountMinor;
    }
  }

  const dailyTotals = Array.from(dailyMap.entries()).map(([date, vals]) => ({
    date,
    day: Number.parseInt(date.slice(8, 10), 10),
    expenseMinor: vals.expenseMinor,
    incomeMinor: vals.incomeMinor,
  }));

  let highestSpendingDay: { date: string; amountMinor: number } | null = null;
  for (const d of dailyTotals) {
    if (d.expenseMinor > 0 && (!highestSpendingDay || d.expenseMinor > highestSpendingDay.amountMinor)) {
      highestSpendingDay = { date: d.date, amountMinor: d.expenseMinor };
    }
  }

  const categoryTotals = Array.from(catTotals.entries())
    .filter(([, v]) => v.amountMinor > 0)
    .map(([catId, v]) => {
      const meta = categoryMap.get(catId);
      return {
        categoryId: catId,
        categoryName: meta?.name ?? 'Other',
        categoryIcon: meta?.icon ?? 'pricetag-outline',
        categoryColor: meta?.color ?? '#94A3B8',
        amountMinor: v.amountMinor,
        percentage: totalExpenseMinor > 0 ? (v.amountMinor / totalExpenseMinor) * 100 : 0,
        transactionCount: v.count,
      };
    })
    .sort((a, b) => b.amountMinor - a.amountMinor);

  const nonZeroDays = Math.max(1, dailyTotals.filter((d) => d.expenseMinor > 0).length);
  const averageDailyExpenseMinor = Math.round(totalExpenseMinor / nonZeroDays);

  return {
    period,
    totalExpenseMinor,
    totalIncomeMinor,
    netCashFlowMinor: totalIncomeMinor - totalExpenseMinor,
    transactionCount: confirmed.length,
    averageDailyExpenseMinor,
    highestSpendingDay,
    categoryTotals,
    dailyTotals,
  };
}

/**
 * Builds canonical AnnualSummary strictly from confirmed transactions within the given year.
 */
export function computeAnnualSummary(
  year: number,
  transactions: TransactionRecord[],
  categoryMap: Map<string, CategoryMeta>,
): AnnualSummary {
  const yearPrefix = `${year}-`;
  const confirmed = transactions.filter(
    (tx) => tx.status === 'confirmed' && tx.transactionDate.startsWith(yearPrefix),
  );

  const months = MONTH_SHORT_LABELS.map((label, idx) => ({
    period: `${year}-${String(idx + 1).padStart(2, '0')}`,
    monthIndex: idx,
    label,
    expenseMinor: 0,
    incomeMinor: 0,
    netMinor: 0,
  }));

  const catTotals = new Map<string, number>();

  for (const tx of confirmed) {
    const monthIdx = Number.parseInt(tx.transactionDate.slice(5, 7), 10) - 1;
    const bucket = months[monthIdx];
    if (!bucket) continue;

    if (isExpenseType(tx.type)) {
      bucket.expenseMinor += tx.amountMinor;
      const catKey = tx.categoryId ?? 'uncategorized';
      catTotals.set(catKey, (catTotals.get(catKey) ?? 0) + tx.amountMinor);
    } else if (isRefundType(tx.type)) {
      bucket.expenseMinor = Math.max(0, bucket.expenseMinor - tx.amountMinor);
      const catKey = tx.categoryId ?? 'uncategorized';
      catTotals.set(catKey, Math.max(0, (catTotals.get(catKey) ?? 0) - tx.amountMinor));
    } else if (isIncomeType(tx.type)) {
      bucket.incomeMinor += tx.amountMinor;
    }
  }

  let totalExpenseMinor = 0;
  let totalIncomeMinor = 0;
  let highestSpendingMonth: { period: string; label: string; amountMinor: number } | null = null;
  let activeMonths = 0;

  for (const m of months) {
    m.netMinor = m.incomeMinor - m.expenseMinor;
    totalExpenseMinor += m.expenseMinor;
    totalIncomeMinor += m.incomeMinor;
    if (m.expenseMinor > 0 || m.incomeMinor > 0) activeMonths += 1;
    if (
      m.expenseMinor > 0 &&
      (!highestSpendingMonth || m.expenseMinor > highestSpendingMonth.amountMinor)
    ) {
      highestSpendingMonth = { period: m.period, label: m.label, amountMinor: m.expenseMinor };
    }
  }

  const categoryTotals = Array.from(catTotals.entries())
    .filter(([, amt]) => amt > 0)
    .map(([catId, amountMinor]) => {
      const meta = categoryMap.get(catId);
      return {
        categoryId: catId,
        categoryName: meta?.name ?? 'Other',
        categoryColor: meta?.color ?? '#94A3B8',
        categoryIcon: meta?.icon ?? 'pricetag-outline',
        amountMinor,
        percentage: totalExpenseMinor > 0 ? (amountMinor / totalExpenseMinor) * 100 : 0,
      };
    })
    .sort((a, b) => b.amountMinor - a.amountMinor);

  return {
    year,
    totalExpenseMinor,
    totalIncomeMinor,
    netCashFlowMinor: totalIncomeMinor - totalExpenseMinor,
    averageMonthlyExpenseMinor:
      activeMonths > 0 ? Math.round(totalExpenseMinor / activeMonths) : 0,
    highestSpendingMonth,
    months,
    categoryTotals,
  };
}
