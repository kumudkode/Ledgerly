/**
 * Google Drive appDataFolder backup boundary.
 * Scope strictly limited to: https://www.googleapis.com/auth/drive.appdata
 *
 * Full OAuth authorization requires client credentials configured in docs/SETUP.md.
 * This module never simulates successful cloud uploads without a real authorized token.
 */

export const GOOGLE_DRIVE_APPDATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';

export interface DriveConfigStatus {
  isConfigured: boolean;
  missingKeys: string[];
}

export function getGoogleDriveConfigStatus(): DriveConfigStatus {
  const clientId = process.env.EXPO_PUBLIC_GOOGLE_DRIVE_CLIENT_ID;
  const missingKeys: string[] = [];
  if (!clientId || !clientId.trim()) {
    missingKeys.push('EXPO_PUBLIC_GOOGLE_DRIVE_CLIENT_ID');
  }
  return { isConfigured: missingKeys.length === 0, missingKeys };
}

export interface DriveBackupFileMeta {
  id: string;
  name: string;
  size: number;
  createdTime: string;
}

export async function listDriveAppDataBackups(
  accessToken: string,
): Promise<DriveBackupFileMeta[]> {
  const query = encodeURIComponent("name contains 'ledgerly-backup-' and trashed = false");
  const url = `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${query}&fields=files(id,name,size,createdTime)&orderBy=createdTime desc`;

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw new Error(`Could not list Google Drive backups (HTTP ${response.status}).`);
  }
  const json = (await response.json()) as { files?: Array<{ id: string; name: string; size?: string; createdTime?: string }> };
  return (json.files ?? []).map((f) => ({
    id: f.id,
    name: f.name,
    size: Number.parseInt(f.size ?? '0', 10) || 0,
    createdTime: f.createdTime ?? new Date().toISOString(),
  }));
}

export async function uploadEncryptedBackupToDrive(
  accessToken: string,
  fileName: string,
  encryptedJson: string,
): Promise<DriveBackupFileMeta> {
  const boundary = `ledgerly_${Date.now()}`;
  const metadata = JSON.stringify({
    name: fileName,
    parents: ['appDataFolder'],
    mimeType: 'application/json',
  });

  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${metadata}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json\r\n\r\n` +
    `${encryptedJson}\r\n` +
    `--${boundary}--`;

  const response = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,createdTime',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    },
  );

  if (!response.ok) {
    throw new Error(`Google Drive upload failed (HTTP ${response.status}).`);
  }
  const json = (await response.json()) as { id: string; name: string; size?: string; createdTime?: string };
  return {
    id: json.id,
    name: json.name,
    size: Number.parseInt(json.size ?? '0', 10) || encryptedJson.length,
    createdTime: json.createdTime ?? new Date().toISOString(),
  };
}

export async function downloadDriveBackup(
  accessToken: string,
  fileId: string,
): Promise<string> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw new Error(`Could not download backup from Google Drive (HTTP ${response.status}).`);
  }
  return response.text();
}

export async function deleteDriveBackup(
  accessToken: string,
  fileId: string,
): Promise<void> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`;
  const response = await fetch(url, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok && response.status !== 204) {
    throw new Error(`Could not delete Google Drive backup (HTTP ${response.status}).`);
  }
}
