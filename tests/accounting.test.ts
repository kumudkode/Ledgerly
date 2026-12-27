import {
  buildBalancedPostings,
  computeAccountBalancesFromLedger,
  computeAnnualSummary,
  computeCombinedBalance,
  computeMonthlySummary,
  reversePostings,
} from '@/domain/accounting/engine';
import type { FinancialAccount, LedgerEntry, TransactionRecord } from '@/types/models';

function sumDebits(entries: Array<{ debitMinor: number }>): number {
  return entries.reduce((acc, e) => acc + e.debitMinor, 0);
}
function sumCredits(entries: Array<{ creditMinor: number }>): number {
  return entries.reduce((acc, e) => acc + e.creditMinor, 0);
}

describe('double-entry accounting engine', () => {
  test('expense produces balanced debit expense / credit account postings', () => {
    const postings = buildBalancedPostings({
      type: 'expense',
      amountMinor: 45000,
      currency: 'INR',
      accountId: 'bank_1',
      categoryId: 'food',
    });
    expect(sumDebits(postings)).toBe(45000);
    expect(sumCredits(postings)).toBe(45000);
    expect(postings[0]).toMatchObject({ ledgerAccountId: 'exp:food', debitMinor: 45000, creditMinor: 0 });
    expect(postings[1]).toMatchObject({ ledgerAccountId: 'acct:bank_1', debitMinor: 0, creditMinor: 45000 });
  });

  test('income, refund, transfer, credit card purchase and settlement are always balanced', () => {
    const cases = [
      { type: 'income' as const, amountMinor: 5000000, currency: 'INR' as const, accountId: 'bank_1', categoryId: 'salary' },
      { type: 'refund' as const, amountMinor: 12000, currency: 'INR' as const, accountId: 'bank_1', categoryId: 'shopping' },
      { type: 'transfer' as const, amountMinor: 25000, currency: 'INR' as const, accountId: 'bank_1', destinationAccountId: 'cash_1' },
      { type: 'credit_card_purchase' as const, amountMinor: 89000, currency: 'INR' as const, accountId: 'cc_1', categoryId: 'bills' },
      { type: 'credit_card_settlement' as const, amountMinor: 89000, currency: 'INR' as const, accountId: 'bank_1', destinationAccountId: 'cc_1' },
      { type: 'cash_withdrawal' as const, amountMinor: 50000, currency: 'INR' as const, accountId: 'bank_1', destinationAccountId: 'cash_1' },
      { type: 'opening_balance' as const, amountMinor: 100000, currency: 'INR' as const, accountId: 'bank_1' },
      { type: 'balance_adjustment' as const, amountMinor: 5000, currency: 'INR' as const, accountId: 'cash_1', adjustmentDirection: 'decrease' as const },
    ];

    for (const c of cases) {
      const postings = buildBalancedPostings(c);
      expect(sumDebits(postings)).toBe(sumCredits(postings));
      expect(sumDebits(postings)).toBe(c.amountMinor);
    }
  });

  test('reversing postings zeroes out net effect on every account', () => {
    const orig = buildBalancedPostings({
      type: 'expense',
      amountMinor: 32500,
      currency: 'INR',
      accountId: 'bank_1',
      categoryId: 'food',
    });
    const rev = reversePostings(orig);
    const combined = [...orig, ...rev];
    expect(sumDebits(combined)).toBe(sumCredits(combined));
    const bankNet = combined
      .filter((p) => p.ledgerAccountId === 'acct:bank_1')
      .reduce((acc, p) => acc + p.debitMinor - p.creditMinor, 0);
    expect(bankNet).toBe(0);
  });

  test('rejects self-transfers and non-positive amounts', () => {
    expect(() =>
      buildBalancedPostings({
        type: 'transfer',
        amountMinor: 1000,
        currency: 'INR',
        accountId: 'bank_1',
        destinationAccountId: 'bank_1',
      }),
    ).toThrow();
    expect(() =>
      buildBalancedPostings({
        type: 'expense',
        amountMinor: 0,
        currency: 'INR',
        accountId: 'bank_1',
      }),
    ).toThrow();
  });

  test('credit card purchase increases liability and settlement clears it', () => {
    const accounts: FinancialAccount[] = [
      { id: 'bank_1', userId: 'u', name: 'Bank', accountType: 'bank', currency: 'INR', openingBalanceMinor: 0, openingDate: '2026-12-01', icon: '', color: '', notes: null, isArchived: false, createdAt: '', updatedAt: '' },
      { id: 'cc_1', userId: 'u', name: 'Card', accountType: 'credit_card', currency: 'INR', openingBalanceMinor: 0, openingDate: '2026-12-01', icon: '', color: '', notes: null, isArchived: false, createdAt: '', updatedAt: '' },
    ];

    const drafts = [
      ...buildBalancedPostings({ type: 'opening_balance', amountMinor: 100000, currency: 'INR', accountId: 'bank_1' }),
      ...buildBalancedPostings({ type: 'credit_card_purchase', amountMinor: 25000, currency: 'INR', accountId: 'cc_1', categoryId: 'food' }),
      ...buildBalancedPostings({ type: 'credit_card_settlement', amountMinor: 25000, currency: 'INR', accountId: 'bank_1', destinationAccountId: 'cc_1' }),
    ];

    const entries: LedgerEntry[] = drafts.map((d, i) => ({
      id: `e${i}`,
      journalEventId: 'je',
      ...d,
    }));

    const balances = computeAccountBalancesFromLedger(accounts, entries);
    expect(balances.get('bank_1')?.balanceMinor).toBe(75000);
    expect(balances.get('cc_1')?.balanceMinor).toBe(0);

    const net = computeCombinedBalance([
      { accountType: 'bank', currentBalanceMinor: 75000 },
      { accountType: 'credit_card', currentBalanceMinor: -10000 },
    ]);
    expect(net).toEqual({ totalAssetsMinor: 75000, totalLiabilitiesMinor: 10000, netWorthMinor: 65000 });
  });

  test('monthly and annual summaries exclude transfers and voided items and subtract refunds', () => {
    const txs: TransactionRecord[] = [
      { id: '1', userId: 'u', type: 'income', amountMinor: 100000, currency: 'INR', accountId: 'bank', destinationAccountId: null, categoryId: 'sal', merchant: 'Salary', notes: null, transactionDate: '2026-12-01', createdAt: '', updatedAt: '', revision: 1, status: 'confirmed' },
      { id: '2', userId: 'u', type: 'expense', amountMinor: 40000, currency: 'INR', accountId: 'bank', destinationAccountId: null, categoryId: 'food', merchant: 'Cafe', notes: null, transactionDate: '2026-12-05', createdAt: '', updatedAt: '', revision: 1, status: 'confirmed' },
      { id: '3', userId: 'u', type: 'refund', amountMinor: 10000, currency: 'INR', accountId: 'bank', destinationAccountId: null, categoryId: 'food', merchant: 'Cafe refund', notes: null, transactionDate: '2026-12-06', createdAt: '', updatedAt: '', revision: 1, status: 'confirmed' },
      { id: '4', userId: 'u', type: 'transfer', amountMinor: 50000, currency: 'INR', accountId: 'bank', destinationAccountId: 'cash', categoryId: null, merchant: 'Move', notes: null, transactionDate: '2026-12-07', createdAt: '', updatedAt: '', revision: 1, status: 'confirmed' },
      { id: '5', userId: 'u', type: 'expense', amountMinor: 99999, currency: 'INR', accountId: 'bank', destinationAccountId: null, categoryId: 'food', merchant: 'Voided', notes: null, transactionDate: '2026-12-08', createdAt: '', updatedAt: '', revision: 2, status: 'voided' },
      { id: '6', userId: 'u', type: 'expense', amountMinor: 20000, currency: 'INR', accountId: 'bank', destinationAccountId: null, categoryId: 'food', merchant: 'Nov meal', notes: null, transactionDate: '2026-11-15', createdAt: '', updatedAt: '', revision: 1, status: 'confirmed' },
    ];
    const catMap = new Map([['food', { id: 'food', name: 'Food', icon: 'restaurant-outline', color: '#F5A472' }]]);

    const dec = computeMonthlySummary('2026-12', txs, catMap);
    expect(dec.totalIncomeMinor).toBe(100000);
    expect(dec.totalExpenseMinor).toBe(30000);
    expect(dec.netCashFlowMinor).toBe(70000);
    expect(dec.highestSpendingDay).toEqual({ date: '2026-12-05', amountMinor: 40000 });

    const annual = computeAnnualSummary(2026, txs, catMap);
    expect(annual.totalExpenseMinor).toBe(50000);
    expect(annual.totalIncomeMinor).toBe(100000);
    expect(annual.highestSpendingMonth?.label).toBe('Dec');
  });
});
