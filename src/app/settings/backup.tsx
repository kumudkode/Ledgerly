import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { Button, Card, HeaderBar, InputField, type InputFieldRef, KeyboardModalSheet, Screen } from '@/components';
import { useAppStore } from '@/store/appStore';
import { useToastStore } from '@/store/toastStore';
import { listBackupHistory, type UserSnapshotPayload } from '@/database/repositories';
import {
  decryptBackupEnvelope,
  exportEncryptedManualBackupFile,
  pickBackupFile,
  restoreFromDecryptedPayload,
} from '@/services/backup/encryptedBackup';
import {
  GOOGLE_DRIVE_APPDATA_SCOPE,
  getGoogleDriveConfigStatus,
} from '@/services/google-drive/driveBackupService';
import { recoveryPasswordSchema } from '@/domain/validation/schemas';
import { formatRelativeTimestamp } from '@/utils/dates';
import type { BackupHistoryItem } from '@/types/models';

export default function BackupRestoreScreen() {
  const { colors, typography } = useTheme();
  const user = useAppStore((s) => s.user);
  const bumpDataVersion = useAppStore((s) => s.bumpDataVersion);
  const showToast = useToastStore((s) => s.show);

  const [history, setHistory] = useState<BackupHistoryItem[]>([]);
  const [backupModal, setBackupModal] = useState<'create' | 'restore' | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pickedContent, setPickedContent] = useState<string | null>(null);
  const [pickedName, setPickedName] = useState<string | null>(null);
  const [previewPayload, setPreviewPayload] = useState<UserSnapshotPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const confirmRef = useRef<InputFieldRef>(null);

  const driveStatus = getGoogleDriveConfigStatus();

  const loadHistory = useCallback(async () => {
    if (!user) return;
    const rows = await listBackupHistory(user.id);
    setHistory(rows);
  }, [user]);

  useEffect(() => {
    let active = true;
    if (!user) return;
    listBackupHistory(user.id).then((rows) => {
      if (active) setHistory(rows);
    });
    return () => {
      active = false;
    };
  }, [user]);

  const lastVerified = history.find((h) => h.status === 'verified') ?? null;

  const handleCreateBackup = async () => {
    if (!user) return;
    setError(null);
    const parsed = recoveryPasswordSchema.safeParse(password);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid password.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setWorking(true);
    try {
      const res = await exportEncryptedManualBackupFile(user.id, user.firebaseUid, password);
      showToast(`Encrypted backup verified (${Math.max(1, Math.round(res.sizeBytes / 1024))} KB)`, 'success');
      setPassword('');
      setConfirmPassword('');
      setBackupModal(null);
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup failed.');
    } finally {
      setWorking(false);
    }
  };

  const handleStartRestore = async () => {
    const file = await pickBackupFile();
    if (!file) return;
    setPickedContent(file.content);
    setPickedName(file.name);
    setPassword('');
    setPreviewPayload(null);
    setError(null);
    setBackupModal('restore');
  };

  const handleDecryptPreview = async () => {
    if (!pickedContent) return;
    setError(null);
    setWorking(true);
    try {
      const { payload } = await decryptBackupEnvelope(pickedContent, password);
      setPreviewPayload(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not decrypt backup.');
    } finally {
      setWorking(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!user || !previewPayload) return;
    Alert.alert(
      'Replace local data?',
      'This will atomically replace your current local ledger with the verified backup previewed above.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore now',
          style: 'destructive',
          onPress: async () => {
            setWorking(true);
            try {
              await restoreFromDecryptedPayload(previewPayload, user.firebaseUid);
              bumpDataVersion();
              showToast('Backup restored & balances refreshed', 'success');
              setBackupModal(null);
              setPreviewPayload(null);
              setPickedContent(null);
              setPassword('');
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Restore failed.');
            } finally {
              setWorking(false);
            }
          },
        },
      ],
    );
  };

  return (
    <Screen scroll contentContainerStyle={{ paddingBottom: 40 }}>
      <HeaderBar
        title="Backup & restore"
        subtitle="Encrypted snapshots — not live sync"
        onBack={() => router.back()}
      />

      {/* Last Backup Status */}
      <Card>
        <View style={styles.statusHead}>
          <View style={[styles.statusIcon, { backgroundColor: colors.accentMuted }]}>
            <Ionicons name="cloud-done-outline" size={24} color={colors.accent} />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={[typography.cardTitle, { color: colors.textPrimary }]}>
              {lastVerified ? 'Last verified backup' : 'No backup yet'}
            </Text>
            <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
              {lastVerified
                ? `${formatRelativeTimestamp(lastVerified.createdAt)} · ${Math.max(1, Math.round(lastVerified.sizeBytes / 1024))} KB`
                : 'Create an encrypted file backup before uninstalling or switching devices.'}
            </Text>
          </View>
        </View>

        <View style={{ marginTop: 18, gap: 10 }}>
          <Button
            title="Create encrypted backup"
            onPress={() => {
              setPassword('');
              setConfirmPassword('');
              setError(null);
              setBackupModal('create');
            }}
            leftIcon={<Ionicons name="lock-closed-outline" size={18} color={colors.accentText} />}
          />
          <Button
            title="Restore from backup file"
            variant="secondary"
            onPress={handleStartRestore}
            leftIcon={<Ionicons name="download-outline" size={18} color={colors.textPrimary} />}
          />
        </View>
      </Card>

      {/* Google Drive appDataFolder Status */}
      <Card style={{ marginTop: 14 }}>
        <View style={styles.statusHead}>
          <Ionicons name="logo-google" size={22} color={colors.textSecondary} />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={[typography.cardTitle, { color: colors.textPrimary }]}>
              Google Drive backup (optional)
            </Text>
            <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
              {driveStatus.isConfigured
                ? 'OAuth configured — ready to authorize appDataFolder.'
                : 'Not configured yet. Add EXPO_PUBLIC_GOOGLE_DRIVE_CLIENT_ID to enable Drive backup.'}
            </Text>
          </View>
        </View>
        <Text style={[typography.caption, { color: colors.textTertiary, marginTop: 10, lineHeight: 17 }]}>
          Strictly scoped to {GOOGLE_DRIVE_APPDATA_SCOPE} (app-private folder only). Ledgerly never requests full Google Drive access and never simulates cloud uploads.
        </Text>
      </Card>

      {/* Encryption Info */}
      <Card style={{ marginTop: 14 }}>
        <Text style={[typography.cardTitle, { color: colors.textPrimary }]}>
          How encryption works
        </Text>
        <Text style={[typography.bodySmall, { color: colors.textSecondary, marginTop: 6, lineHeight: 20 }]}>
          Backups are encrypted on-device with native AES-256-GCM (12-byte random nonce, 16-byte auth tag) using a key derived from your portable recovery password and a random salt, plus a SHA-256 integrity hash. Ledgerly never uses your email or account ID as the key.
        </Text>
      </Card>

      {/* Backup History */}
      {history.length > 0 ? (
        <Card style={{ marginTop: 14 }}>
          <Text style={[typography.sectionTitle, { color: colors.textPrimary, marginBottom: 8 }]}>
            Backup history
          </Text>
          {history.map((item, idx) => (
            <View
              key={item.id}
              style={[
                styles.histRow,
                {
                  borderBottomWidth: idx === history.length - 1 ? 0 : StyleSheet.hairlineWidth,
                  borderBottomColor: colors.borderSubtle,
                },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[typography.bodySmall, { color: colors.textPrimary, fontWeight: '600' }]}>
                  {formatRelativeTimestamp(item.createdAt)}
                </Text>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  {item.provider === 'google_drive' ? 'Google Drive' : 'Manual encrypted file'} · {Math.max(1, Math.round(item.sizeBytes / 1024))} KB
                </Text>
              </View>
              <Text style={[typography.caption, { color: item.status === 'verified' ? colors.income : colors.error, fontWeight: '700', textTransform: 'uppercase' }]}>
                {item.status}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}

      {/* Keyboard-aware Create / Restore Modal */}
      <KeyboardModalSheet
        visible={backupModal !== null}
        onClose={() => setBackupModal(null)}
        title={backupModal === 'create' ? 'Encrypt backup' : 'Decrypt & restore'}
      >
        {backupModal === 'create' ? (
          <>
            <Text style={[typography.bodySmall, { color: colors.textSecondary }]}>
              Choose a recovery password you will remember. Without it, your encrypted backup cannot be restored.
            </Text>
            <View style={{ marginTop: 14, gap: 12 }}>
              <InputField
                label="Recovery password (min 8 chars)"
                secureTextEntry
                value={password}
                onChangeText={setPassword}
                returnKeyType="next"
                onSubmitEditing={() => confirmRef.current?.focus()}
                submitBehavior="submit"
              />
              <InputField
                ref={confirmRef}
                label="Confirm recovery password"
                secureTextEntry
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                returnKeyType="done"
                onSubmitEditing={handleCreateBackup}
              />
            </View>
            {error ? (
              <Text style={[typography.caption, { color: colors.error, marginTop: 8 }]}>{error}</Text>
            ) : null}
            <View style={{ marginTop: 20, gap: 8 }}>
              <Button title="Encrypt & save file" onPress={handleCreateBackup} loading={working} />
              <Button title="Cancel" variant="ghost" onPress={() => setBackupModal(null)} />
            </View>
          </>
        ) : (
          <>
            <Text style={[typography.bodySmall, { color: colors.textSecondary }]}>
              Selected: {pickedName ?? 'backup file'}
            </Text>

            {!previewPayload ? (
              <>
                <View style={{ marginTop: 14 }}>
                  <InputField
                    label="Recovery password"
                    secureTextEntry
                    value={password}
                    onChangeText={setPassword}
                    returnKeyType="done"
                    onSubmitEditing={handleDecryptPreview}
                  />
                </View>
                {error ? (
                  <Text style={[typography.caption, { color: colors.error, marginTop: 8 }]}>{error}</Text>
                ) : null}
                <View style={{ marginTop: 20, gap: 8 }}>
                  <Button title="Verify & preview backup" onPress={handleDecryptPreview} loading={working} />
                  <Button title="Cancel" variant="ghost" onPress={() => setBackupModal(null)} />
                </View>
              </>
            ) : (
              <>
                <Card elevated style={{ marginTop: 14 }}>
                  <Text style={[typography.cardTitle, { color: colors.income }]}>
                    Integrity verified
                  </Text>
                  <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 4 }]}>
                    Created: {formatRelativeTimestamp(previewPayload.exportedAt)}
                  </Text>
                  <Text style={[typography.bodySmall, { color: colors.textPrimary, marginTop: 8 }]}>
                    {previewPayload.counts.accounts} accounts · {previewPayload.counts.transactions} transactions · {previewPayload.counts.budgets} budgets · {previewPayload.counts.categories} categories
                  </Text>
                </Card>
                {error ? (
                  <Text style={[typography.caption, { color: colors.error, marginTop: 8 }]}>{error}</Text>
                ) : null}
                <View style={{ marginTop: 20, gap: 8 }}>
                  <Button title="Restore atomically" onPress={handleConfirmRestore} loading={working} />
                  <Button title="Cancel" variant="ghost" onPress={() => setBackupModal(null)} />
                </View>
              </>
            )}
          </>
        )}
      </KeyboardModalSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  statusHead: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusIcon: {
    width: 48,
    height: 48,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  histRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: 16,
  },
  sheet: {
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
  },
});
