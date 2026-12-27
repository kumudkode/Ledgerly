const secureStoreMap = new Map<string, string>();

jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
}));

jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
  setItemAsync: jest.fn(async (key: string, val: string) => {
    secureStoreMap.set(key, val);
  }),
  getItemAsync: jest.fn(async (key: string) => secureStoreMap.get(key) ?? null),
  deleteItemAsync: jest.fn(async (key: string) => {
    secureStoreMap.delete(key);
  }),
}));

import {
  clearAuthSession,
  createLocalOfflineSession,
  getFirebaseConfigStatus,
  restoreAuthSession,
  saveAuthSession,
  signInWithGoogle,
} from '@/services/firebase/authService';

describe('auth service', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    secureStoreMap.clear();
    process.env = { ...originalEnv };
    delete process.env.EXPO_PUBLIC_FIREBASE_API_KEY;
    delete process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID;
    delete process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  test('reports missing Firebase config keys accurately', () => {
    expect(getFirebaseConfigStatus()).toEqual({
      isConfigured: false,
      missingKeys: [
        'EXPO_PUBLIC_FIREBASE_API_KEY',
        'EXPO_PUBLIC_FIREBASE_PROJECT_ID',
        'EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID',
      ],
    });

    process.env.EXPO_PUBLIC_FIREBASE_API_KEY = 'key';
    process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID = 'proj';
    process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID = 'client';
    expect(getFirebaseConfigStatus()).toEqual({ isConfigured: true, missingKeys: [] });
  });

  test('creates, reuses, and isolates local offline sessions', async () => {
    const first = await createLocalOfflineSession({
      displayName: 'Aarav',
      email: 'Aarav@Example.com',
    });
    expect(first.provider).toBe('local_offline');
    expect(first.verifiedOnline).toBe(false);
    expect(first.email).toBe('aarav@example.com');
    expect(first.firebaseUid).toMatch(/^local_aarav_example_com_/);

    // Same email reuses the same UID so user keeps their SQLite file
    const second = await createLocalOfflineSession({
      displayName: 'Aarav Updated',
      email: 'aarav@example.com',
    });
    expect(second.firebaseUid).toBe(first.firebaseUid);

    // Different email gets an isolated UID
    const other = await createLocalOfflineSession({
      displayName: 'Diya',
      email: 'diya@example.com',
    });
    expect(other.firebaseUid).not.toBe(first.firebaseUid);
  });

  test('restoreAuthSession never reports offline-restored sessions as verified online', async () => {
    expect(await restoreAuthSession()).toBeNull();

    await saveAuthSession({
      firebaseUid: 'google_123',
      email: 'u@example.com',
      displayName: 'User',
      provider: 'google',
      verifiedOnline: true,
      lastSignedInAt: '2026-12-26T00:00:00.000Z',
    });

    const restored = await restoreAuthSession();
    expect(restored?.verifiedOnline).toBe(false);
    expect(restored?.firebaseUid).toBe('google_123');

    await clearAuthSession();
    expect(await restoreAuthSession()).toBeNull();
  });

  test('restoreAuthSession returns null for corrupt stored JSON', async () => {
    secureStoreMap.set('ledgerly_auth_session_v1', '{broken-json');
    expect(await restoreAuthSession()).toBeNull();
  });

  test('signInWithGoogle refuses to fabricate a session when unconfigured', async () => {
    const res = await signInWithGoogle();
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('not_configured');
      expect(res.message).toContain('EXPO_PUBLIC_FIREBASE_API_KEY');
    }
  });
});
