import type {
  AttentionRecord,
  AuditReport,
  EncryptedBackupEnvelope,
  OfficialColumn,
  SnapshotMeta,
} from '../types';

export interface PlainBackupPayload {
  activeRecords: AttentionRecord[];
  activeSnapshotId: string | null;
  previousRecords: AttentionRecord[] | null;
  previousSnapshotId: string | null;
  snapshots: SnapshotMeta[];
  auditLogs: AuditReport[];
  customAliases: Record<string, OfficialColumn>;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 250000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptBackupPayload(
  payload: PlainBackupPayload,
  password: string,
): Promise<EncryptedBackupEnvelope> {
  if (!password || password.length < 6) {
    throw new Error('La contraseña del respaldo debe tener al menos 6 caracteres.');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(password, salt);
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    encoded,
  );

  return {
    format: 'auditoria-atenciones-backup',
    version: 1,
    createdAt: Date.now(),
    kdf: 'PBKDF2-SHA256',
    iterations: 250000,
    cipher: 'AES-GCM-256',
    saltB64: bytesToBase64(salt),
    ivB64: bytesToBase64(iv),
    ciphertextB64: bytesToBase64(new Uint8Array(encrypted)),
  };
}

export async function decryptBackupPayload(
  envelope: EncryptedBackupEnvelope,
  password: string,
): Promise<PlainBackupPayload> {
  if (envelope.format !== 'auditoria-atenciones-backup' || envelope.version !== 1) {
    throw new Error('El archivo no corresponde a un respaldo cifrado válido de la plataforma.');
  }
  const salt = base64ToBytes(envelope.saltB64);
  const iv = base64ToBytes(envelope.ivB64);
  const ciphertext = base64ToBytes(envelope.ciphertextB64);
  const key = await deriveAesKey(password, salt);

  try {
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ciphertext as BufferSource,
    );
    const json = new TextDecoder().decode(decrypted);
    return JSON.parse(json) as PlainBackupPayload;
  } catch {
    throw new Error('No fue posible descifrar el respaldo. Verifica la contraseña.');
  }
}
