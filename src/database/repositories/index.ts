import type { SQLiteDatabase } from 'expo-sqlite';
import { getActiveDatabase, runAtomicWrite } from '../client';
import { CURRENT_SCHEMA_VERSION } from '../migrations';
import {
  buildBalancedPostings,
  computeAccountBalancesFromLedger,
  computeAnnualSummary,
  computeMonthlySummary,
  isExpenseType,
  isRefundType,
  reversePostings,
} from '@/domain/accounting/engine';
import { DEFAULT_CATEGORIES, createCategoryMap } from '@/domain/accounting/defaults';
import {
  ACHIEVEMENTS,
  MISSIONS,
  XP_REWARDS,
  buildXpSourceId,
  computeLevelInfo,
  computeStreaks,
} from '@/domain/gamification/engine';
import type {
  AccountType,
  AccountWithBalance,
  AnnualSummary,
  BackupHistoryItem,
  Budget,
  BudgetProgress,
  Category,
  CurrencyCode,
  DailyCheckin,
  EnrichedTransaction,
  FinancialAccount,
  JourneySnapshot,
  LedgerEntry,
  MonthlySummary,
  ThemePreference,
  TransactionRecord,
  TransactionStatus,
  TransactionType,
  UserProfile,
} from '@/types/models';
import { generateId, nowIso } from '@/utils/ids';
import { getLocalDateString, getPeriodKey, getWeekDateRange, getWeekPeriodKey } from '@/utils/dates';

// ── Row mappers ─────────────────────────────────────────────────────────────

interface UserRow {
  id: string;
  firebase_uid: string;
  display_name: string;
  email: string;
  currency: string;
  timezone: string;
  created_at: string;
}

interface AccountRow {
  id: string;
  user_id: string;
  name: string;
  account_type: string;
  currency: string;
  opening_balance_minor: number;
  opening_date: string;
  icon: string;
  color: string;
  notes: string | null;
  is_archived: number;
  created_at: string;
  updated_at: string;
}

interface CategoryRow {
  id: string;
  user_id: string;
  name: string;
  transaction_type: string;
  icon: string;
  color: string;
  is_archived: number;
}

interface TransactionRow {
  id: string;
  user_id: string;
  type: string;
  amount_minor: number;
  currency: string;
  account_id: string;
  destination_account_id: string | null;
  category_id: string | null;
  merchant: string;
  notes: string | null;
  transaction_date: string;
  created_at: string;
  updated_at: string;
  revision: number;
  status: string;
}

interface EnrichedTxRow extends TransactionRow {
  account_name: string | null;
  account_color: string | null;
  dest_account_name: string | null;
  category_name: string | null;
  category_icon: string | null;
  category_color: string | null;
}

interface LedgerEntryRow {
  id: string;
  journal_event_id: string;
  ledger_account_id: string;
  debit_minor: number;
  credit_minor: number;
  currency: string;
}

interface BudgetRow {
  id: string;
  user_id: string;
  category_id: string | null;
  period: string;
  amount_minor: number;
  alert_threshold: number;
  is_recurring: number;
  is_active: number;
}

interface BackupHistoryRow {
  id: string;
  user_id: string;
  backup_id: string;
  schema_version: number;
  created_at: string;
  status: string;
  provider: string;
  remote_file_id: string | null;
  size_bytes: number;
  error_message: string | null;
}

function mapUser(r: UserRow): UserProfile {
  return {
    id: r.id,
    firebaseUid: r.firebase_uid,
    displayName: r.display_name,
    email: r.email,
    currency: r.currency as CurrencyCode,
    timezone: r.timezone,
    createdAt: r.created_at,
  };
}

function mapAccount(r: AccountRow): FinancialAccount {
  return {
    id: r.id,
    userId: r.user_id,
    name: r.name,
    accountType: r.account_type as AccountType,
    currency: r.currency as CurrencyCode,
    openingBalanceMinor: r.opening_balance_minor,
    openingDate: r.opening_date,
    icon: r.icon,
    color: r.color,
    notes: r.notes,
    isArchived: Boolean(r.is_archived),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapCategory(r: CategoryRow): Category {
  return {
    id: r.id,
    userId: r.user_id,
    name: r.name,
    transactionType: r.transaction_type as 'expense' | 'income',
    icon: r.icon,
    color: r.color,
    isArchived: Boolean(r.is_archived),
  };
}

function mapTransaction(r: TransactionRow): TransactionRecord {
  return {
    id: r.id,
    userId: r.user_id,
    type: r.type as TransactionType,
    amountMinor: r.amount_minor,
    currency: r.currency as CurrencyCode,
    accountId: r.account_id,
    destinationAccountId: r.destination_account_id,
    categoryId: r.category_id,
    merchant: r.merchant,
    notes: r.notes,
    transactionDate: r.transaction_date,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    revision: r.revision,
    status: r.status as TransactionStatus,
  };
}

function mapEnrichedTx(r: EnrichedTxRow): EnrichedTransaction {
  return {
    ...mapTransaction(r),
    accountName: r.account_name ?? 'Account',
    accountColor: r.account_color ?? '#64748B',
    destinationAccountName: r.dest_account_name,
    categoryName: r.category_name,
    categoryIcon: r.category_icon,
    categoryColor: r.category_color,
  };
}

function mapLedgerEntry(r: LedgerEntryRow): LedgerEntry {
  return {
    id: r.id,
    journalEventId: r.journal_event_id,
    ledgerAccountId: r.ledger_account_id,
    debitMinor: r.debit_minor,
    creditMinor: r.credit_minor,
    currency: r.currency as CurrencyCode,
  };
}

function mapBudget(r: BudgetRow): Budget {
  return {
    id: r.id,
    userId: r.user_id,
    categoryId: r.category_id,
    period: r.period,
    amountMinor: r.amount_minor,
    alertThreshold: r.alert_threshold,
    isRecurring: Boolean(r.is_recurring),
    isActive: Boolean(r.is_active),
  };
}

function mapBackupRow(r: BackupHistoryRow): BackupHistoryItem {
  return {
    id: r.id,
    userId: r.user_id,
    backupId: r.backup_id,
    schemaVersion: r.schema_version,
    createdAt: r.created_at,
    status: r.status as BackupHistoryItem['status'],
    provider: r.provider as BackupHistoryItem['provider'],
    remoteFileId: r.remote_file_id,
    sizeBytes: r.size_bytes,
    errorMessage: r.error_message,
  };
}

// ── Users & Preferences ─────────────────────────────────────────────────────

export async function ensureLocalUser(
  params: {
    firebaseUid: string;
    displayName: string;
    email: string;
    currency?: CurrencyCode;
    timezone?: string;
  },
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<UserProfile> {
  const existing = await db.getFirstAsync<UserRow>(
    'SELECT * FROM users WHERE firebase_uid = ?',
    [params.firebaseUid],
  );
  if (existing) {
    return mapUser(existing);
  }

  const userId = generateId('usr');
  const createdAt = nowIso();
  const currency = params.currency ?? 'INR';
  const timezone = params.timezone ?? 'Asia/Kolkata';

  await runAtomicWrite(db, async (txn) => {
    await txn.runAsync(
      'INSERT INTO users (id, firebase_uid, display_name, email, currency, timezone, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [userId, params.firebaseUid, params.displayName, params.email, currency, timezone, createdAt],
    );

    // Seed default categories once for the new user
    for (const cat of DEFAULT_CATEGORIES) {
      await txn.runAsync(
        'INSERT INTO categories (id, user_id, name, transaction_type, icon, color, is_archived) VALUES (?, ?, ?, ?, ?, ?, 0)',
        [generateId('cat'), userId, cat.name, cat.transactionType, cat.icon, cat.color],
      );
    }
  });

  return {
    id: userId,
    firebaseUid: params.firebaseUid,
    displayName: params.displayName,
    email: params.email,
    currency,
    timezone,
    createdAt,
  };
}

export async function updateUserProfile(
  userId: string,
  updates: { displayName?: string; currency?: CurrencyCode; timezone?: string },
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<UserProfile> {
  const current = await db.getFirstAsync<UserRow>('SELECT * FROM users WHERE id = ?', [userId]);
  if (!current) throw new Error('User profile not found.');

  const displayName = updates.displayName ?? current.display_name;
  const currency = updates.currency ?? (current.currency as CurrencyCode);
  const timezone = updates.timezone ?? current.timezone;

  await db.runAsync(
    'UPDATE users SET display_name = ?, currency = ?, timezone = ? WHERE id = ?',
    [displayName, currency, timezone, userId],
  );

  return {
    ...mapUser(current),
    displayName,
    currency,
    timezone,
  };
}

export async function getPreference(
  userId: string,
  key: string,
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<string | null> {
  const row = await db.getFirstAsync<{ preference_value: string }>(
    'SELECT preference_value FROM preferences WHERE user_id = ? AND preference_key = ?',
    [userId, key],
  );
  return row?.preference_value ?? null;
}

export async function setPreference(
  userId: string,
  key: string,
  value: string,
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<void> {
  await db.runAsync(
    `INSERT INTO preferences (user_id, preference_key, preference_value)
     VALUES (?, ?, ?)
     ON CONFLICT (user_id, preference_key) DO UPDATE SET preference_value = excluded.preference_value`,
    [userId, key, value],
  );
}

export async function getThemePreference(userId: string): Promise<ThemePreference> {
  const val = await getPreference(userId, 'theme_preference');
  if (val === 'light' || val === 'dark' || val === 'system') return val;
  return 'dark';
}

// ── Accounts ────────────────────────────────────────────────────────────────

export async function listAccounts(
  userId: string,
  includeArchived = false,
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<AccountWithBalance[]> {
  const rows = await db.getAllAsync<AccountRow>(
    includeArchived
      ? 'SELECT * FROM accounts WHERE user_id = ? ORDER BY is_archived ASC, created_at ASC'
      : 'SELECT * FROM accounts WHERE user_id = ? AND is_archived = 0 ORDER BY created_at ASC',
    [userId],
  );
  const accounts = rows.map(mapAccount);

  const entryRows = await db.getAllAsync<LedgerEntryRow>(
    `SELECT le.* FROM ledger_entries le
     INNER JOIN journal_events je ON je.id = le.journal_event_id
     INNER JOIN transactions t ON t.id = je.transaction_id
     WHERE t.user_id = ?`,
    [userId],
  );
  const balances = computeAccountBalancesFromLedger(accounts, entryRows.map(mapLedgerEntry));

  return accounts.map((acct) => {
    const b = balances.get(acct.id) ?? { balanceMinor: 0, inflowMinor: 0, outflowMinor: 0 };
    return {
      ...acct,
      currentBalanceMinor: b.balanceMinor,
      totalInflowMinor: b.inflowMinor,
      totalOutflowMinor: b.outflowMinor,
    };
  });
}

export async function createAccountWithOpeningBalance(
  params: {
    userId: string;
    name: string;
    accountType: AccountType;
    currency: CurrencyCode;
    openingBalanceMinor: number;
    openingDate: string;
    icon: string;
    color: string;
    notes?: string | null;
  },
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<FinancialAccount> {
  const id = generateId('acct');
  const now = nowIso();

  await runAtomicWrite(db, async (txn) => {
    await txn.runAsync(
      `INSERT INTO accounts
       (id, user_id, name, account_type, currency, opening_balance_minor, opening_date, icon, color, notes, is_archived, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [
        id,
        params.userId,
        params.name,
        params.accountType,
        params.currency,
        params.openingBalanceMinor,
        params.openingDate,
        params.icon,
        params.color,
        params.notes ?? null,
        now,
        now,
      ],
    );

    if (params.openingBalanceMinor !== 0) {
      const txId = generateId('tx');
      const absMinor = Math.abs(params.openingBalanceMinor);
      const direction = params.openingBalanceMinor > 0 ? 'increase' : 'decrease';
      const postings = buildBalancedPostings({
        type: 'opening_balance',
        amountMinor: absMinor,
        currency: params.currency,
        accountId: id,
        adjustmentDirection: direction,
      });

      await txn.runAsync(
        `INSERT INTO transactions
         (id, user_id, type, amount_minor, currency, account_id, destination_account_id, category_id, merchant, notes, transaction_date, created_at, updated_at, revision, status)
         VALUES (?, ?, 'opening_balance', ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?, 1, 'confirmed')`,
        [
          txId,
          params.userId,
          absMinor,
          params.currency,
          id,
          `Opening balance · ${params.name}`,
          'Initial manually recorded balance',
          params.openingDate,
          now,
          now,
        ],
      );

      const jeId = generateId('je');
      await txn.runAsync(
        'INSERT INTO journal_events (id, transaction_id, revision, event_type, created_at) VALUES (?, ?, 1, ?, ?)',
        [jeId, txId, 'created', now],
      );

      for (const p of postings) {
        await txn.runAsync(
          'INSERT INTO ledger_entries (id, journal_event_id, ledger_account_id, debit_minor, credit_minor, currency) VALUES (?, ?, ?, ?, ?, ?)',
          [generateId('le'), jeId, p.ledgerAccountId, p.debitMinor, p.creditMinor, p.currency],
        );
      }
    }
  });

  return {
    id,
    userId: params.userId,
    name: params.name,
    accountType: params.accountType,
    currency: params.currency,
    openingBalanceMinor: params.openingBalanceMinor,
    openingDate: params.openingDate,
    icon: params.icon,
    color: params.color,
    notes: params.notes ?? null,
    isArchived: false,
    createdAt: now,
    updatedAt: now,
  };
}

export async function updateAccount(
  params: {
    id: string;
    userId: string;
    name: string;
    accountType: AccountType;
    icon: string;
    color: string;
    notes?: string | null;
    isArchived?: boolean;
  },
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<void> {
  await db.runAsync(
    `UPDATE accounts
     SET name = ?, account_type = ?, icon = ?, color = ?, notes = ?, is_archived = COALESCE(?, is_archived), updated_at = ?
     WHERE id = ? AND user_id = ?`,
    [
      params.name,
      params.accountType,
      params.icon,
      params.color,
      params.notes ?? null,
      params.isArchived === undefined ? null : params.isArchived ? 1 : 0,
      nowIso(),
      params.id,
      params.userId,
    ],
  );
}

// ── Categories ──────────────────────────────────────────────────────────────

export async function listCategories(
  userId: string,
  includeArchived = false,
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<Category[]> {
  const rows = await db.getAllAsync<CategoryRow>(
    includeArchived
      ? 'SELECT * FROM categories WHERE user_id = ? ORDER BY transaction_type ASC, is_archived ASC, name ASC'
      : 'SELECT * FROM categories WHERE user_id = ? AND is_archived = 0 ORDER BY transaction_type ASC, name ASC',
    [userId],
  );
  return rows.map(mapCategory);
}

export async function createCategory(
  params: {
    userId: string;
    name: string;
    transactionType: 'expense' | 'income';
    icon: string;
    color: string;
  },
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<Category> {
  const id = generateId('cat');
  await db.runAsync(
    'INSERT INTO categories (id, user_id, name, transaction_type, icon, color, is_archived) VALUES (?, ?, ?, ?, ?, ?, 0)',
    [id, params.userId, params.name, params.transactionType, params.icon, params.color],
  );
  return { id, ...params, isArchived: false };
}

export async function updateCategory(
  params: {
    id: string;
    userId: string;
    name?: string;
    icon?: string;
    color?: string;
    isArchived?: boolean;
  },
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<void> {
  const existing = await db.getFirstAsync<CategoryRow>(
    'SELECT * FROM categories WHERE id = ? AND user_id = ?',
    [params.id, params.userId],
  );
  if (!existing) throw new Error('Category not found.');
  await db.runAsync(
    'UPDATE categories SET name = ?, icon = ?, color = ?, is_archived = ? WHERE id = ? AND user_id = ?',
    [
      params.name ?? existing.name,
      params.icon ?? existing.icon,
      params.color ?? existing.color,
      params.isArchived === undefined ? existing.is_archived : params.isArchived ? 1 : 0,
      params.id,
      params.userId,
    ],
  );
}

// ── Transactions & Double-Entry Journal ─────────────────────────────────────

export interface CreateTransactionInput {
  userId: string;
  type: TransactionType;
  amountMinor: number;
  currency: CurrencyCode;
  accountId: string;
  destinationAccountId?: string | null;
  categoryId?: string | null;
  merchant: string;
  notes?: string | null;
  transactionDate: string;
  idempotencyId?: string;
}

export async function createTransaction(
  input: CreateTransactionInput,
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<TransactionRecord> {
  const id = input.idempotencyId ?? generateId('tx');
  const now = nowIso();

  const postings = buildBalancedPostings({
    type: input.type,
    amountMinor: input.amountMinor,
    currency: input.currency,
    accountId: input.accountId,
    destinationAccountId: input.destinationAccountId ?? null,
    categoryId: input.categoryId ?? null,
  });

  await runAtomicWrite(db, async (txn) => {
    // Reject cross-currency transfers in V1
    if (input.destinationAccountId) {
      const pair = await txn.getAllAsync<{ id: string; currency: string }>(
        'SELECT id, currency FROM accounts WHERE id IN (?, ?) AND user_id = ?',
        [input.accountId, input.destinationAccountId, input.userId],
      );
      if (pair.length !== 2) {
        throw new Error('Selected account could not be found.');
      }
      if (pair[0]!.currency !== pair[1]!.currency) {
        throw new Error('Cross-currency transfers are not supported in V1.');
      }
    }

    await txn.runAsync(
      `INSERT INTO transactions
       (id, user_id, type, amount_minor, currency, account_id, destination_account_id, category_id, merchant, notes, transaction_date, created_at, updated_at, revision, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'confirmed')`,
      [
        id,
        input.userId,
        input.type,
        input.amountMinor,
        input.currency,
        input.accountId,
        input.destinationAccountId ?? null,
        input.categoryId ?? null,
        input.merchant,
        input.notes ?? null,
        input.transactionDate,
        now,
        now,
      ],
    );

    const jeId = generateId('je');
    await txn.runAsync(
      'INSERT INTO journal_events (id, transaction_id, revision, event_type, created_at) VALUES (?, ?, 1, ?, ?)',
      [jeId, id, 'created', now],
    );

    for (const p of postings) {
      await txn.runAsync(
        'INSERT INTO ledger_entries (id, journal_event_id, ledger_account_id, debit_minor, credit_minor, currency) VALUES (?, ?, ?, ?, ?, ?)',
        [generateId('le'), jeId, p.ledgerAccountId, p.debitMinor, p.creditMinor, p.currency],
      );
    }

    // Evaluate First Step achievement
    await unlockAchievementIfEligible(txn, input.userId, 'first_step');
  });

  return {
    id,
    userId: input.userId,
    type: input.type,
    amountMinor: input.amountMinor,
    currency: input.currency,
    accountId: input.accountId,
    destinationAccountId: input.destinationAccountId ?? null,
    categoryId: input.categoryId ?? null,
    merchant: input.merchant,
    notes: input.notes ?? null,
    transactionDate: input.transactionDate,
    createdAt: now,
    updatedAt: now,
    revision: 1,
    status: 'confirmed',
  };
}

export async function updateTransaction(
  params: {
    id: string;
    userId: string;
    type: TransactionType;
    amountMinor: number;
    currency: CurrencyCode;
    accountId: string;
    destinationAccountId?: string | null;
    categoryId?: string | null;
    merchant: string;
    notes?: string | null;
    transactionDate: string;
  },
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<TransactionRecord> {
  const now = nowIso();
  const newPostings = buildBalancedPostings({
    type: params.type,
    amountMinor: params.amountMinor,
    currency: params.currency,
    accountId: params.accountId,
    destinationAccountId: params.destinationAccountId ?? null,
    categoryId: params.categoryId ?? null,
  });

  let nextRevision = 1;
  let createdAt = now;

  await runAtomicWrite(db, async (txn) => {
    const existing = await txn.getFirstAsync<TransactionRow>(
      'SELECT * FROM transactions WHERE id = ? AND user_id = ?',
      [params.id, params.userId],
    );
    if (!existing) throw new Error('Transaction not found.');
    if (existing.status === 'voided') {
      throw new Error('Voided transactions cannot be edited.');
    }

    createdAt = existing.created_at;
    nextRevision = existing.revision + 1;

    // Fetch latest journal event entries to reverse cleanly
    const lastEvent = await txn.getFirstAsync<{ id: string }>(
      'SELECT id FROM journal_events WHERE transaction_id = ? ORDER BY revision DESC LIMIT 1',
      [params.id],
    );
    const oldEntries = lastEvent
      ? await txn.getAllAsync<LedgerEntryRow>(
          'SELECT * FROM ledger_entries WHERE journal_event_id = ?',
          [lastEvent.id],
        )
      : [];

    const reversalPostings = oldEntries.length > 0 ? reversePostings(oldEntries.map(mapLedgerEntry)) : [];

    // Record revision event with reversing + new balanced postings
    // Store reversal under prior revision note + new postings under the new event
    const revJeId = generateId('je');
    await txn.runAsync(
      'INSERT INTO journal_events (id, transaction_id, revision, event_type, created_at) VALUES (?, ?, ?, ?, ?)',
      [revJeId, params.id, existing.revision, 'revised', now],
    );
    for (const p of reversalPostings) {
      await txn.runAsync(
        'INSERT INTO ledger_entries (id, journal_event_id, ledger_account_id, debit_minor, credit_minor, currency) VALUES (?, ?, ?, ?, ?, ?)',
        [generateId('le'), revJeId, p.ledgerAccountId, p.debitMinor, p.creditMinor, p.currency],
      );
    }

    const newJeId = generateId('je');
    await txn.runAsync(
      'INSERT INTO journal_events (id, transaction_id, revision, event_type, created_at) VALUES (?, ?, ?, ?, ?)',
      [newJeId, params.id, nextRevision, 'created', now],
    );
    for (const p of newPostings) {
      await txn.runAsync(
        'INSERT INTO ledger_entries (id, journal_event_id, ledger_account_id, debit_minor, credit_minor, currency) VALUES (?, ?, ?, ?, ?, ?)',
        [generateId('le'), newJeId, p.ledgerAccountId, p.debitMinor, p.creditMinor, p.currency],
      );
    }

    await txn.runAsync(
      `UPDATE transactions
       SET type = ?, amount_minor = ?, currency = ?, account_id = ?, destination_account_id = ?,
           category_id = ?, merchant = ?, notes = ?, transaction_date = ?, updated_at = ?, revision = ?
       WHERE id = ? AND user_id = ?`,
      [
        params.type,
        params.amountMinor,
        params.currency,
        params.accountId,
        params.destinationAccountId ?? null,
        params.categoryId ?? null,
        params.merchant,
        params.notes ?? null,
        params.transactionDate,
        now,
        nextRevision,
        params.id,
        params.userId,
      ],
    );
  });

  return {
    id: params.id,
    userId: params.userId,
    type: params.type,
    amountMinor: params.amountMinor,
    currency: params.currency,
    accountId: params.accountId,
    destinationAccountId: params.destinationAccountId ?? null,
    categoryId: params.categoryId ?? null,
    merchant: params.merchant,
    notes: params.notes ?? null,
    transactionDate: params.transactionDate,
    createdAt,
    updatedAt: now,
    revision: nextRevision,
    status: 'confirmed',
  };
}

export async function voidTransaction(
  userId: string,
  txId: string,
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<void> {
  const now = nowIso();
  await runAtomicWrite(db, async (txn) => {
    const existing = await txn.getFirstAsync<TransactionRow>(
      'SELECT * FROM transactions WHERE id = ? AND user_id = ?',
      [txId, userId],
    );
    if (!existing || existing.status === 'voided') return;

    const lastEvent = await txn.getFirstAsync<{ id: string }>(
      'SELECT id FROM journal_events WHERE transaction_id = ? ORDER BY revision DESC LIMIT 1',
      [txId],
    );
    const oldEntries = lastEvent
      ? await txn.getAllAsync<LedgerEntryRow>(
          'SELECT * FROM ledger_entries WHERE journal_event_id = ?',
          [lastEvent.id],
        )
      : [];

    if (oldEntries.length > 0) {
      const reversed = reversePostings(oldEntries.map(mapLedgerEntry));
      const voidJeId = generateId('je');
      await txn.runAsync(
        'INSERT INTO journal_events (id, transaction_id, revision, event_type, created_at) VALUES (?, ?, ?, ?, ?)',
        [voidJeId, txId, existing.revision + 1, 'voided', now],
      );
      for (const p of reversed) {
        await txn.runAsync(
          'INSERT INTO ledger_entries (id, journal_event_id, ledger_account_id, debit_minor, credit_minor, currency) VALUES (?, ?, ?, ?, ?, ?)',
          [generateId('le'), voidJeId, p.ledgerAccountId, p.debitMinor, p.creditMinor, p.currency],
        );
      }
    }

    await txn.runAsync(
      "UPDATE transactions SET status = 'voided', revision = revision + 1, updated_at = ? WHERE id = ? AND user_id = ?",
      [now, txId, userId],
    );
  });
}

/**
 * Restores a voided transaction atomically by re-posting its balanced ledger entries.
 * Powers the Undo toast right after voiding a record.
 */
export async function restoreVoidedTransaction(
  userId: string,
  txId: string,
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<void> {
  const now = nowIso();
  await runAtomicWrite(db, async (txn) => {
    const existing = await txn.getFirstAsync<TransactionRow>(
      'SELECT * FROM transactions WHERE id = ? AND user_id = ?',
      [txId, userId],
    );
    if (!existing || existing.status !== 'voided') return;

    const postings = buildBalancedPostings({
      type: existing.type as TransactionType,
      amountMinor: existing.amount_minor,
      currency: existing.currency as CurrencyCode,
      accountId: existing.account_id,
      destinationAccountId: existing.destination_account_id,
      categoryId: existing.category_id,
    });

    const restoreJeId = generateId('je');
    await txn.runAsync(
      'INSERT INTO journal_events (id, transaction_id, revision, event_type, created_at) VALUES (?, ?, ?, ?, ?)',
      [restoreJeId, txId, existing.revision + 1, 'revised', now],
    );
    for (const p of postings) {
      await txn.runAsync(
        'INSERT INTO ledger_entries (id, journal_event_id, ledger_account_id, debit_minor, credit_minor, currency) VALUES (?, ?, ?, ?, ?, ?)',
        [generateId('le'), restoreJeId, p.ledgerAccountId, p.debitMinor, p.creditMinor, p.currency],
      );
    }

    await txn.runAsync(
      "UPDATE transactions SET status = 'confirmed', revision = revision + 1, updated_at = ? WHERE id = ? AND user_id = ?",
      [now, txId, userId],
    );
  });
}

export async function getTransactionById(
  userId: string,
  txId: string,
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<EnrichedTransaction | null> {
  const row = await db.getFirstAsync<EnrichedTxRow>(
    `SELECT t.*,
            a.name AS account_name, a.color AS account_color,
            da.name AS dest_account_name,
            c.name AS category_name, c.icon AS category_icon, c.color AS category_color
     FROM transactions t
     LEFT JOIN accounts a ON a.id = t.account_id
     LEFT JOIN accounts da ON da.id = t.destination_account_id
     LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.id = ? AND t.user_id = ?`,
    [txId, userId],
  );
  return row ? mapEnrichedTx(row) : null;
}

export interface TransactionQueryFilters {
  period?: string; // YYYY-MM
  startDate?: string;
  endDate?: string;
  accountId?: string;
  categoryId?: string;
  typeFilter?: 'all' | 'expense' | 'income' | 'transfer';
  search?: string;
  includeVoided?: boolean;
  sort?: 'newest' | 'oldest' | 'highest' | 'lowest';
  limit?: number;
}

export async function queryTransactions(
  userId: string,
  filters: TransactionQueryFilters = {},
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<EnrichedTransaction[]> {
  const where: string[] = ['t.user_id = ?'];
  const params: (string | number)[] = [userId];

  if (!filters.includeVoided) {
    where.push("t.status = 'confirmed'");
  }
  if (filters.period) {
    where.push('t.transaction_date LIKE ?');
    params.push(`${filters.period}-%`);
  }
  if (filters.startDate) {
    where.push('t.transaction_date >= ?');
    params.push(filters.startDate);
  }
  if (filters.endDate) {
    where.push('t.transaction_date <= ?');
    params.push(filters.endDate);
  }
  if (filters.accountId) {
    where.push('(t.account_id = ? OR t.destination_account_id = ?)');
    params.push(filters.accountId, filters.accountId);
  }
  if (filters.categoryId) {
    where.push('t.category_id = ?');
    params.push(filters.categoryId);
  }
  if (filters.typeFilter === 'expense') {
    where.push("t.type IN ('expense', 'credit_card_purchase', 'refund')");
  } else if (filters.typeFilter === 'income') {
    where.push("t.type = 'income'");
  } else if (filters.typeFilter === 'transfer') {
    where.push("t.type IN ('transfer', 'credit_card_settlement', 'cash_withdrawal')");
  }
  if (filters.search && filters.search.trim()) {
    const q = `%${filters.search.trim()}%`;
    where.push('(t.merchant LIKE ? OR t.notes LIKE ? OR c.name LIKE ?)');
    params.push(q, q, q);
  }

  let orderBy = 't.transaction_date DESC, t.created_at DESC';
  if (filters.sort === 'oldest') orderBy = 't.transaction_date ASC, t.created_at ASC';
  if (filters.sort === 'highest') orderBy = 't.amount_minor DESC, t.transaction_date DESC';
  if (filters.sort === 'lowest') orderBy = 't.amount_minor ASC, t.transaction_date DESC';

  const limitSql = filters.limit ? `LIMIT ${Math.max(1, Math.floor(filters.limit))}` : '';

  const rows = await db.getAllAsync<EnrichedTxRow>(
    `SELECT t.*,
            a.name AS account_name, a.color AS account_color,
            da.name AS dest_account_name,
            c.name AS category_name, c.icon AS category_icon, c.color AS category_color
     FROM transactions t
     LEFT JOIN accounts a ON a.id = t.account_id
     LEFT JOIN accounts da ON da.id = t.destination_account_id
     LEFT JOIN categories c ON c.id = t.category_id
     WHERE ${where.join(' AND ')}
     ORDER BY ${orderBy}
     ${limitSql}`,
    params,
  );
  return rows.map(mapEnrichedTx);
}

// ── Summaries & Analytics ───────────────────────────────────────────────────

export async function getMonthlySummary(
  userId: string,
  period: string,
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<MonthlySummary> {
  const [txRows, categories] = await Promise.all([
    db.getAllAsync<TransactionRow>(
      "SELECT * FROM transactions WHERE user_id = ? AND status = 'confirmed' AND transaction_date LIKE ?",
      [userId, `${period}-%`],
    ),
    listCategories(userId, true, db),
  ]);
  return computeMonthlySummary(period, txRows.map(mapTransaction), createCategoryMap(categories));
}

export async function getAnnualSummary(
  userId: string,
  year: number,
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<AnnualSummary> {
  const [txRows, categories] = await Promise.all([
    db.getAllAsync<TransactionRow>(
      "SELECT * FROM transactions WHERE user_id = ? AND status = 'confirmed' AND transaction_date LIKE ?",
      [userId, `${year}-%`],
    ),
    listCategories(userId, true, db),
  ]);
  return computeAnnualSummary(year, txRows.map(mapTransaction), createCategoryMap(categories));
}

export async function getCategoryInsights(
  userId: string,
  categoryId: string,
  period: string,
  db: SQLiteDatabase = getActiveDatabase(),
) {
  const [summary, txList, catRow] = await Promise.all([
    getMonthlySummary(userId, period, db),
    queryTransactions(userId, { categoryId, period }, db),
    db.getFirstAsync<CategoryRow>('SELECT * FROM categories WHERE id = ? AND user_id = ?', [
      categoryId,
      userId,
    ]),
  ]);

  const merchantMap = new Map<string, { amountMinor: number; count: number }>();
  let totalMinor = 0;
  for (const tx of txList) {
    if (isExpenseType(tx.type)) {
      totalMinor += tx.amountMinor;
      const key = tx.merchant || 'General';
      const entry = merchantMap.get(key) ?? { amountMinor: 0, count: 0 };
      entry.amountMinor += tx.amountMinor;
      entry.count += 1;
      merchantMap.set(key, entry);
    } else if (isRefundType(tx.type)) {
      totalMinor = Math.max(0, totalMinor - tx.amountMinor);
    }
  }

  const topMerchants = Array.from(merchantMap.entries())
    .map(([name, v]) => ({ name, ...v }))
    .sort((a, b) => b.amountMinor - a.amountMinor)
    .slice(0, 6);

  return {
    category: catRow ? mapCategory(catRow) : null,
    totalMinor,
    percentage:
      summary.totalExpenseMinor > 0 ? (totalMinor / summary.totalExpenseMinor) * 100 : 0,
    transactions: txList,
    topMerchants,
  };
}

// ── Budgets ─────────────────────────────────────────────────────────────────

export async function listBudgetsWithProgress(
  userId: string,
  period: string,
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<BudgetProgress[]> {
  const [budgetRows, categories, summary] = await Promise.all([
    db.getAllAsync<BudgetRow>(
      'SELECT * FROM budgets WHERE user_id = ? AND is_active = 1 AND (period = ? OR (is_recurring = 1 AND period <= ?)) ORDER BY category_id IS NOT NULL ASC',
      [userId, period, period],
    ),
    listCategories(userId, true, db),
    getMonthlySummary(userId, period, db),
  ]);

  // Deduplicate keeping exact period match over recurring older period
  const byCategoryKey = new Map<string, Budget>();
  for (const row of budgetRows) {
    const key = row.category_id ?? '__overall__';
    const existing = byCategoryKey.get(key);
    if (!existing || row.period === period || row.period > existing.period) {
      byCategoryKey.set(key, mapBudget(row));
    }
  }

  const catMap = createCategoryMap(categories);
  const catSpendMap = new Map<string, number>();
  for (const ct of summary.categoryTotals) {
    catSpendMap.set(ct.categoryId, ct.amountMinor);
  }

  return Array.from(byCategoryKey.values()).map((b) => {
    const isOverall = b.categoryId === null;
    const cat = b.categoryId ? catMap.get(b.categoryId) : undefined;
    const spentMinor = isOverall
      ? summary.totalExpenseMinor
      : (catSpendMap.get(b.categoryId!) ?? 0);
    const remainingMinor = b.amountMinor - spentMinor;
    const utilizationRatio = b.amountMinor > 0 ? spentMinor / b.amountMinor : 0;

    return {
      ...b,
      categoryName: isOverall ? 'Overall monthly budget' : (cat?.name ?? 'Category'),
      categoryIcon: isOverall ? 'pie-chart-outline' : (cat?.icon ?? 'pricetag-outline'),
      categoryColor: isOverall ? '#A3E6C4' : (cat?.color ?? '#94A3B8'),
      spentMinor,
      remainingMinor,
      utilizationRatio,
      isNearLimit: utilizationRatio >= b.alertThreshold && utilizationRatio < 1,
      isOverBudget: utilizationRatio >= 1,
    };
  });
}

export async function upsertBudget(
  params: {
    id?: string;
    userId: string;
    categoryId: string | null;
    period: string;
    amountMinor: number;
    alertThreshold: number;
    isRecurring: boolean;
  },
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<Budget> {
  const existing = params.id
    ? await db.getFirstAsync<BudgetRow>('SELECT * FROM budgets WHERE id = ? AND user_id = ?', [
        params.id,
        params.userId,
      ])
    : params.categoryId === null
      ? await db.getFirstAsync<BudgetRow>(
          'SELECT * FROM budgets WHERE user_id = ? AND period = ? AND category_id IS NULL AND is_active = 1',
          [params.userId, params.period],
        )
      : await db.getFirstAsync<BudgetRow>(
          'SELECT * FROM budgets WHERE user_id = ? AND period = ? AND category_id = ? AND is_active = 1',
          [params.userId, params.period, params.categoryId],
        );

  if (existing) {
    await db.runAsync(
      'UPDATE budgets SET amount_minor = ?, alert_threshold = ?, is_recurring = ?, is_active = 1 WHERE id = ?',
      [params.amountMinor, params.alertThreshold, params.isRecurring ? 1 : 0, existing.id],
    );
    return {
      id: existing.id,
      userId: params.userId,
      categoryId: params.categoryId,
      period: params.period,
      amountMinor: params.amountMinor,
      alertThreshold: params.alertThreshold,
      isRecurring: params.isRecurring,
      isActive: true,
    };
  }

  const id = generateId('bgt');
  await runAtomicWrite(db, async (txn) => {
    await txn.runAsync(
      `INSERT INTO budgets (id, user_id, category_id, period, amount_minor, alert_threshold, is_recurring, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        id,
        params.userId,
        params.categoryId,
        params.period,
        params.amountMinor,
        params.alertThreshold,
        params.isRecurring ? 1 : 0,
      ],
    );
    await unlockAchievementIfEligible(txn, params.userId, 'goal_setter');
  });

  return {
    id,
    userId: params.userId,
    categoryId: params.categoryId,
    period: params.period,
    amountMinor: params.amountMinor,
    alertThreshold: params.alertThreshold,
    isRecurring: params.isRecurring,
    isActive: true,
  };
}

export async function deleteBudget(
  userId: string,
  budgetId: string,
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<void> {
  await db.runAsync('DELETE FROM budgets WHERE id = ? AND user_id = ?', [budgetId, userId]);
}

// ── Gamification & Journey ──────────────────────────────────────────────────

async function awardXpIdempotent(
  txn: SQLiteDatabase,
  userId: string,
  rewardSource: string,
  periodKey: string,
  xp: number,
): Promise<boolean> {
  const sourceId = buildXpSourceId(rewardSource, periodKey);
  const res = await txn.runAsync(
    `INSERT OR IGNORE INTO xp_events (id, user_id, reward_source, source_id, xp, earned_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [generateId('xp'), userId, rewardSource, sourceId, xp, nowIso()],
  );
  return (res.changes ?? 0) > 0;
}

async function completeMissionIdempotent(
  txn: SQLiteDatabase,
  userId: string,
  missionId: string,
  periodKey: string,
  xpReward: number,
): Promise<boolean> {
  const res = await txn.runAsync(
    `INSERT OR IGNORE INTO mission_completions (id, user_id, mission_id, period_key, completed_at)
     VALUES (?, ?, ?, ?, ?)`,
    [generateId('mc'), userId, missionId, periodKey, nowIso()],
  );
  if ((res.changes ?? 0) > 0) {
    await awardXpIdempotent(txn, userId, missionId, periodKey, xpReward);
    return true;
  }
  return false;
}

async function unlockAchievementIfEligible(
  txn: SQLiteDatabase,
  userId: string,
  achievementId: string,
): Promise<void> {
  await txn.runAsync(
    `INSERT OR IGNORE INTO achievement_unlocks (id, user_id, achievement_id, unlocked_at)
     VALUES (?, ?, ?, ?)`,
    [generateId('ach'), userId, achievementId, nowIso()],
  );
}

export async function recordDailyCheckin(
  userId: string,
  mode: DailyCheckin['mode'],
  timezone?: string,
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<{ alreadyDone: boolean; xpEarned: number; streakBonusEarned: boolean }> {
  const today = getLocalDateString(new Date(), timezone);
  const weekKey = getWeekPeriodKey(today);
  const weekRange = getWeekDateRange(today);

  let alreadyDone = false;
  let xpEarned = 0;
  let streakBonusEarned = false;

  await runAtomicWrite(db, async (txn) => {
    const res = await txn.runAsync(
      `INSERT OR IGNORE INTO daily_checkins (id, user_id, local_date, mode, completed_at)
       VALUES (?, ?, ?, ?, ?)`,
      [generateId('chk'), userId, today, mode, nowIso()],
    );
    alreadyDone = (res.changes ?? 0) === 0;

    if (!alreadyDone) {
      const missionDone = await completeMissionIdempotent(
        txn,
        userId,
        'daily_checkin',
        today,
        XP_REWARDS.DAILY_CHECKIN,
      );
      if (missionDone) xpEarned += XP_REWARDS.DAILY_CHECKIN;
    }

    // Check 5 check-ins in current week
    const weekCountRow = await txn.getFirstAsync<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM daily_checkins WHERE user_id = ? AND local_date >= ? AND local_date <= ?',
      [userId, weekRange.start, weekRange.end],
    );
    if ((weekCountRow?.cnt ?? 0) >= 5) {
      const bonusDone = await completeMissionIdempotent(
        txn,
        userId,
        'weekly_five_checkins',
        weekKey,
        XP_REWARDS.FIVE_CHECKINS_WEEK,
      );
      if (bonusDone) {
        streakBonusEarned = true;
        xpEarned += XP_REWARDS.FIVE_CHECKINS_WEEK;
      }
    }

    // Evaluate streak achievements
    const allDatesRows = await txn.getAllAsync<{ local_date: string }>(
      'SELECT local_date FROM daily_checkins WHERE user_id = ?',
      [userId],
    );
    const { currentStreak, longestStreak } = computeStreaks(
      allDatesRows.map((r) => r.local_date),
      today,
    );
    const best = Math.max(currentStreak, longestStreak);
    if (best >= 7) await unlockAchievementIfEligible(txn, userId, 'consistent_7');
    if (best >= 30) await unlockAchievementIfEligible(txn, userId, 'money_guardian_30');

    // Evaluate total XP achievement
    const xpSum = await txn.getFirstAsync<{ total: number }>(
      'SELECT COALESCE(SUM(xp), 0) AS total FROM xp_events WHERE user_id = ?',
      [userId],
    );
    if ((xpSum?.total ?? 0) >= 6000) {
      await unlockAchievementIfEligible(txn, userId, 'ledger_legend');
    }
  });

  return { alreadyDone, xpEarned, streakBonusEarned };
}

export async function recordLedgerReviewAction(
  userId: string,
  action: 'spending_review' | 'categorization_review' | 'weekly_review' | 'monthly_review',
  timezone?: string,
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<number> {
  const today = getLocalDateString(new Date(), timezone);
  let awarded = 0;

  await runAtomicWrite(db, async (txn) => {
    if (action === 'spending_review') {
      const ok = await completeMissionIdempotent(
        txn,
        userId,
        'daily_spending_review',
        today,
        XP_REWARDS.SPENDING_REVIEW,
      );
      if (ok) awarded = XP_REWARDS.SPENDING_REVIEW;
    } else if (action === 'categorization_review') {
      const uncat = await txn.getFirstAsync<{ cnt: number }>(
        "SELECT COUNT(*) AS cnt FROM transactions WHERE user_id = ? AND status = 'confirmed' AND type IN ('expense','credit_card_purchase') AND category_id IS NULL",
        [userId],
      );
      if ((uncat?.cnt ?? 0) === 0) {
        const ok = await completeMissionIdempotent(
          txn,
          userId,
          'daily_categorization',
          today,
          XP_REWARDS.CATEGORIZATION_REVIEW,
        );
        if (ok) awarded = XP_REWARDS.CATEGORIZATION_REVIEW;
      }
    } else if (action === 'weekly_review') {
      const weekKey = getWeekPeriodKey(today);
      const ok = await completeMissionIdempotent(
        txn,
        userId,
        'weekly_review',
        weekKey,
        XP_REWARDS.WEEKLY_REVIEW,
      );
      if (ok) awarded = XP_REWARDS.WEEKLY_REVIEW;
    } else if (action === 'monthly_review') {
      const monthKey = getPeriodKey(today);
      const ok = await awardXpIdempotent(
        txn,
        userId,
        'monthly_review',
        monthKey,
        XP_REWARDS.MONTHLY_REVIEW,
      );
      if (ok) awarded = XP_REWARDS.MONTHLY_REVIEW;
      await unlockAchievementIfEligible(txn, userId, 'monthly_master');
    }

    const xpSum = await txn.getFirstAsync<{ total: number }>(
      'SELECT COALESCE(SUM(xp), 0) AS total FROM xp_events WHERE user_id = ?',
      [userId],
    );
    if ((xpSum?.total ?? 0) >= 6000) {
      await unlockAchievementIfEligible(txn, userId, 'ledger_legend');
    }
  });

  return awarded;
}

export async function getJourneySnapshot(
  userId: string,
  timezone?: string,
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<JourneySnapshot> {
  const today = getLocalDateString(new Date(), timezone);
  const weekKey = getWeekPeriodKey(today);
  const weekRange = getWeekDateRange(today);

  const [checkinRows, xpRow, completionRows, unlockRows, txCountRow, budgetCountRow, monthlyRevRow] =
    await Promise.all([
      db.getAllAsync<{ local_date: string }>(
        'SELECT local_date FROM daily_checkins WHERE user_id = ? ORDER BY local_date ASC',
        [userId],
      ),
      db.getFirstAsync<{ total: number }>(
        'SELECT COALESCE(SUM(xp), 0) AS total FROM xp_events WHERE user_id = ?',
        [userId],
      ),
      db.getAllAsync<{ mission_id: string; period_key: string; completed_at: string }>(
        'SELECT mission_id, period_key, completed_at FROM mission_completions WHERE user_id = ? AND period_key IN (?, ?)',
        [userId, today, weekKey],
      ),
      db.getAllAsync<{ achievement_id: string; unlocked_at: string }>(
        'SELECT achievement_id, unlocked_at FROM achievement_unlocks WHERE user_id = ?',
        [userId],
      ),
      db.getFirstAsync<{ cnt: number }>(
        "SELECT COUNT(*) AS cnt FROM transactions WHERE user_id = ? AND status = 'confirmed' AND type != 'opening_balance'",
        [userId],
      ),
      db.getFirstAsync<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM budgets WHERE user_id = ? AND is_active = 1',
        [userId],
      ),
      db.getFirstAsync<{ cnt: number }>(
        "SELECT COUNT(*) AS cnt FROM xp_events WHERE user_id = ? AND reward_source = 'monthly_review'",
        [userId],
      ),
    ]);

  const completedDates = checkinRows.map((r) => r.local_date);
  const { currentStreak, longestStreak } = computeStreaks(completedDates, today);
  const totalXp = xpRow?.total ?? 0;
  const levelInfo = computeLevelInfo(totalXp);
  const todayCheckinDone = completedDates.includes(today);

  const weekCheckins = completedDates.filter((d) => d >= weekRange.start && d <= weekRange.end).length;

  const compMap = new Map<string, string>();
  for (const c of completionRows) {
    compMap.set(`${c.mission_id}:${c.period_key}`, c.completed_at);
  }

  const dailyMissions = MISSIONS.filter((m) => m.missionType === 'daily').map((m) => {
    const completedAt = compMap.get(`${m.id}:${today}`) ?? null;
    const isCompleted = completedAt !== null;
    return {
      ...m,
      periodKey: today,
      current: isCompleted ? m.target : 0,
      isCompleted,
      completedAt,
    };
  });

  const weeklyMissions = MISSIONS.filter((m) => m.missionType === 'weekly').map((m) => {
    const completedAt = compMap.get(`${m.id}:${weekKey}`) ?? null;
    const isCompleted = completedAt !== null;
    const current =
      m.id === 'weekly_five_checkins'
        ? Math.min(m.target, weekCheckins)
        : isCompleted
          ? m.target
          : 0;
    return {
      ...m,
      periodKey: weekKey,
      current,
      isCompleted,
      completedAt,
    };
  });

  const unlockMap = new Map<string, string>();
  for (const u of unlockRows) {
    unlockMap.set(u.achievement_id, u.unlocked_at);
  }

  const txCount = txCountRow?.cnt ?? 0;
  const budgetCount = budgetCountRow?.cnt ?? 0;
  const monthlyReviews = monthlyRevRow?.cnt ?? 0;
  const bestStreak = Math.max(currentStreak, longestStreak);

  const achievements = ACHIEVEMENTS.map((a) => {
    const unlockedAt = unlockMap.get(a.id) ?? null;
    let progress = 0;
    if (a.metric === 'transactions') progress = Math.min(a.target, txCount);
    else if (a.metric === 'streak') progress = Math.min(a.target, bestStreak);
    else if (a.metric === 'budgets') progress = Math.min(a.target, budgetCount);
    else if (a.metric === 'monthly_reviews') progress = Math.min(a.target, monthlyReviews);
    else if (a.metric === 'checkins') progress = Math.min(a.target, completedDates.length);
    else if (a.metric === 'xp') progress = Math.min(a.target, totalXp);

    return {
      ...a,
      unlocked: unlockedAt !== null || progress >= a.target,
      unlockedAt,
      progress,
    };
  });

  return {
    currentStreak,
    longestStreak,
    totalXp,
    levelInfo,
    todayCheckinDone,
    dailyMissions,
    weeklyMissions,
    achievements,
    completedDates,
  };
}

// ── Backup History ──────────────────────────────────────────────────────────

export async function listBackupHistory(
  userId: string,
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<BackupHistoryItem[]> {
  const rows = await db.getAllAsync<BackupHistoryRow>(
    'SELECT * FROM backup_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 20',
    [userId],
  );
  return rows.map(mapBackupRow);
}

export async function recordBackupHistory(
  item: Omit<BackupHistoryItem, 'id'>,
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<void> {
  await db.runAsync(
    `INSERT INTO backup_history
     (id, user_id, backup_id, schema_version, created_at, status, provider, remote_file_id, size_bytes, error_message)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      generateId('bk'),
      item.userId,
      item.backupId,
      item.schemaVersion,
      item.createdAt,
      item.status,
      item.provider,
      item.remoteFileId,
      item.sizeBytes,
      item.errorMessage,
    ],
  );
}

// ── Full User Data Export / Atomic Restore / Clear ──────────────────────────

export interface UserSnapshotPayload {
  formatVersion: 1;
  schemaVersion: number;
  exportedAt: string;
  firebaseUid: string;
  tables: {
    users: Record<string, unknown>[];
    accounts: Record<string, unknown>[];
    categories: Record<string, unknown>[];
    transactions: Record<string, unknown>[];
    journal_events: Record<string, unknown>[];
    ledger_entries: Record<string, unknown>[];
    budgets: Record<string, unknown>[];
    daily_checkins: Record<string, unknown>[];
    mission_completions: Record<string, unknown>[];
    xp_events: Record<string, unknown>[];
    achievement_unlocks: Record<string, unknown>[];
    preferences: Record<string, unknown>[];
  };
  counts: {
    accounts: number;
    transactions: number;
    budgets: number;
    categories: number;
  };
}

export async function exportConsistentSnapshot(
  userId: string,
  firebaseUid: string,
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<UserSnapshotPayload> {
  const [
    users,
    accounts,
    categories,
    transactions,
    journal_events,
    ledger_entries,
    budgets,
    daily_checkins,
    mission_completions,
    xp_events,
    achievement_unlocks,
    preferences,
  ] = await Promise.all([
    db.getAllAsync<Record<string, unknown>>('SELECT * FROM users WHERE id = ?', [userId]),
    db.getAllAsync<Record<string, unknown>>('SELECT * FROM accounts WHERE user_id = ?', [userId]),
    db.getAllAsync<Record<string, unknown>>('SELECT * FROM categories WHERE user_id = ?', [userId]),
    db.getAllAsync<Record<string, unknown>>('SELECT * FROM transactions WHERE user_id = ?', [userId]),
    db.getAllAsync<Record<string, unknown>>(
      'SELECT je.* FROM journal_events je INNER JOIN transactions t ON t.id = je.transaction_id WHERE t.user_id = ?',
      [userId],
    ),
    db.getAllAsync<Record<string, unknown>>(
      'SELECT le.* FROM ledger_entries le INNER JOIN journal_events je ON je.id = le.journal_event_id INNER JOIN transactions t ON t.id = je.transaction_id WHERE t.user_id = ?',
      [userId],
    ),
    db.getAllAsync<Record<string, unknown>>('SELECT * FROM budgets WHERE user_id = ?', [userId]),
    db.getAllAsync<Record<string, unknown>>('SELECT * FROM daily_checkins WHERE user_id = ?', [userId]),
    db.getAllAsync<Record<string, unknown>>('SELECT * FROM mission_completions WHERE user_id = ?', [userId]),
    db.getAllAsync<Record<string, unknown>>('SELECT * FROM xp_events WHERE user_id = ?', [userId]),
    db.getAllAsync<Record<string, unknown>>('SELECT * FROM achievement_unlocks WHERE user_id = ?', [userId]),
    db.getAllAsync<Record<string, unknown>>('SELECT * FROM preferences WHERE user_id = ?', [userId]),
  ]);

  return {
    formatVersion: 1,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: nowIso(),
    firebaseUid,
    tables: {
      users,
      accounts,
      categories,
      transactions,
      journal_events,
      ledger_entries,
      budgets,
      daily_checkins,
      mission_completions,
      xp_events,
      achievement_unlocks,
      preferences,
    },
    counts: {
      accounts: accounts.length,
      transactions: transactions.length,
      budgets: budgets.length,
      categories: categories.length,
    },
  };
}

async function insertRows(
  txn: SQLiteDatabase,
  table: string,
  rows: Record<string, unknown>[],
  allowedCols: string[],
): Promise<void> {
  if (rows.length === 0) return;
  const cols = allowedCols.filter((c) => Object.prototype.hasOwnProperty.call(rows[0]!, c));
  const placeholders = cols.map(() => '?').join(', ');
  const sql = `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`;
  for (const row of rows) {
    const vals = cols.map((c) => (row[c] ?? null) as string | number | null);
    await txn.runAsync(sql, vals);
  }
}

export async function restoreSnapshotAtomically(
  payload: UserSnapshotPayload,
  expectedFirebaseUid: string,
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<void> {
  if (payload.formatVersion !== 1 || payload.schemaVersion > CURRENT_SCHEMA_VERSION) {
    throw new Error('This backup was created by a newer or unsupported version of Ledgerly.');
  }
  if (payload.firebaseUid !== expectedFirebaseUid) {
    throw new Error('This backup belongs to a different Ledgerly account.');
  }

  await runAtomicWrite(db, async (txn) => {
    await txn.execAsync('PRAGMA foreign_keys = OFF;');
    try {
      await txn.execAsync(`
        DELETE FROM ledger_entries;
        DELETE FROM journal_events;
        DELETE FROM transactions;
        DELETE FROM budgets;
        DELETE FROM daily_checkins;
        DELETE FROM mission_completions;
        DELETE FROM xp_events;
        DELETE FROM achievement_unlocks;
        DELETE FROM preferences;
        DELETE FROM categories;
        DELETE FROM accounts;
        DELETE FROM users;
      `);

      await insertRows(txn, 'users', payload.tables.users, [
        'id', 'firebase_uid', 'display_name', 'email', 'currency', 'timezone', 'created_at',
      ]);
      await insertRows(txn, 'accounts', payload.tables.accounts, [
        'id', 'user_id', 'name', 'account_type', 'currency', 'opening_balance_minor',
        'opening_date', 'icon', 'color', 'notes', 'is_archived', 'created_at', 'updated_at',
      ]);
      await insertRows(txn, 'categories', payload.tables.categories, [
        'id', 'user_id', 'name', 'transaction_type', 'icon', 'color', 'is_archived',
      ]);
      await insertRows(txn, 'transactions', payload.tables.transactions, [
        'id', 'user_id', 'type', 'amount_minor', 'currency', 'account_id',
        'destination_account_id', 'category_id', 'merchant', 'notes',
        'transaction_date', 'created_at', 'updated_at', 'revision', 'status',
      ]);
      await insertRows(txn, 'journal_events', payload.tables.journal_events, [
        'id', 'transaction_id', 'revision', 'event_type', 'created_at',
      ]);
      await insertRows(txn, 'ledger_entries', payload.tables.ledger_entries, [
        'id', 'journal_event_id', 'ledger_account_id', 'debit_minor', 'credit_minor', 'currency',
      ]);
      await insertRows(txn, 'budgets', payload.tables.budgets, [
        'id', 'user_id', 'category_id', 'period', 'amount_minor', 'alert_threshold', 'is_recurring', 'is_active',
      ]);
      await insertRows(txn, 'daily_checkins', payload.tables.daily_checkins, [
        'id', 'user_id', 'local_date', 'mode', 'completed_at',
      ]);
      await insertRows(txn, 'mission_completions', payload.tables.mission_completions, [
        'id', 'user_id', 'mission_id', 'period_key', 'completed_at',
      ]);
      await insertRows(txn, 'xp_events', payload.tables.xp_events, [
        'id', 'user_id', 'reward_source', 'source_id', 'xp', 'earned_at',
      ]);
      await insertRows(txn, 'achievement_unlocks', payload.tables.achievement_unlocks, [
        'id', 'user_id', 'achievement_id', 'unlocked_at',
      ]);
      await insertRows(txn, 'preferences', payload.tables.preferences, [
        'user_id', 'preference_key', 'preference_value',
      ]);
    } finally {
      await txn.execAsync('PRAGMA foreign_keys = ON;');
    }
  });
}

export async function clearFinancialDataForUser(
  userId: string,
  db: SQLiteDatabase = getActiveDatabase(),
): Promise<void> {
  await runAtomicWrite(db, async (txn) => {
    await txn.runAsync(
      'DELETE FROM ledger_entries WHERE journal_event_id IN (SELECT je.id FROM journal_events je INNER JOIN transactions t ON t.id = je.transaction_id WHERE t.user_id = ?)',
      [userId],
    );
    await txn.runAsync(
      'DELETE FROM journal_events WHERE transaction_id IN (SELECT id FROM transactions WHERE user_id = ?)',
      [userId],
    );
    await txn.runAsync('DELETE FROM transactions WHERE user_id = ?', [userId]);
    await txn.runAsync('DELETE FROM budgets WHERE user_id = ?', [userId]);
    await txn.runAsync('DELETE FROM daily_checkins WHERE user_id = ?', [userId]);
    await txn.runAsync('DELETE FROM mission_completions WHERE user_id = ?', [userId]);
    await txn.runAsync('DELETE FROM xp_events WHERE user_id = ?', [userId]);
    await txn.runAsync('DELETE FROM achievement_unlocks WHERE user_id = ?', [userId]);
    await txn.runAsync('DELETE FROM accounts WHERE user_id = ?', [userId]);
  });
}
