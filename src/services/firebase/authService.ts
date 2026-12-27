import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { generateId, nowIso } from '@/utils/ids';

export interface AuthSession {
  firebaseUid: string;
  email: string;
  displayName: string;
  provider: 'google' | 'local_offline';
  verifiedOnline: boolean;
  lastSignedInAt: string;
}

const SESSION_KEY = 'ledgerly_auth_session_v1';

export interface FirebaseConfigStatus {
  isConfigured: boolean;
  missingKeys: string[];
}

export function getFirebaseConfigStatus(): FirebaseConfigStatus {
  const required = [
    ['EXPO_PUBLIC_FIREBASE_API_KEY', process.env.EXPO_PUBLIC_FIREBASE_API_KEY],
    ['EXPO_PUBLIC_FIREBASE_PROJECT_ID', process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID],
    ['EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID', process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID],
  ] as const;

  const missingKeys = required.filter(([, val]) => !val || !val.trim()).map(([k]) => k);
  return {
    isConfigured: missingKeys.length === 0,
    missingKeys,
  };
}

async function setStoredItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      // Ignore storage errors on web
    }
    return;
  }
  await SecureStore.setItemAsync(key, value, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

async function getStoredItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }
  return SecureStore.getItemAsync(key);
}

async function deleteStoredItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      globalThis.localStorage?.removeItem(key);
    } catch {
      // Ignore
    }
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export async function restoreAuthSession(): Promise<AuthSession | null> {
  try {
    const raw = await getStoredItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed.firebaseUid) return null;
    // A persisted session restored offline is never misrepresented as freshly verified online
    return { ...parsed, verifiedOnline: false };
  } catch {
    return null;
  }
}

export async function saveAuthSession(session: AuthSession): Promise<void> {
  await setStoredItem(SESSION_KEY, JSON.stringify(session));
}

export async function clearAuthSession(): Promise<void> {
  await deleteStoredItem(SESSION_KEY);
}

/**
 * Creates a strictly local offline profile session (clearly labeled as local_offline).
 * Each unique email/profile key isolates its own SQLite database file on the device.
 */
export async function createLocalOfflineSession(params: {
  displayName?: string;
  email?: string;
}): Promise<AuthSession> {
  const email = (params.email?.trim() || 'local@ledgerly.device').toLowerCase();
  const safeSlug = email.replace(/[^a-z0-9]/g, '_').slice(0, 32);
  const existing = await restoreAuthSession();
  const firebaseUid =
    existing && existing.email.toLowerCase() === email
      ? existing.firebaseUid
      : `local_${safeSlug}_${generateId().slice(0, 8)}`;

  const session: AuthSession = {
    firebaseUid,
    email,
    displayName: params.displayName?.trim() || 'Ledgerly User',
    provider: 'local_offline',
    verifiedOnline: false,
    lastSignedInAt: nowIso(),
  };
  await saveAuthSession(session);
  return session;
}

/**
 * Integration boundary for official Google Sign-In + Firebase Authentication.
 * Never fabricates a Google-verified identity when credentials are missing.
 */
export async function signInWithGoogle(): Promise<
  { ok: true; session: AuthSession } | { ok: false; code: 'not_configured' | 'cancelled' | 'error'; message: string }
> {
  const status = getFirebaseConfigStatus();
  if (!status.isConfigured) {
    return {
      ok: false,
      code: 'not_configured',
      message:
        'Google Sign-In requires Firebase & OAuth credentials (' +
        status.missingKeys.join(', ') +
        '). You can start immediately with a private offline profile on this device.',
    };
  }

  return {
    ok: false,
    code: 'error',
    message:
      'Connect the native @react-native-google-signin/google-signin & Firebase Auth SDK in a custom Expo dev build to complete live Google sign-in. See docs/SETUP.md.',
  };
}
