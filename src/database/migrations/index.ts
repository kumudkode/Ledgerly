import type { SQLiteDatabase } from 'expo-sqlite';

export const CURRENT_SCHEMA_VERSION = 1;

interface Migration {
  version: number;
  name: string;
  sql: string;
}

const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial_ledgerly_v1_schema',
    sql: `
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY NOT NULL,
        firebase_uid TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        email TEXT NOT NULL,
        currency TEXT NOT NULL DEFAULT 'INR',
        timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY NOT NULL,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        account_type TEXT NOT NULL CHECK (account_type IN ('cash', 'bank', 'credit_card', 'wallet')),
        currency TEXT NOT NULL DEFAULT 'INR',
        opening_balance_minor INTEGER NOT NULL DEFAULT 0,
        opening_date TEXT NOT NULL,
        icon TEXT NOT NULL DEFAULT 'wallet-outline',
        color TEXT NOT NULL DEFAULT '#267A60',
        notes TEXT,
        is_archived INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_accounts_user ON accounts (user_id, is_archived);

      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY NOT NULL,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        transaction_type TEXT NOT NULL CHECK (transaction_type IN ('expense', 'income')),
        icon TEXT NOT NULL,
        color TEXT NOT NULL,
        is_archived INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_categories_user ON categories (user_id, transaction_type, is_archived);

      CREATE TABLE IF NOT EXISTS transactions (
        id TEXT PRIMARY KEY NOT NULL,
        user_id TEXT NOT NULL,
        type TEXT NOT NULL,
        amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
        currency TEXT NOT NULL DEFAULT 'INR',
        account_id TEXT NOT NULL,
        destination_account_id TEXT,
        category_id TEXT,
        merchant TEXT NOT NULL DEFAULT '',
        notes TEXT,
        transaction_date TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        revision INTEGER NOT NULL DEFAULT 1,
        status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'voided')),
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
        FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE RESTRICT,
        FOREIGN KEY (destination_account_id) REFERENCES accounts (id) ON DELETE RESTRICT,
        FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE SET NULL
      );

      CREATE INDEX IF NOT EXISTS idx_transactions_user_date ON transactions (user_id, transaction_date DESC, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_transactions_account ON transactions (account_id, status);
      CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions (category_id, status);

      CREATE TABLE IF NOT EXISTS journal_events (
        id TEXT PRIMARY KEY NOT NULL,
        transaction_id TEXT NOT NULL,
        revision INTEGER NOT NULL,
        event_type TEXT NOT NULL CHECK (event_type IN ('created', 'revised', 'voided')),
        created_at TEXT NOT NULL,
        FOREIGN KEY (transaction_id) REFERENCES transactions (id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_journal_events_tx ON journal_events (transaction_id, revision DESC);

      CREATE TABLE IF NOT EXISTS ledger_entries (
        id TEXT PRIMARY KEY NOT NULL,
        journal_event_id TEXT NOT NULL,
        ledger_account_id TEXT NOT NULL,
        debit_minor INTEGER NOT NULL DEFAULT 0 CHECK (debit_minor >= 0),
        credit_minor INTEGER NOT NULL DEFAULT 0 CHECK (credit_minor >= 0),
        currency TEXT NOT NULL DEFAULT 'INR',
        FOREIGN KEY (journal_event_id) REFERENCES journal_events (id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_ledger_entries_event ON ledger_entries (journal_event_id);
      CREATE INDEX IF NOT EXISTS idx_ledger_entries_account ON ledger_entries (ledger_account_id);

      CREATE TABLE IF NOT EXISTS budgets (
        id TEXT PRIMARY KEY NOT NULL,
        user_id TEXT NOT NULL,
        category_id TEXT,
        period TEXT NOT NULL,
        amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
        alert_threshold REAL NOT NULL DEFAULT 0.8,
        is_recurring INTEGER NOT NULL DEFAULT 1,
        is_active INTEGER NOT NULL DEFAULT 1,
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
        FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE SET NULL
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_budgets_unique_overall
        ON budgets (user_id, period) WHERE category_id IS NULL AND is_active = 1;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_budgets_unique_category
        ON budgets (user_id, period, category_id) WHERE category_id IS NOT NULL AND is_active = 1;

      CREATE TABLE IF NOT EXISTS daily_checkins (
        id TEXT PRIMARY KEY NOT NULL,
        user_id TEXT NOT NULL,
        local_date TEXT NOT NULL,
        mode TEXT NOT NULL DEFAULT 'reviewed',
        completed_at TEXT NOT NULL,
        UNIQUE (user_id, local_date),
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS missions (
        id TEXT PRIMARY KEY NOT NULL,
        mission_type TEXT NOT NULL,
        period_key TEXT NOT NULL,
        target INTEGER NOT NULL,
        xp_reward INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS mission_completions (
        id TEXT PRIMARY KEY NOT NULL,
        user_id TEXT NOT NULL,
        mission_id TEXT NOT NULL,
        period_key TEXT NOT NULL,
        completed_at TEXT NOT NULL,
        UNIQUE (user_id, mission_id, period_key),
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS xp_events (
        id TEXT PRIMARY KEY NOT NULL,
        user_id TEXT NOT NULL,
        reward_source TEXT NOT NULL,
        source_id TEXT NOT NULL,
        xp INTEGER NOT NULL CHECK (xp > 0),
        earned_at TEXT NOT NULL,
        UNIQUE (user_id, source_id),
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS achievement_unlocks (
        id TEXT PRIMARY KEY NOT NULL,
        user_id TEXT NOT NULL,
        achievement_id TEXT NOT NULL,
        unlocked_at TEXT NOT NULL,
        UNIQUE (user_id, achievement_id),
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS backup_history (
        id TEXT PRIMARY KEY NOT NULL,
        user_id TEXT NOT NULL,
        backup_id TEXT NOT NULL,
        schema_version INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        status TEXT NOT NULL,
        provider TEXT NOT NULL DEFAULT 'local',
        remote_file_id TEXT,
        size_bytes INTEGER NOT NULL DEFAULT 0,
        error_message TEXT,
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS preferences (
        user_id TEXT NOT NULL,
        preference_key TEXT NOT NULL,
        preference_value TEXT NOT NULL,
        PRIMARY KEY (user_id, preference_key),
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      );
    `,
  },
];

export async function runMigrations(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = await db.getAllAsync<{ version: number }>(
    'SELECT version FROM schema_migrations ORDER BY version ASC',
  );
  const applied = new Set(appliedRows.map((r) => r.version));

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue;
    await db.execAsync(migration.sql);
    await db.runAsync(
      'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
      [migration.version, migration.name, new Date().toISOString()],
    );
  }
}
