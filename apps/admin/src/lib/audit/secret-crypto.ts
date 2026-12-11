import crypto from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const VERSION_PREFIX = 'v1';

function getEncryptionKey(): Buffer {
  const seed =
    process.env.SETTINGS_ENCRYPTION_KEY ||
    process.env.REVALIDATION_SECRET_TOKEN ||
    process.env.CLERK_SECRET_KEY ||
    'envint-cms-local-dev-encryption-seed';
  return crypto.createHash('sha256').update(seed, 'utf8').digest();
}

/**
 * Encrypts a sensitive string using AES-256-GCM authenticated encryption.
 * Returns a versioned ciphertext payload: `v1:<ivHex>:<authTagHex>:<ciphertextHex>`.
 */
export function encryptSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const key = getEncryptionKey();
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${VERSION_PREFIX}:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts a versioned AES-256-GCM ciphertext payload produced by `encryptSecret`.
 */
export function decryptSecret(payload: string): string {
  const parts = String(payload || '').split(':');
  if (parts.length !== 4 || parts[0] !== VERSION_PREFIX) {
    throw new Error('Unsupported or corrupted encrypted credential payload.');
  }
  const [, ivHex, authTagHex, ciphertextHex] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const ciphertext = Buffer.from(ciphertextHex, 'hex');
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

/**
 * Masks an API key or credential string for safe display in the UI.
 */
export function maskSecret(value: string): string {
  const clean = value.trim();
  if (clean.length <= 8) return '••••••••';
  return `${clean.slice(0, 4)}••••••${clean.slice(-4)}`;
}
