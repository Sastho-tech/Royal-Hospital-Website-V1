import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb } from '../db/database.js';
import { readDb } from '../store/jsonStore.js';
import { asyncRoute } from '../utils/requestHelpers.js';
import { createSlidingWindowRateLimiter, getClientIp } from '../utils/rateLimiter.js';
import {
  buildCookieOptions,
  DUMMY_PASSWORD_HASH,
  generateSecureToken,
  hashPassword,
  hashToken,
  parseCookies,
  serializeCookie,
  verifyPassword,
} from '../utils/securityCrypto.js';

export const PATIENT_SESSION_COOKIE = 'royal_patient_session';
const PATIENT_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const patientLimiter = createSlidingWindowRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 30,
});

function setPatientCookie(res, req, rawToken) {
  const opts = buildCookieOptions(req, {
    maxAgeSeconds: Math.floor(PATIENT_SESSION_TTL_MS / 1000),
    httpOnly: true,
  });
  res.append('Set-Cookie', serializeCookie(PATIENT_SESSION_COOKIE, rawToken, opts));
}

function clearPatientCookie(res, req) {
  const opts = buildCookieOptions(req, { maxAgeSeconds: 0, httpOnly: true });
  res.append(
    'Set-Cookie',
    serializeCookie(PATIENT_SESSION_COOKIE, '', { ...opts, expires: new Date(0) })
  );
}

export function createPatientSession(db, patientId, req) {
  const id = crypto.randomUUID();
  const rawToken = generateSecureToken(32);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + PATIENT_SESSION_TTL_MS).toISOString();

  db.prepare(
    `
    INSERT INTO patient_sessions (id, patient_id, session_token_hash, ip_address, user_agent, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `
  ).run(
    id,
    Number(patientId),
    hashToken(rawToken),
    getClientIp(req),
    String(req.headers?.['user-agent'] || '').slice(0, 300),
    expiresAt,
    now.toISOString()
  );

  return { id, rawToken, expiresAt };
}

export function resolvePatientFromRequest(req, db = getDb()) {
  const cookies = parseCookies(req.headers?.cookie || '');
  const rawToken = cookies[PATIENT_SESSION_COOKIE];
  if (!rawToken) return null;

  const row = db
    .prepare(
      `
      SELECT s.id AS sessionId, s.expires_at AS expiresAt, s.revoked_at AS revokedAt,
             p.id, p.full_name AS fullName, p.phone, p.address, p.age, p.gender, p.status
      FROM patient_sessions s
      JOIN patients p ON p.id = s.patient_id
      WHERE s.session_token_hash = ?
      LIMIT 1
    `
    )
    .get(hashToken(rawToken));

  if (!row || row.revokedAt || row.status !== 'active') return null;
  if (Date.parse(row.expiresAt) <= Date.now()) return null;

  return {
    id: row.id,
    fullName: row.fullName,
    phone: row.phone,
    address: row.address,
    age: row.age,
    gender: row.gender,
    sessionId: row.sessionId,
  };
}

export function registerPatientAccount(db, payload) {
  const fullName = String(payload.fullName || '').trim();
  const phone = String(payload.phone || '').replace(/\s+/g, '').trim();
  const address = String(payload.address || '').trim();
  const gender = String(payload.gender || '').trim() || 'Prefer not to say';
  const password = String(payload.password || '');
  const confirmPassword = String(payload.confirmPassword ?? password);
  const ageRaw = payload.age;
  const age =
    ageRaw !== '' && ageRaw !== null && ageRaw !== undefined && Number.isFinite(Number(ageRaw))
      ? Math.max(0, Math.min(130, Math.floor(Number(ageRaw))))
      : null;

  if (fullName.length < 2) {
    throw new Error('Patient full name is required.');
  }
  if (!/^[0-9+\-]{7,18}$/.test(phone)) {
    throw new Error('Please enter a valid mobile phone number.');
  }
  if (address.length < 3) {
    throw new Error('Please enter patient address.');
  }
  if (password.length < 6) {
    throw new Error('Patient password must be at least 6 characters long.');
  }
  if (password !== confirmPassword) {
    throw new Error('Passwords do not match.');
  }

  const existing = db.prepare('SELECT id FROM patients WHERE phone = ?').get(phone);
  if (existing) {
    const err = new Error('A patient account with this phone number already exists. Please sign in.');
    err.status = 409;
    throw err;
  }

  const now = new Date().toISOString();
  const info = db
    .prepare(
      `
      INSERT INTO patients (full_name, phone, address, age, gender, password_hash, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)
    `
    )
    .run(fullName, phone, address, age, gender, hashPassword(password), now, now);

  const patientId = Number(info.lastInsertRowid);
  return {
    id: patientId,
    fullName,
    phone,
    address,
    age,
    gender,
    createdAt: now,
  };
}

const router = Router();

// Patient Registration (No OTP required; used during appointment booking)
router.post('/register', (req, res) => {
  try {
    const ip = getClientIp(req);
    const limit = patientLimiter.consume(`preg:${ip}`);
    if (!limit.allowed) {
      return res.status(429).json({ error: 'Too many registration requests. Please try again shortly.' });
    }

    const db = getDb();
    const patient = registerPatientAccount(db, req.body || {});
    const session = createPatientSession(db, patient.id, req);
    setPatientCookie(res, req, session.rawToken);

    return res.status(201).json({
      patient,
      expiresAt: session.expiresAt,
    });
  } catch (err) {
    return res.status(err.status || 400).json({ error: err.message || 'Patient registration failed.' });
  }
});

// Patient Sign-In (Phone + Password, completely separate from staff/admin accounts)
router.post('/login', (req, res) => {
  try {
    const ip = getClientIp(req);
    const limit = patientLimiter.consume(`plogin:${ip}`);
    if (!limit.allowed) {
      return res.status(429).json({ error: 'Too many sign-in attempts. Please wait before trying again.' });
    }

    const phone = String(req.body?.phone || '').replace(/\s+/g, '').trim();
    const password = String(req.body?.password || '');
    if (!phone || !password) {
      return res.status(401).json({ error: 'Invalid phone number or password.' });
    }

    const db = getDb();
    const row = db
      .prepare(
        `
        SELECT id, full_name AS fullName, phone, address, age, gender, password_hash AS passwordHash, status
        FROM patients
        WHERE phone = ?
        LIMIT 1
      `
      )
      .get(phone);

    if (!row) {
      verifyPassword(password, DUMMY_PASSWORD_HASH);
      return res.status(401).json({ error: 'Invalid phone number or password.' });
    }

    if (!verifyPassword(password, row.passwordHash)) {
      return res.status(401).json({ error: 'Invalid phone number or password.' });
    }

    if (row.status !== 'active') {
      return res.status(403).json({ error: 'This patient account has been disabled.' });
    }

    db.prepare('UPDATE patients SET last_login_at = ? WHERE id = ?').run(new Date().toISOString(), row.id);
    const session = createPatientSession(db, row.id, req);
    setPatientCookie(res, req, session.rawToken);

    return res.json({
      patient: {
        id: row.id,
        fullName: row.fullName,
        phone: row.phone,
        address: row.address,
        age: row.age,
        gender: row.gender,
      },
      expiresAt: session.expiresAt,
    });
  } catch {
    return res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

router.post('/logout', (req, res) => {
  const cookies = parseCookies(req.headers?.cookie || '');
  const rawToken = cookies[PATIENT_SESSION_COOKIE];
  if (rawToken) {
    getDb()
      .prepare('UPDATE patient_sessions SET revoked_at = ? WHERE session_token_hash = ? AND revoked_at IS NULL')
      .run(new Date().toISOString(), hashToken(rawToken));
  }
  clearPatientCookie(res, req);
  return res.json({ ok: true });
});

router.get('/me', (req, res) => {
  const patient = resolvePatientFromRequest(req);
  if (!patient) {
    return res.status(401).json({ authenticated: false, error: 'Patient authentication required.' });
  }
  return res.json({ authenticated: true, patient });
});

router.get('/appointments', asyncRoute(async (req, res) => {
  const patient = resolvePatientFromRequest(req);
  if (!patient) {
    return res.status(401).json({ error: 'Please sign in to view your appointments.' });
  }
  const cms = await readDb();
  // Never match by phone: accounts do not verify that the number is theirs
  const mine = cms.appointments.filter((a) => a.patientId === patient.id).reverse();
  return res.json({ appointments: mine });
}));

export default router;
