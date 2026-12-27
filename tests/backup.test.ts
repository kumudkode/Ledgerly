import type { UserSnapshotPayload } from '@/database/repositories';

interface NodeCryptoLike {
  createHash(alg: string): { update(data: string): { digest(enc: 'hex'): string } };
  randomBytes(length: number): Uint8Array;
  createCipheriv(
    alg: string,
    key: Uint8Array,
    iv: Uint8Array,
    opts: { authTagLength: number },
  ): {
    update(data: Uint8Array): Uint8Array;
    final(): Uint8Array;
    getAuthTag(): Uint8Array;
  };
  createDecipheriv(
    alg: string,
    key: Uint8Array,
    iv: Uint8Array,
    opts: { authTagLength: number },
  ): {
    setAuthTag(tag: Uint8Array): void;
    update(data: Uint8Array): Uint8Array;
    final(): Uint8Array;
  };
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const nodeCrypto = require('node:crypto') as NodeCryptoLike;

function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

// Real AES-256-GCM + SHA-256 mock matching expo-crypto's SDK 58 API surface
class FakeAESKey {
  constructor(public readonly buf: Uint8Array) {}
  static async import(input: string, encoding: 'hex' | 'base64'): Promise<FakeAESKey> {
    return new FakeAESKey(encoding === 'hex' ? hexToBytes(input) : base64ToBytes(input));
  }
}

class FakeSealedData {
  constructor(
    public readonly iv: Uint8Array,
    public readonly ciphertext: Uint8Array,
    public readonly tag: Uint8Array,
  ) {}
  static fromCombined(b64: string, opts: { ivLength: number; tagLength: number }): FakeSealedData {
    const buf = base64ToBytes(b64);
    const iv = buf.subarray(0, opts.ivLength);
    const tag = buf.subarray(buf.length - opts.tagLength);
    const ciphertext = buf.subarray(opts.ivLength, buf.length - opts.tagLength);
    return new FakeSealedData(iv, ciphertext, tag);
  }
  async combined(_encoding: 'base64'): Promise<string> {
    return bytesToBase64(concatBytes(this.iv, this.ciphertext, this.tag));
  }
}

jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  CryptoEncoding: { HEX: 'hex' },
  AESEncryptionKey: FakeAESKey,
  AESSealedData: FakeSealedData,
  digestStringAsync: async (_alg: string, data: string) =>
    nodeCrypto.createHash('sha256').update(data).digest('hex'),
  getRandomBytesAsync: async (length: number) => new Uint8Array(nodeCrypto.randomBytes(length)),
  aesEncryptAsync: async (
    plaintextBase64: string,
    key: FakeAESKey,
    opts: { nonce: { length: number }; tagLength: number },
  ) => {
    const iv = nodeCrypto.randomBytes(opts.nonce.length);
    const cipher = nodeCrypto.createCipheriv('aes-256-gcm', key.buf, iv, {
      authTagLength: opts.tagLength,
    });
    const encrypted = concatBytes(
      new Uint8Array(cipher.update(base64ToBytes(plaintextBase64))),
      new Uint8Array(cipher.final()),
    );
    return new FakeSealedData(new Uint8Array(iv), encrypted, new Uint8Array(cipher.getAuthTag()));
  },
  aesDecryptAsync: async (sealed: FakeSealedData, key: FakeAESKey) => {
    const decipher = nodeCrypto.createDecipheriv('aes-256-gcm', key.buf, sealed.iv, {
      authTagLength: sealed.tag.length,
    });
    decipher.setAuthTag(sealed.tag);
    const decrypted = concatBytes(
      new Uint8Array(decipher.update(sealed.ciphertext)),
      new Uint8Array(decipher.final()),
    );
    return bytesToBase64(decrypted);
  },
}));

const mockExportSnapshot = jest.fn();
const mockRecordBackupHistory = jest.fn().mockResolvedValue(undefined);
const mockRestoreSnapshot = jest.fn().mockResolvedValue(undefined);

jest.mock('@/database/repositories', () => ({
  exportConsistentSnapshot: (...args: unknown[]) => mockExportSnapshot(...args),
  recordBackupHistory: (...args: unknown[]) => mockRecordBackupHistory(...args),
  restoreSnapshotAtomically: (...args: unknown[]) => mockRestoreSnapshot(...args),
}));

jest.mock('expo-file-system', () => ({
  Paths: { cache: 'file:///cache' },
  File: jest.fn(),
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn().mockResolvedValue(true),
  shareAsync: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn().mockResolvedValue({ canceled: true, assets: [] }),
}));

import {
  createEncryptedBackupEnvelope,
  decryptBackupEnvelope,
  restoreFromDecryptedPayload,
} from '@/services/backup/encryptedBackup';

const SAMPLE_SNAPSHOT: UserSnapshotPayload = {
  formatVersion: 1,
  schemaVersion: 1,
  exportedAt: '2026-12-26T08:00:00.000Z',
  firebaseUid: 'uid_test_123',
  counts: {
    accounts: 1,
    categories: 2,
    transactions: 1,
    budgets: 0,
  },
  tables: {
    users: [{ id: 'u1', display_name: 'Aarav' }],
    accounts: [{ id: 'a1', name: 'HDFC Savings' }],
    categories: [],
    transactions: [{ id: 't1', merchant: 'SecretCoffeeShop', amount_minor: 25000 }],
    journal_events: [],
    ledger_entries: [],
    budgets: [],
    daily_checkins: [],
    mission_completions: [],
    xp_events: [],
    achievement_unlocks: [],
    preferences: [],
  },
};

describe('encrypted backup service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockExportSnapshot.mockResolvedValue(SAMPLE_SNAPSHOT);
  });

  test('encrypts and decrypts backup round-trip without exposing plaintext', async () => {
    const { envelope, json, sizeBytes, counts } = await createEncryptedBackupEnvelope(
      'u1',
      'uid_test_123',
      'StrongPass#2026',
    );

    expect(envelope.magic).toBe('LEDGERLY_ENC_V1');
    expect(envelope.cipher).toBe('AES-256-GCM');
    expect(sizeBytes).toBeGreaterThan(0);
    expect(counts).toEqual(SAMPLE_SNAPSHOT.counts);
    // Neither password nor financial merchant names appear in serialized envelope
    expect(json).not.toContain('StrongPass#2026');
    expect(json).not.toContain('SecretCoffeeShop');
    expect(json).not.toContain('HDFC Savings');

    const { payload } = await decryptBackupEnvelope(json, 'StrongPass#2026');
    expect(payload).toEqual(SAMPLE_SNAPSHOT);
  });

  test('rejects recovery passwords shorter than 8 characters', async () => {
    await expect(
      createEncryptedBackupEnvelope('u1', 'uid_test_123', 'short'),
    ).rejects.toThrow('at least 8 characters');
  });

  test('rejects decryption with wrong recovery password', async () => {
    const { json } = await createEncryptedBackupEnvelope('u1', 'uid_test_123', 'CorrectPass#1');
    await expect(decryptBackupEnvelope(json, 'WrongPass#2')).rejects.toThrow(
      'Incorrect recovery password or corrupted backup file.',
    );
  });

  test('rejects invalid JSON, unsupported magic, newer schema version, and tampered ciphertext', async () => {
    await expect(decryptBackupEnvelope('not-json', 'StrongPass#2026')).rejects.toThrow(
      'not a valid Ledgerly encrypted backup',
    );

    const { envelope } = await createEncryptedBackupEnvelope('u1', 'uid_test_123', 'StrongPass#2026');

    await expect(
      decryptBackupEnvelope(JSON.stringify({ ...envelope, magic: 'OTHER_APP' }), 'StrongPass#2026'),
    ).rejects.toThrow('Unsupported or corrupted backup format.');

    await expect(
      decryptBackupEnvelope(
        JSON.stringify({ ...envelope, schemaVersion: envelope.schemaVersion + 1 }),
        'StrongPass#2026',
      ),
    ).rejects.toThrow('newer version of Ledgerly');

    // Flip a byte in combinedBase64 -> GCM auth tag check fails
    const raw = base64ToBytes(envelope.combinedBase64);
    raw[raw.length - 1] = (raw[raw.length - 1] ?? 0) ^ 0xff;
    await expect(
      decryptBackupEnvelope(
        JSON.stringify({ ...envelope, combinedBase64: bytesToBase64(raw) }),
        'StrongPass#2026',
      ),
    ).rejects.toThrow('Incorrect recovery password or corrupted backup file.');

    // Tamper plaintextSha256 -> integrity check fails after decrypt
    await expect(
      decryptBackupEnvelope(
        JSON.stringify({ ...envelope, plaintextSha256: '0'.repeat(64) }),
        'StrongPass#2026',
      ),
    ).rejects.toThrow('Backup integrity check failed');
  });

  test('delegates restore to atomic repository helper with expected UID', async () => {
    await restoreFromDecryptedPayload(SAMPLE_SNAPSHOT, 'uid_test_123');
    expect(mockRestoreSnapshot).toHaveBeenCalledWith(SAMPLE_SNAPSHOT, 'uid_test_123');
  });
});
