import crypto from 'crypto';
import { env } from '../config/env';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const KEY_LENGTH_BYTES = 32;
const CURRENT_VERSION = 'v2';

/**
 * Parses and validates a 32-byte AES-256 encryption key from either:
 * - 64 hexadecimal characters
 * - 44 base64 characters (decoding to exactly 32 bytes)
 */
export function parseEncryptionKey(rawKey: string): Buffer {
  const trimmed = rawKey.trim();
  if (!trimmed) {
    throw new Error('ENCRYPTION_KEY is missing');
  }

  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, 'hex');
  }

  const base64Regex = /^[A-Za-z0-9+/]{43}=$/;
  if (base64Regex.test(trimmed)) {
    const buf = Buffer.from(trimmed, 'base64');
    if (buf.length === KEY_LENGTH_BYTES) {
      return buf;
    }
  }

  throw new Error(
    'Invalid ENCRYPTION_KEY format: must be a 64-char hex string or 32-byte base64 string'
  );
}

export function validateEncryptionConfiguration(): void {
  if (!env.encryptionKey) {
    if (env.nodeEnv === 'production') {
      throw new Error('ENCRYPTION_KEY is required in production');
    }
    return;
  }
  parseEncryptionKey(env.encryptionKey);
}

function getActiveKey(overrideKey?: string): Buffer {
  const keyToUse = overrideKey ?? env.encryptionKey;
  if (!keyToUse) {
    throw new Error(
      'ENCRYPTION_KEY is not configured. Set a 64-char hex or 32-byte base64 ENCRYPTION_KEY.'
    );
  }
  return parseEncryptionKey(keyToUse);
}

/**
 * Encrypts plaintext using AES-256-GCM with the dedicated ENCRYPTION_KEY.
 * Output format: v2:<ivHex>:<authTagHex>:<cipherHex>
 */
export function encryptSecret(plainText: string, overrideKey?: string): string {
  const key = getActiveKey(overrideKey);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${CURRENT_VERSION}:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptWithKey(ivHex: string, tagHex: string, dataHex: string, key: Buffer): string {
  const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

/**
 * Decrypts v2 payloads using ENCRYPTION_KEY.
 * Rejects legacy v1 payloads unless explicitly migrated via reencryptLegacySecret()
 * so we never silently decrypt with an incorrect key.
 */
export function decryptSecret(cipherText: string, overrideKey?: string): string {
  const parts = cipherText.split(':');

  if (parts.length === 4 && parts[0] === CURRENT_VERSION) {
    const [, ivHex, tagHex, dataHex] = parts;
    if (!ivHex || !tagHex || !dataHex) {
      throw new Error('Invalid v2 encrypted payload');
    }
    return decryptWithKey(ivHex, tagHex, dataHex, getActiveKey(overrideKey));
  }

  if (parts.length === 3) {
    throw new Error(
      'Legacy v1 encrypted payload detected. Run key migration using reencryptLegacySecret() before reading.'
    );
  }

  throw new Error('Unsupported or malformed encrypted payload');
}

/**
 * Deliberate migration helper for legacy v1 payloads that were encrypted with
 * sha256(legacyJwtAccessSecret). Decrypts with the legacy key and re-encrypts
 * with the dedicated v2 ENCRYPTION_KEY.
 */
export function reencryptLegacySecret(
  legacyCipherText: string,
  legacyJwtAccessSecret: string,
  overrideNewKey?: string
): string {
  const parts = legacyCipherText.split(':');
  if (parts.length !== 3) {
    throw new Error('Expected legacy v1 payload (<iv>:<tag>:<cipher>)');
  }
  const [ivHex, tagHex, dataHex] = parts;
  if (!ivHex || !tagHex || !dataHex) {
    throw new Error('Invalid legacy v1 payload');
  }

  const legacyKey = crypto.createHash('sha256').update(legacyJwtAccessSecret).digest();
  const plainText = decryptWithKey(ivHex, tagHex, dataHex, legacyKey);
  return encryptSecret(plainText, overrideNewKey);
}
