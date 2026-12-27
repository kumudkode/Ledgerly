import { openAccountDatabase } from '@/database/client';
import {
  clearFinancialDataForUser,
  createAccountWithOpeningBalance,
  createTransaction,
  ensureLocalUser,
  listCategories,
  recordDailyCheckin,
  setPreference,
  upsertBudget,
} from '@/database/repositories';
import { getCurrentPeriod, getDeviceTimezone, getLocalDateString, shiftPeriod } from '@/utils/dates';
import type { UserProfile } from '@/types/models';

export const DEMO_FIREBASE_UID = 'demo_sandbox_isolated_v1';
export const DEMO_DISPLAY_NAME = 'Demo Explorer';
export const DEMO_EMAIL = 'demo@sandbox.local';

function dateInPeriod(period: string, day: number): string {
  const safeDay = String(Math.max(1, Math.min(28, day))).padStart(2, '0');
  return `${period}-${safeDay}`;
}

async function seedDemoRecords(user: UserProfile): Promise<void> {
  const db = await openAccountDatabase(DEMO_FIREBASE_UID);
  const period = getCurrentPeriod(user.timezone);
  const prevPeriod = shiftPeriod(period, -1);
  const today = getLocalDateString(new Date(), user.timezone);
  const todayDay = Math.max(1, Math.min(28, Number.parseInt(today.slice(8, 10), 10) || 12));

  const bank = await createAccountWithOpeningBalance(
    {
      userId: user.id,
      name: 'Sample Bank',
      accountType: 'bank',
      currency: user.currency,
      openingBalanceMinor: 6_500_000, // ₹65,000
      openingDate: dateInPeriod(prevPeriod, 1),
      icon: 'business-outline',
      color: '#3B82F6',
      notes: 'Demo sandbox account',
    },
    db,
  );

  const cash = await createAccountWithOpeningBalance(
    {
      userId: user.id,
      name: 'Sample Cash',
      accountType: 'cash',
      currency: user.currency,
      openingBalanceMinor: 450_000, // ₹4,500
      openingDate: dateInPeriod(prevPeriod, 1),
      icon: 'cash-outline',
      color: '#267A60',
      notes: 'Demo sandbox wallet',
    },
    db,
  );

  const card = await createAccountWithOpeningBalance(
    {
      userId: user.id,
      name: 'Sample Card',
      accountType: 'credit_card',
      currency: user.currency,
      openingBalanceMinor: 0,
      openingDate: dateInPeriod(prevPeriod, 1),
      icon: 'card-outline',
      color: '#8B5CF6',
      notes: 'Demo credit card',
    },
    db,
  );

  const cats = await listCategories(user.id, false, db);
  const findCat = (namePart: string, type: 'expense' | 'income') =>
    cats.find((c) => c.transactionType === type && c.name.toLowerCase().includes(namePart.toLowerCase()))?.id ?? null;

  const food = findCat('food', 'expense');
  const groceries = findCat('grocer', 'expense');
  const transport = findCat('transport', 'expense');
  const shopping = findCat('shop', 'expense');
  const bills = findCat('bill', 'expense');
  const salary = findCat('salary', 'income');

  // Previous month entries for real MoM comparison
  await createTransaction({ userId: user.id, type: 'income', amountMinor: 5_800_000, currency: user.currency, accountId: bank.id, categoryId: salary, merchant: 'Monthly Salary (Demo)', transactionDate: dateInPeriod(prevPeriod, 1) }, db);
  await createTransaction({ userId: user.id, type: 'expense', amountMinor: 1_450_000, currency: user.currency, accountId: bank.id, categoryId: bills, merchant: 'Rent & Utilities (Demo)', transactionDate: dateInPeriod(prevPeriod, 3) }, db);
  await createTransaction({ userId: user.id, type: 'expense', amountMinor: 380_000, currency: user.currency, accountId: card.id, categoryId: groceries, merchant: 'Fresh Market (Demo)', transactionDate: dateInPeriod(prevPeriod, 9) }, db);
  await createTransaction({ userId: user.id, type: 'expense', amountMinor: 210_000, currency: user.currency, accountId: cash.id, categoryId: food, merchant: 'Neighborhood Cafe (Demo)', transactionDate: dateInPeriod(prevPeriod, 14) }, db);
  await createTransaction({ userId: user.id, type: 'expense', amountMinor: 165_000, currency: user.currency, accountId: bank.id, categoryId: transport, merchant: 'Metro Pass (Demo)', transactionDate: dateInPeriod(prevPeriod, 18) }, db);

  // Current month entries
  await createTransaction({ userId: user.id, type: 'income', amountMinor: 6_200_000, currency: user.currency, accountId: bank.id, categoryId: salary, merchant: 'Monthly Salary (Demo)', transactionDate: dateInPeriod(period, 1) }, db);
  await createTransaction({ userId: user.id, type: 'expense', amountMinor: 1_450_000, currency: user.currency, accountId: bank.id, categoryId: bills, merchant: 'Rent & Utilities (Demo)', transactionDate: dateInPeriod(period, Math.min(2, todayDay)) }, db);
  await createTransaction({ userId: user.id, type: 'expense', amountMinor: 325_000, currency: user.currency, accountId: bank.id, categoryId: groceries, merchant: 'Organic Basket (Demo)', transactionDate: dateInPeriod(period, Math.max(1, todayDay - 4)) }, db);
  await createTransaction({ userId: user.id, type: 'credit_card_purchase', amountMinor: 420_000, currency: user.currency, accountId: card.id, categoryId: shopping, merchant: 'Everyday Apparel (Demo)', transactionDate: dateInPeriod(period, Math.max(1, todayDay - 3)) }, db);
  await createTransaction({ userId: user.id, type: 'expense', amountMinor: 89_000, currency: user.currency, accountId: cash.id, categoryId: food, merchant: 'Coffee & Lunch (Demo)', transactionDate: dateInPeriod(period, Math.max(1, todayDay - 1)) }, db);
  await createTransaction({ userId: user.id, type: 'expense', amountMinor: 145_000, currency: user.currency, accountId: bank.id, categoryId: transport, merchant: 'Commute Pass (Demo)', transactionDate: today }, db);
  await createTransaction({ userId: user.id, type: 'transfer', amountMinor: 200_000, currency: user.currency, accountId: bank.id, destinationAccountId: cash.id, merchant: 'ATM Cash Withdrawal (Demo)', transactionDate: dateInPeriod(period, Math.max(1, todayDay - 2)) }, db);

  await upsertBudget(
    {
      userId: user.id,
      categoryId: null,
      period,
      amountMinor: 3_500_000, // ₹35,000
      alertThreshold: 0.8,
      isRecurring: true,
    },
    db,
  );

  // A couple of real check-ins inside the demo sandbox only
  const d1 = new Date(`${today}T12:00:00Z`);
  d1.setUTCDate(d1.getUTCDate() - 1);
  await recordDailyCheckin(user.id, 'reviewed', user.timezone, db);
  void d1;

  await setPreference(user.id, 'onboarding_completed', 'true', db);
}

/**
 * Opens an isolated SQLite sandbox database for Demo Mode.
 * Never reads, writes, or modifies any real user's database file.
 */
export async function enterDemoMode(): Promise<UserProfile> {
  const db = await openAccountDatabase(DEMO_FIREBASE_UID);
  const user = await ensureLocalUser(
    {
      firebaseUid: DEMO_FIREBASE_UID,
      displayName: DEMO_DISPLAY_NAME,
      email: DEMO_EMAIL,
      timezone: getDeviceTimezone(),
    },
    db,
  );

  const countRow = await db.getFirstAsync<{ cnt: number }>(
    'SELECT COUNT(*) as cnt FROM accounts WHERE user_id = ?',
    [user.id],
  );
  if ((countRow?.cnt ?? 0) === 0) {
    await seedDemoRecords(user);
  }
  return user;
}

export async function resetDemoModeData(user: UserProfile): Promise<void> {
  const db = await openAccountDatabase(DEMO_FIREBASE_UID);
  await clearFinancialDataForUser(user.id, db);
  await seedDemoRecords(user);
}
