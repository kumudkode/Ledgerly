import {
  createBudgetSchema,
  createTransactionSchema,
  recoveryPasswordSchema,
} from '@/domain/validation/schemas';

describe('validation schemas', () => {
  test('accepts valid expense transaction', () => {
    const res = createTransactionSchema.safeParse({
      type: 'expense',
      amountMinor: 45050,
      currency: 'INR',
      accountId: 'acct_1',
      categoryId: 'cat_1',
      merchant: 'Lunch',
      transactionDate: '2026-12-26',
    });
    expect(res.success).toBe(true);
  });

  test('rejects zero amount and self-transfers', () => {
    expect(
      createTransactionSchema.safeParse({
        type: 'expense',
        amountMinor: 0,
        currency: 'INR',
        accountId: 'acct_1',
        transactionDate: '2026-12-26',
      }).success,
    ).toBe(false);

    expect(
      createTransactionSchema.safeParse({
        type: 'transfer',
        amountMinor: 5000,
        currency: 'INR',
        accountId: 'acct_1',
        destinationAccountId: 'acct_1',
        transactionDate: '2026-12-26',
      }).success,
    ).toBe(false);
  });

  test('enforces budget thresholds and recovery password minimum length', () => {
    expect(
      createBudgetSchema.safeParse({
        categoryId: null,
        period: '2026-12',
        amountMinor: 2_000_000,
        alertThreshold: 0.8,
        isRecurring: true,
      }).success,
    ).toBe(true);

    expect(recoveryPasswordSchema.safeParse('short').success).toBe(false);
    expect(recoveryPasswordSchema.safeParse('StrongPass#2026').success).toBe(true);
  });
});
