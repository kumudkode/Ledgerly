import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';
import { runMigrations } from './migrations';

let activeDb: SQLite.SQLiteDatabase | null = null;
let activeDbName: string | null = null;
let openPromise: Promise<SQLite.SQLiteDatabase> | null = null;

function sanitizeUidForFilename(uid: string): string {
  const safe = uid.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
  return safe || 'default';
}

export function getDatabaseNameForUid(firebaseUid: string): string {
  return `ledgerly_${sanitizeUidForFilename(firebaseUid)}.db`;
}

/**
 * Opens the account-isolated SQLite database for the active user UID,
 * enables foreign key enforcement and WAL mode (on native), and runs
 * versioned migrations safely.
 */
export async function openAccountDatabase(firebaseUid: string): Promise<SQLite.SQLiteDatabase> {
  const targetName = getDatabaseNameForUid(firebaseUid);

  if (activeDb && activeDbName === targetName) {
    return activeDb;
  }

  if (openPromise && activeDbName === targetName) {
    return openPromise;
  }

  if (activeDb && activeDbName !== targetName) {
    try {
      await activeDb.closeAsync();
    } catch {
      // Ignore close failures during account switch
    }
    activeDb = null;
    activeDbName = null;
  }

  activeDbName = targetName;
  openPromise = (async () => {
    const db = await SQLite.openDatabaseAsync(targetName);
    if (Platform.OS !== 'web') {
      await db.execAsync('PRAGMA journal_mode = WAL;');
    }
    await db.execAsync('PRAGMA foreign_keys = ON;');
    await runMigrations(db);
    activeDb = db;
    return db;
  })();

  try {
    return await openPromise;
  } catch (err) {
    activeDb = null;
    activeDbName = null;
    throw err;
  } finally {
    openPromise = null;
  }
}

export function getActiveDatabase(): SQLite.SQLiteDatabase {
  if (!activeDb) {
    throw new Error('Local database is not open. Please restart Ledgerly.');
  }
  return activeDb;
}

export async function closeActiveDatabase(): Promise<void> {
  if (activeDb) {
    try {
      await activeDb.closeAsync();
    } catch {
      // Ignore
    }
    activeDb = null;
    activeDbName = null;
  }
}

/**
 * Executes an atomic write transaction using exclusive transactions on native platforms
 * so concurrent UI queries cannot interleave inside an active ledger write.
 */
export async function runAtomicWrite<T>(
  db: SQLite.SQLiteDatabase,
  work: (txn: SQLite.SQLiteDatabase) => Promise<T>,
): Promise<T> {
  let result!: T;
  if (Platform.OS !== 'web' && typeof db.withExclusiveTransactionAsync === 'function') {
    await db.withExclusiveTransactionAsync(async (txn) => {
      result = await work(txn as unknown as SQLite.SQLiteDatabase);
    });
  } else {
    await db.withTransactionAsync(async () => {
      result = await work(db);
    });
  }
  return result;
}
