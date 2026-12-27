import { z } from 'zod';

export const currencySchema = z.enum(['INR', 'USD', 'EUR', 'GBP']);

export const accountTypeSchema = z.enum(['cash', 'bank', 'credit_card', 'wallet']);

export const transactionTypeSchema = z.enum([
  'expense',
  'income',
  'transfer',
  'credit_card_purchase',
  'credit_card_settlement',
  'cash_withdrawal',
  'refund',
  'opening_balance',
  'balance_adjustment',
]);

export const localDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format');

export const periodSchema = z
  .string()
  .regex(/^\d{4}-\d{2}$/, 'Use YYYY-MM period format');

export const createAccountSchema = z.object({
  name: z.string().trim().min(1, 'Enter an account name').max(48, 'Keep name under 48 characters'),
  accountType: accountTypeSchema,
  currency: currencySchema.default('INR'),
  openingBalanceMinor: z.number().int().safe(),
  openingDate: localDateSchema,
  icon: z.string().min(1),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Invalid color'),
  notes: z.string().max(240).nullable().optional(),
});

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, 'Enter a category name').max(32, 'Keep name under 32 characters'),
  transactionType: z.enum(['expense', 'income']),
  icon: z.string().min(1),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Invalid color'),
});

export const createTransactionSchema = z
  .object({
    type: transactionTypeSchema,
    amountMinor: z
      .number()
      .int()
      .positive('Amount must be greater than zero')
      .max(99_999_999_900, 'Amount exceeds supported limit'),
    currency: currencySchema.default('INR'),
    accountId: z.string().min(1, 'Select an account'),
    destinationAccountId: z.string().nullable().optional(),
    categoryId: z.string().nullable().optional(),
    merchant: z.string().trim().max(80, 'Keep description under 80 characters').default(''),
    notes: z.string().trim().max(400).nullable().optional(),
    transactionDate: localDateSchema,
  })
  .superRefine((val, ctx) => {
    const needsDestination =
      val.type === 'transfer' ||
      val.type === 'credit_card_settlement' ||
      val.type === 'cash_withdrawal';

    if (needsDestination) {
      if (!val.destinationAccountId) {
        ctx.addIssue({
          code: 'custom',
          path: ['destinationAccountId'],
          message: 'Select a destination account',
        });
      } else if (val.destinationAccountId === val.accountId) {
        ctx.addIssue({
          code: 'custom',
          path: ['destinationAccountId'],
          message: 'Choose a different destination account',
        });
      }
    }
  });

export const createBudgetSchema = z.object({
  categoryId: z.string().nullable(),
  period: periodSchema,
  amountMinor: z
    .number()
    .int()
    .positive('Budget amount must be greater than zero')
    .max(99_999_999_900, 'Budget exceeds supported limit'),
  alertThreshold: z.number().min(0.5).max(1.0).default(0.8),
  isRecurring: z.boolean().default(true),
});

export const recoveryPasswordSchema = z
  .string()
  .min(8, 'Use at least 8 characters for your recovery password')
  .max(128, 'Password is too long');

export const profileOnboardingSchema = z.object({
  displayName: z.string().trim().min(1, 'Enter your display name').max(40),
  currency: currencySchema,
  timezone: z.string().min(1),
  monthlyBudgetMinor: z.number().int().nonnegative().nullable(),
  themePreference: z.enum(['system', 'dark', 'light']),
  remindersEnabled: z.boolean(),
});
