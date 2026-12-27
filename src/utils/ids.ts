/**
 * Generates collision-resistant UUIDv4-like identifiers without requiring native modules
 * inside pure Jest unit tests. Uses globalThis.crypto.randomUUID when available.
 */
export function generateId(prefix?: string): string {
  let uuid: string;
  const gCrypto = globalThis.crypto as { randomUUID?: () => string } | undefined;
  if (gCrypto && typeof gCrypto.randomUUID === 'function') {
    uuid = gCrypto.randomUUID();
  } else {
    uuid = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }
  return prefix ? `${prefix}_${uuid}` : uuid;
}

export function nowIso(): string {
  return new Date().toISOString();
}
