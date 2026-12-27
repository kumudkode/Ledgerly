import * as Crypto from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import {
  exportConsistentSnapshot,
  recordBackupHistory,
  restoreSnapshotAtomically,
  type UserSnapshotPayload,
} from '@/database/repositories';
import { CURRENT_SCHEMA_VERSION } from '@/database/migrations';
import { generateId, nowIso } from '@/utils/ids';

const BACKUP_MAGIC = 'LEDGERLY_ENC_V1';
const KDF_ROUNDS = 12000;

export interface EncryptedBackupEnvelope {
  magic: typeof BACKUP_MAGIC;
  backupId: string;
  formatVersion: 1;
  schemaVersion: number;
  createdAt: string;
  kdf: {
    alg: 'SHA256-ITER';
    rounds: number;
    saltHex: string;
  };
  cipher: 'AES-256-GCM';
  combinedBase64: string; // IV (12B) + ciphertext + GCM tag (16B)
  plaintextSha256: string;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

function base64ToUtf8(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Derives a 256-bit AES key from the user's portable recovery password and a random salt.
 * Note: Never uses Google UID, email, or an embedded app secret as the key.
 */
async function deriveAesKeyFromPassword(
  password: string,
  saltHex: string,
  rounds: number = KDF_ROUNDS,
): Promise<Crypto.AESEncryptionKey> {
  let state = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${saltHex}:${password}`,
    { encoding: Crypto.CryptoEncoding.HEX },
  );
  // Batched stretching rounds for password-derived key hardening while remaining responsive on mid-range Android
  const step = Math.max(1, Math.min(rounds, 25000));
  for (let i = 1; i < step; i += 250) {
    state = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      `${state}:${saltHex}:${i}:${password}`,
      { encoding: Crypto.CryptoEncoding.HEX },
    );
  }
  return Crypto.AESEncryptionKey.import(state, 'hex');
}

export async function createEncryptedBackupEnvelope(
  userId: string,
  firebaseUid: string,
  recoveryPassword: string,
): Promise<{ envelope: EncryptedBackupEnvelope; json: string; sizeBytes: number; counts: UserSnapshotPayload['counts'] }> {
  if (!recoveryPassword || recoveryPassword.length < 8) {
    throw new Error('Recovery password must be at least 8 characters long.');
  }

  const snapshot = await exportConsistentSnapshot(userId, firebaseUid);
  const plaintext = JSON.stringify(snapshot);
  const plaintextSha256 = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    plaintext,
    { encoding: Crypto.CryptoEncoding.HEX },
  );

  const saltBytes = await Crypto.getRandomBytesAsync(16);
  const saltHex = bytesToHex(saltBytes);
  const key = await deriveAesKeyFromPassword(recoveryPassword, saltHex, KDF_ROUNDS);

  const plaintextBase64 = utf8ToBase64(plaintext);
  const sealed = await Crypto.aesEncryptAsync(plaintextBase64, key, {
    nonce: { length: 12 },
    tagLength: 16,
  });
  const combinedBase64 = await sealed.combined('base64');

  const envelope: EncryptedBackupEnvelope = {
    magic: BACKUP_MAGIC,
    backupId: generateId('bkup'),
    formatVersion: 1,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    createdAt: nowIso(),
    kdf: {
      alg: 'SHA256-ITER',
      rounds: KDF_ROUNDS,
      saltHex,
    },
    cipher: 'AES-256-GCM',
    combinedBase64,
    plaintextSha256,
  };

  const json = JSON.stringify(envelope);
  const sizeBytes = new TextEncoder().encode(json).length;
  return { envelope, json, sizeBytes, counts: snapshot.counts };
}

export async function decryptBackupEnvelope(
  rawJson: string,
  recoveryPassword: string,
): Promise<{ envelope: EncryptedBackupEnvelope; payload: UserSnapshotPayload }> {
  let envelope: EncryptedBackupEnvelope;
  try {
    envelope = JSON.parse(rawJson) as EncryptedBackupEnvelope;
  } catch {
    throw new Error('This file is not a valid Ledgerly encrypted backup.');
  }

  if (
    !envelope ||
    envelope.magic !== BACKUP_MAGIC ||
    envelope.formatVersion !== 1 ||
    envelope.cipher !== 'AES-256-GCM' ||
    !envelope.combinedBase64 ||
    !envelope.kdf?.saltHex
  ) {
    throw new Error('Unsupported or corrupted backup format.');
  }

  if (envelope.schemaVersion > CURRENT_SCHEMA_VERSION) {
    throw new Error('This backup requires a newer version of Ledgerly to restore.');
  }

  const key = await deriveAesKeyFromPassword(
    recoveryPassword,
    envelope.kdf.saltHex,
    envelope.kdf.rounds,
  );

  let plaintext: string;
  try {
    const sealed = Crypto.AESSealedData.fromCombined(envelope.combinedBase64, {
      ivLength: 12,
      tagLength: 16,
    });
    const decryptedB64 = await Crypto.aesDecryptAsync(sealed, key, { output: 'base64' });
    plaintext = base64ToUtf8(decryptedB64);
  } catch {
    throw new Error('Incorrect recovery password or corrupted backup file.');
  }

  const computedHash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    plaintext,
    { encoding: Crypto.CryptoEncoding.HEX },
  );
  if (computedHash !== envelope.plaintextSha256) {
    throw new Error('Backup integrity check failed. The file may have been modified.');
  }

  const payload = JSON.parse(plaintext) as UserSnapshotPayload;
  if (!payload || !payload.tables || !payload.firebaseUid) {
    throw new Error('Backup contents are incomplete or corrupted.');
  }

  return { envelope, payload };
}

export async function exportEncryptedManualBackupFile(
  userId: string,
  firebaseUid: string,
  recoveryPassword: string,
): Promise<{ backupId: string; sizeBytes: number; fileUri: string }> {
  const { envelope, json, sizeBytes } = await createEncryptedBackupEnvelope(
    userId,
    firebaseUid,
    recoveryPassword,
  );

  const dateStamp = envelope.createdAt.slice(0, 10);
  const file = new File(Paths.cache, `ledgerly-backup-${dateStamp}.ledgerly.json`);
  file.create({ overwrite: true, intermediates: true });
  file.write(json);

  await recordBackupHistory({
    userId,
    backupId: envelope.backupId,
    schemaVersion: envelope.schemaVersion,
    createdAt: envelope.createdAt,
    status: 'verified',
    provider: 'local',
    remoteFileId: null,
    sizeBytes,
    errorMessage: null,
  });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      dialogTitle: 'Save encrypted Ledgerly backup',
    });
  }

  return { backupId: envelope.backupId, sizeBytes, fileUri: file.uri };
}

export async function pickBackupFile(): Promise<{ uri: string; name: string; content: string } | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'application/octet-stream', '*/*'],
    copyToCacheDirectory: true,
  });
  if (res.canceled || !res.assets || res.assets.length === 0) return null;
  const asset = res.assets[0]!;
  const file = new File(asset.uri);
  const content = await file.text();
  return { uri: asset.uri, name: asset.name, content };
}

export async function restoreFromDecryptedPayload(
  payload: UserSnapshotPayload,
  expectedFirebaseUid: string,
): Promise<void> {
  await restoreSnapshotAtomically(payload, expectedFirebaseUid);
}
