import type { SQLiteDatabase } from 'expo-sqlite';
import { CURRENT_SCHEMA_VERSION, runMigrations } from '@/database/migrations';

function createFakeSqlite() {
  const execCalls: string[] = [];
  const applied = new Map<number, { version: number; name: string }>();

  const db = {
    execAsync: jest.fn(async (sql: string) => {
      execCalls.push(sql);
    }),
    getAllAsync: jest.fn(async () => Array.from(applied.values())),
    runAsync: jest.fn(async (_sql: string, params: [number, string, string]) => {
      applied.set(params[0], { version: params[0], name: params[1] });
    }),
  };

  return {
    db: db as unknown as SQLiteDatabase,
    execCalls,
    applied,
    mocks: db,
  };
}

describe('database migrations', () => {
  test('enables foreign keys, creates core tables and constraints, and is idempotent', async () => {
    const fake = createFakeSqlite();

    await runMigrations(fake.db);
    expect(fake.execCalls[0]).toContain('PRAGMA foreign_keys = ON');
    expect(fake.execCalls[1]).toContain('CREATE TABLE IF NOT EXISTS schema_migrations');
    expect(fake.applied.has(CURRENT_SCHEMA_VERSION)).toBe(true);

    const migrationSql = fake.execCalls[2] ?? '';
    for (const table of [
      'users',
      'accounts',
      'categories',
      'transactions',
      'journal_events',
      'ledger_entries',
      'budgets',
      'daily_checkins',
      'missions',
      'mission_completions',
      'xp_events',
      'achievement_unlocks',
      'backup_history',
      'preferences',
    ]) {
      expect(migrationSql).toContain(`CREATE TABLE IF NOT EXISTS ${table}`);
    }
    expect(migrationSql).toContain('amount_minor INTEGER NOT NULL CHECK (amount_minor > 0)');
    expect(migrationSql).toContain('debit_minor INTEGER NOT NULL DEFAULT 0 CHECK (debit_minor >= 0)');
    expect(migrationSql).toContain('credit_minor INTEGER NOT NULL DEFAULT 0 CHECK (credit_minor >= 0)');

    // Second run must NOT re-execute migration SQL or insert duplicate migration rows
    const execCountAfterFirst = fake.mocks.execAsync.mock.calls.length;
    const runCountAfterFirst = fake.mocks.runAsync.mock.calls.length;
    await runMigrations(fake.db);

    expect(fake.mocks.execAsync.mock.calls.length).toBe(execCountAfterFirst + 2); // pragma + schema_migrations check only
    expect(fake.mocks.runAsync.mock.calls.length).toBe(runCountAfterFirst);
  });
});
