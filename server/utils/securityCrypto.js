import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;

/**
 * Matches no password but takes as long to verify as a real hash. Checked for unknown
 * accounts to prevent timing-based enumeration. Fixed, because Cloudflare Workers
 * cannot generate random values while modules load.
 */
export const DUMMY_PASSWORD_HASH = [
  'scrypt',
  SCRYPT_N,
  SCRYPT_R,
  SCRYPT_P,
  '0'.repeat(32),
  '0'.repeat(SCRYPT_KEYLEN * 2),
].join('$');

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/**
 * Memory-hard password hashing using Node.js scrypt with explicit cost params.
 * Format: scrypt$N$r$p$saltHex$hashHex
 */
export function hashPassword(password) {
  if (typeof password !== 'string' || password.length === 0) {
    throw new Error('Password must be a non-empty string.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto
    .scryptSync(password, salt, SCRYPT_KEYLEN, {
      N: SCRYPT_N,
      r: SCRYPT_R,
      p: SCRYPT_P,
    })
    .toString('hex');
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;

  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = parts[4];
  const expectedHex = parts[5];

  if (!Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p) || !salt || !expectedHex) {
    return false;
  }

  try {
    const expected = Buffer.from(expectedHex, 'hex');
    const derived = crypto.scryptSync(password, salt, expected.length, { N, r, p });
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function validateStrongPassword(password, { minLength = 10, requireComplexity = true } = {}) {
  const errors = [];
  if (typeof password !== 'string' || password.length < minLength) {
    errors.push(`Password must be at least ${minLength} characters long.`);
  }
  if (typeof password === 'string' && password.length > 128) {
    errors.push('Password must not exceed 128 characters.');
  }
  if (requireComplexity && typeof password === 'string') {
    if (!/[a-z]/.test(password)) errors.push('Password must include at least one lowercase letter.');
    if (!/[A-Z]/.test(password)) errors.push('Password must include at least one uppercase letter.');
    if (!/[0-9]/.test(password)) errors.push('Password must include at least one number.');
    if (!/[^A-Za-z0-9]/.test(password)) {
      errors.push('Password must include at least one special character.');
    }
  }
  return {
    valid: errors.length === 0,
    errors,
  };
}

export function generateSecureToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token || '')).digest('hex');
}

export function timingSafeEqualStrings(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const aBuf = Buffer.from(a, 'utf8');
  const bBuf = Buffer.from(b, 'utf8');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

export function parseCookies(cookieHeader = '') {
  const cookies = {};
  if (typeof cookieHeader !== 'string' || !cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

export function isHttpsRequest(req) {
  if (!req) return false;
  if (req.secure) return true;
  const proto = String(req.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return proto === 'https';
}

export function serializeCookie(name, value, options = {}) {
  const segments = [`${name}=${encodeURIComponent(value)}`];
  segments.push(`Path=${options.path || '/'}`);

  if (options.maxAge !== undefined) {
    segments.push(`Max-Age=${Math.max(0, Math.floor(options.maxAge))}`);
  }
  if (options.expires instanceof Date) {
    segments.push(`Expires=${options.expires.toUTCString()}`);
  }
  if (options.httpOnly) {
    segments.push('HttpOnly');
  }
  if (options.sameSite) {
    segments.push(`SameSite=${options.sameSite}`);
  }
  if (options.secure) {
    segments.push('Secure');
  }
  if (options.partitioned && options.secure) {
    segments.push('Partitioned');
  }

  return segments.join('; ');
}

export function buildCookieOptions(req, { maxAgeSeconds, httpOnly = true } = {}) {
  const secure = isHttpsRequest(req) || process.env.NODE_ENV === 'production';
  return {
    path: '/',
    httpOnly,
    secure,
    // HTTPS/iframe environments use SameSite=None; Secure; Partitioned; HTTP localhost uses Lax
    sameSite: secure ? 'None' : 'Lax',
    partitioned: secure,
    ...(maxAgeSeconds !== undefined ? { maxAge: maxAgeSeconds } : {}),
  };
}

export function sanitizeRedirectPath(rawPath, { basePath = '/admin', fallback = '/admin/dashboard' } = {}) {
  if (typeof rawPath !== 'string') return fallback;
  const trimmed = rawPath.trim();
  if (!trimmed) return fallback;
  // Block protocol-relative URLs, absolute URLs, backslashes, or non-admin paths
  if (
    trimmed.startsWith('//') ||
    trimmed.includes('://') ||
    trimmed.includes('\\') ||
    /[\r\n]/.test(trimmed)
  ) {
    return fallback;
  }
  const normalizedBase = basePath.endsWith('/') ? basePath.slice(0, -1) : basePath;
  if (trimmed !== normalizedBase && !trimmed.startsWith(`${normalizedBase}/`)) {
    return fallback;
  }
  // Never redirect back into public auth endpoints after login
  const blocked = [
    `${normalizedBase}/login`,
    `${normalizedBase}/forgot-password`,
    `${normalizedBase}/reset-password`,
    `${normalizedBase}/access-denied`,
  ];
  const pathOnly = trimmed.split('?')[0].split('#')[0];
  if (blocked.includes(pathOnly)) {
    return fallback;
  }
  return trimmed;
}

/* =========================================================
   RFC 6238 TOTP MFA (Zero External Dependencies)
   ========================================================= */

function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function base32Decode(str) {
  const clean = String(str || '')
    .toUpperCase()
    .replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const char of clean) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret() {
  return base32Encode(crypto.randomBytes(20));
}

export function buildTotpUri({ secret, email, issuer = 'Royal Ultrasound & Hospital' }) {
  const label = encodeURIComponent(`${issuer}:${email}`);
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: 'SHA1',
    digits: '6',
    period: '30',
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

export function generateTotpCode(secret, { timestamp = Date.now(), stepSeconds = 30 } = {}) {
  const key = base32Decode(secret);
  const counter = Math.floor(timestamp / 1000 / stepSeconds);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const codeInt =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(codeInt % 1000000).padStart(6, '0');
}

export function verifyTotpCode(secret, submittedCode, { timestamp = Date.now(), window = 1 } = {}) {
  const clean = String(submittedCode || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean) || !secret) return false;
  for (let delta = -window; delta <= window; delta += 1) {
    const expected = generateTotpCode(secret, { timestamp: timestamp + delta * 30000 });
    if (timingSafeEqualStrings(clean, expected)) return true;
  }
  return false;
}
