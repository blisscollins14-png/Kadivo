import crypto from 'crypto';

const SCRYPT_KEYLEN = 64;
const ENCRYPTED_PREFIX = 'enc:v1:';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
    const storedBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateShortCode(length = 8): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const buf = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[buf[i] % chars.length];
  }
  return out;
}

export function generateOrderRef(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = generateShortCode(6);
  return `KDV-${datePart}-${randPart}`;
}

export function generateTicketRef(): string {
  return `SUP-${generateShortCode(6)}`;
}

function getVaultKey(): Buffer | null {
  const raw = process.env.INVENTORY_ENCRYPTION_KEY?.trim();
  if (!raw) return null;
  return crypto.createHash('sha256').update(raw).digest();
}

export function isVaultEncryptionConfigured(): boolean {
  return getVaultKey() !== null;
}

export function protectSecret(plaintext: string): string {
  const clean = plaintext.trim();
  if (!clean) return '';
  const key = getVaultKey();
  if (!key) {
    // Store plaintext only when operator has not yet configured INVENTORY_ENCRYPTION_KEY
    // Admin UI surfaces a clear warning advising them to configure INVENTORY_ENCRYPTION_KEY.
    return clean;
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENCRYPTED_PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function revealSecret(stored: string): string {
  if (!stored) return '';
  if (!stored.startsWith(ENCRYPTED_PREFIX)) {
    return stored;
  }
  const key = getVaultKey();
  if (!key) {
    throw new Error('INVENTORY_ENCRYPTION_KEY is required to decrypt stored gift-card codes.');
  }
  const parts = stored.slice(ENCRYPTED_PREFIX.length).split(':');
  if (parts.length !== 3) {
    throw new Error('Corrupted encrypted gift-card payload.');
  }
  const [ivHex, tagHex, dataHex] = parts;
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
  return decrypted.toString('utf8');
}

export function maskSecret(secret: string): string {
  if (!secret) return '';
  if (secret.startsWith(ENCRYPTED_PREFIX)) {
    return '••••-••••-••••';
  }
  const trimmed = secret.trim();
  if (trimmed.length <= 4) return '••••';
  return `${'•'.repeat(Math.min(12, Math.max(4, trimmed.length - 4)))}${trimmed.slice(-4)}`;
}
