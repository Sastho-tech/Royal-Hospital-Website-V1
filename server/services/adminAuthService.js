import crypto from 'node:crypto';
import { getDb, runInTransaction } from '../db/database.js';
import {
  buildCookieOptions,
  buildTotpUri,
  DUMMY_PASSWORD_HASH,
  generateSecureToken,
  generateTotpSecret,
  hashPassword,
  hashToken,
  parseCookies,
  serializeCookie,
  validateStrongPassword,
  verifyPassword,
  verifyTotpCode,
} from '../utils/securityCrypto.js';
import { computeProgressiveLockoutMs, getClientIp } from '../utils/rateLimiter.js';
import { getDefaultAdminRoute } from '../utils/rbacDefinitions.js';
import { logAdminActivity } from './auditLogService.js';
import { dispatchPasswordResetEmail, getEmailServiceStatus } from './emailService.js';

export const ADMIN_SESSION_COOKIE = 'royal_admin_session';
export const STANDARD_SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
export const REMEMBER_ME_SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
export const RESET_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes

export class AuthError extends Error {
  constructor(message, status = 401, code = 'AUTH_ERROR', extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export function isFirstRunBootstrapAllowed() {
  if (process.env.ALLOW_FIRST_RUN_BOOTSTRAP === 'true') return true;
  if (process.env.ALLOW_FIRST_RUN_BOOTSTRAP === 'false') return false;
  return process.env.NODE_ENV !== 'production';
}

export function getAdminPortalAuthStatus(db = getDb()) {
  const superAdminCount = Number(
    db
      .prepare(
        `
        SELECT COUNT(*) AS cnt
        FROM staff_users u
        JOIN roles r ON r.id = u.role_id
        WHERE r.slug = 'super_admin'
      `
      )
      .get()?.cnt || 0
  );
  const totalStaff = Number(db.prepare('SELECT COUNT(*) AS cnt FROM staff_users').get()?.cnt || 0);
  const allowBootstrap = isFirstRunBootstrapAllowed();
  const bootstrapRequired = superAdminCount === 0 && totalStaff === 0;
  const email = getEmailServiceStatus();

  return {
    hasSuperAdmin: superAdminCount > 0,
    bootstrapRequired,
    allowBootstrap: bootstrapRequired && allowBootstrap,
    emailConfigured: email.configured,
  };
}

export function loadStaffUserWithPermissions(db = getDb(), userId) {
  const row = db
    .prepare(
      `
      SELECT
        u.id,
        u.full_name AS fullName,
        u.email,
        u.username,
        u.role_id AS roleId,
        r.slug AS roleSlug,
        r.name AS roleName,
        u.department_id AS departmentId,
        u.doctor_id AS doctorId,
        u.status,
        u.mfa_enabled AS mfaEnabled,
        u.last_login_at AS lastLoginAt,
        u.password_changed_at AS passwordChangedAt,
        u.created_at AS createdAt,
        u.updated_at AS updatedAt
      FROM staff_users u
      JOIN roles r ON r.id = u.role_id
      WHERE u.id = ?
    `
    )
    .get(Number(userId));

  if (!row) return null;

  // Merge primary role_id + any additional roles in user_roles
  const roleRows = db
    .prepare(
      `
      SELECT DISTINCT r.id, r.slug, r.name
      FROM roles r
      WHERE r.id = ?
         OR r.id IN (SELECT ur.role_id FROM user_roles ur WHERE ur.user_id = ?)
    `
    )
    .all(row.roleId, row.id);

  const permRows = db
    .prepare(
      `
      SELECT DISTINCT p.permission_key AS key
      FROM permissions p
      JOIN role_permissions rp ON rp.permission_id = p.id
      WHERE rp.role_id = ?
         OR rp.role_id IN (SELECT ur.role_id FROM user_roles ur WHERE ur.user_id = ?)
      ORDER BY p.permission_key ASC
    `
    )
    .all(row.roleId, row.id);

  const permissions = permRows.map((p) => p.key);

  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    username: row.username,
    roleId: row.roleId,
    role: row.roleSlug,
    roleName: row.roleName,
    roles: roleRows,
    departmentId: row.departmentId || null,
    doctorId: row.doctorId || null,
    status: row.status,
    mfaEnabled: Boolean(row.mfaEnabled),
    lastLoginAt: row.lastLoginAt,
    passwordChangedAt: row.passwordChangedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    permissions,
    defaultRoute: getDefaultAdminRoute(row.roleSlug, permissions),
  };
}

export function createAdminSession({ db = getDb(), userId, rememberMe = false, req = null, nowMs = Date.now() }) {
  const sessionId = crypto.randomUUID();
  const rawSessionToken = generateSecureToken(32);
  const rawCsrfToken = generateSecureToken(24);
  const ttlMs = rememberMe ? REMEMBER_ME_SESSION_TTL_MS : STANDARD_SESSION_TTL_MS;
  const nowIso = new Date(nowMs).toISOString();
  const expiresAtIso = new Date(nowMs + ttlMs).toISOString();

  db.prepare(
    `
    INSERT INTO admin_sessions (
      id, user_id, session_token_hash, csrf_token_hash, remember_me,
      ip_address, user_agent, expires_at, last_activity_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `
  ).run(
    sessionId,
    Number(userId),
    hashToken(rawSessionToken),
    hashToken(rawCsrfToken),
    rememberMe ? 1 : 0,
    req ? getClientIp(req) : null,
    req ? String(req.headers?.['user-agent'] || '').slice(0, 300) : null,
    expiresAtIso,
    nowIso,
    nowIso
  );

  return {
    sessionId,
    rawSessionToken,
    csrfToken: rawCsrfToken,
    rememberMe: Boolean(rememberMe),
    expiresAt: expiresAtIso,
    maxAgeSeconds: Math.floor(ttlMs / 1000),
  };
}

export function setAdminSessionCookie(res, req, rawSessionToken, maxAgeSeconds) {
  const opts = buildCookieOptions(req, { maxAgeSeconds, httpOnly: true });
  const header = serializeCookie(ADMIN_SESSION_COOKIE, rawSessionToken, opts);
  res.append('Set-Cookie', header);
}

export function clearAdminSessionCookie(res, req) {
  const opts = buildCookieOptions(req, { maxAgeSeconds: 0, httpOnly: true });
  const header = serializeCookie(ADMIN_SESSION_COOKIE, '', {
    ...opts,
    expires: new Date(0),
  });
  res.append('Set-Cookie', header);
}

export function revokeSessionByRawToken(db = getDb(), rawToken) {
  if (!rawToken) return false;
  const now = new Date().toISOString();
  const result = db
    .prepare('UPDATE admin_sessions SET revoked_at = ? WHERE session_token_hash = ? AND revoked_at IS NULL')
    .run(now, hashToken(rawToken));
  return Number(result.changes || 0) > 0;
}

export function revokeSessionById(db = getDb(), sessionId, userId = null) {
  const now = new Date().toISOString();
  const result = userId
    ? db
        .prepare('UPDATE admin_sessions SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL')
        .run(now, String(sessionId), Number(userId))
    : db
        .prepare('UPDATE admin_sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL')
        .run(now, String(sessionId));
  return Number(result.changes || 0) > 0;
}

export function revokeAllUserSessions(db = getDb(), userId, { exceptSessionId = null } = {}) {
  const now = new Date().toISOString();
  const result = exceptSessionId
    ? db
        .prepare(
          'UPDATE admin_sessions SET revoked_at = ? WHERE user_id = ? AND id != ? AND revoked_at IS NULL'
        )
        .run(now, Number(userId), String(exceptSessionId))
    : db
        .prepare('UPDATE admin_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL')
        .run(now, Number(userId));
  return Number(result.changes || 0);
}

export function authenticateStaffCredentials({
  db = getDb(),
  identifier,
  password,
  mfaCode = '',
  rememberMe = false,
  req = null,
  nowMs = Date.now(),
}) {
  const cleanIdentifier = String(identifier || '').trim().toLowerCase();
  if (!cleanIdentifier || typeof password !== 'string' || !password) {
    throw new AuthError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  const userRow = db
    .prepare(
      `
      SELECT id, full_name, email, username, password_hash, role_id, status,
             mfa_enabled, mfa_secret, failed_login_attempts, locked_until
      FROM staff_users
      WHERE lower(email) = ? OR lower(username) = ?
      LIMIT 1
    `
    )
    .get(cleanIdentifier, cleanIdentifier);

  // Constant-time timing protection when account does not exist
  if (!userRow) {
    verifyPassword(password, DUMMY_PASSWORD_HASH);
    logAdminActivity({
      db,
      actorUserId: null,
      actorEmail: cleanIdentifier,
      action: 'auth.login_failed',
      module: 'auth',
      targetType: 'staff_user',
      targetId: null,
      metadata: { reason: 'unknown_identifier' },
      req,
    });
    throw new AuthError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  // Progressive brute-force account lock check
  if (userRow.locked_until) {
    const lockedUntilMs = Date.parse(userRow.locked_until);
    if (Number.isFinite(lockedUntilMs) && lockedUntilMs > nowMs) {
      const retryAfterSeconds = Math.max(1, Math.ceil((lockedUntilMs - nowMs) / 1000));
      logAdminActivity({
        db,
        actorUserId: userRow.id,
        actorEmail: userRow.email,
        action: 'auth.login_throttled',
        module: 'auth',
        targetType: 'staff_user',
        targetId: String(userRow.id),
        metadata: { retryAfterSeconds },
        req,
      });
      throw new AuthError(
        `Too many login attempts. Please try again in ${Math.ceil(retryAfterSeconds / 60)} minute(s).`,
        429,
        'ACCOUNT_LOCKED',
        { retryAfterSeconds }
      );
    }
  }

  const validPassword = verifyPassword(password, userRow.password_hash);
  if (!validPassword) {
    const nextAttempts = Number(userRow.failed_login_attempts || 0) + 1;
    const lockoutMs = computeProgressiveLockoutMs(nextAttempts);
    const nextLockedUntil = lockoutMs > 0 ? new Date(nowMs + lockoutMs).toISOString() : null;

    db.prepare(
      'UPDATE staff_users SET failed_login_attempts = ?, locked_until = ?, updated_at = ? WHERE id = ?'
    ).run(nextAttempts, nextLockedUntil, new Date(nowMs).toISOString(), userRow.id);

    logAdminActivity({
      db,
      actorUserId: userRow.id,
      actorEmail: userRow.email,
      action: 'auth.login_failed',
      module: 'auth',
      targetType: 'staff_user',
      targetId: String(userRow.id),
      metadata: {
        reason: 'invalid_password',
        failedAttempts: nextAttempts,
        locked: Boolean(nextLockedUntil),
      },
      req,
    });

    if (lockoutMs > 0) {
      throw new AuthError(
        `Too many login attempts. Account temporarily locked for ${Math.ceil(lockoutMs / 60000)} minute(s).`,
        429,
        'ACCOUNT_LOCKED',
        { retryAfterSeconds: Math.ceil(lockoutMs / 1000) }
      );
    }

    throw new AuthError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  // Only reveal account disabled/suspended status AFTER password verification succeeds
  if (userRow.status === 'disabled') {
    revokeAllUserSessions(db, userRow.id);
    logAdminActivity({
      db,
      actorUserId: userRow.id,
      actorEmail: userRow.email,
      action: 'auth.login_blocked_disabled',
      module: 'auth',
      targetType: 'staff_user',
      targetId: String(userRow.id),
      metadata: { status: 'disabled' },
      req,
    });
    throw new AuthError(
      'Account has been disabled. Please contact your Hospital Super Admin.',
      403,
      'ACCOUNT_DISABLED'
    );
  }

  if (userRow.status === 'suspended') {
    revokeAllUserSessions(db, userRow.id);
    logAdminActivity({
      db,
      actorUserId: userRow.id,
      actorEmail: userRow.email,
      action: 'auth.login_blocked_suspended',
      module: 'auth',
      targetType: 'staff_user',
      targetId: String(userRow.id),
      metadata: { status: 'suspended' },
      req,
    });
    throw new AuthError(
      'Account has been suspended. Please contact your Hospital Super Admin.',
      403,
      'ACCOUNT_SUSPENDED'
    );
  }

  // Verify TOTP MFA if enabled on this staff account
  if (Number(userRow.mfa_enabled) === 1 && userRow.mfa_secret) {
    if (!String(mfaCode || '').trim()) {
      return { mfaRequired: true };
    }
    const mfaOk = verifyTotpCode(userRow.mfa_secret, mfaCode, { timestamp: nowMs });
    if (!mfaOk) {
      const nextAttempts = Number(userRow.failed_login_attempts || 0) + 1;
      const lockoutMs = computeProgressiveLockoutMs(nextAttempts);
      const nextLockedUntil = lockoutMs > 0 ? new Date(nowMs + lockoutMs).toISOString() : null;
      db.prepare(
        'UPDATE staff_users SET failed_login_attempts = ?, locked_until = ?, updated_at = ? WHERE id = ?'
      ).run(nextAttempts, nextLockedUntil, new Date(nowMs).toISOString(), userRow.id);

      logAdminActivity({
        db,
        actorUserId: userRow.id,
        actorEmail: userRow.email,
        action: 'auth.mfa_failed',
        module: 'auth',
        targetType: 'staff_user',
        targetId: String(userRow.id),
        metadata: { failedAttempts: nextAttempts },
        req,
      });

      throw new AuthError('Invalid multi-factor authentication code.', 401, 'INVALID_MFA_CODE');
    }
  }

  // Session fixation protection: invalidate any pre-existing session cookie on the incoming request
  if (req) {
    const existingCookies = parseCookies(req.headers?.cookie || '');
    if (existingCookies[ADMIN_SESSION_COOKIE]) {
      revokeSessionByRawToken(db, existingCookies[ADMIN_SESSION_COOKIE]);
    }
  }

  const nowIso = new Date(nowMs).toISOString();
  db.prepare(
    `
    UPDATE staff_users
    SET failed_login_attempts = 0, locked_until = NULL, last_login_at = ?, updated_at = ?
    WHERE id = ?
  `
  ).run(nowIso, nowIso, userRow.id);

  const session = createAdminSession({
    db,
    userId: userRow.id,
    rememberMe: Boolean(rememberMe),
    req,
    nowMs,
  });

  const user = loadStaffUserWithPermissions(db, userRow.id);

  logAdminActivity({
    db,
    actorUserId: user.id,
    actorEmail: user.email,
    action: 'auth.login_success',
    module: 'auth',
    targetType: 'admin_session',
    targetId: session.sessionId,
    metadata: { rememberMe: Boolean(rememberMe), role: user.role, mfaVerified: Boolean(user.mfaEnabled) },
    req,
  });

  return {
    mfaRequired: false,
    user,
    session,
  };
}

export function resolveAdminSession(db = getDb(), rawToken, nowMs = Date.now()) {
  if (!rawToken || typeof rawToken !== 'string') {
    return { ok: false, status: 401, code: 'AUTH_REQUIRED', error: 'Admin authentication required.' };
  }

  const tokenHash = hashToken(rawToken);
  const sessionRow = db
    .prepare(
      `
      SELECT id, user_id AS userId, csrf_token_hash AS csrfTokenHash,
             remember_me AS rememberMe, expires_at AS expiresAt,
             last_activity_at AS lastActivityAt, created_at AS createdAt,
             revoked_at AS revokedAt
      FROM admin_sessions
      WHERE session_token_hash = ?
      LIMIT 1
    `
    )
    .get(tokenHash);

  if (!sessionRow || sessionRow.revokedAt) {
    return {
      ok: false,
      status: 401,
      code: 'SESSION_INVALID',
      error: 'Session has ended or been revoked. Please sign in again.',
    };
  }

  const expiresMs = Date.parse(sessionRow.expiresAt);
  if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) {
    db.prepare('UPDATE admin_sessions SET revoked_at = ? WHERE id = ?').run(
      new Date(nowMs).toISOString(),
      sessionRow.id
    );
    return {
      ok: false,
      status: 401,
      code: 'SESSION_EXPIRED',
      error: 'Session expired. Please sign in again.',
    };
  }

  const user = loadStaffUserWithPermissions(db, sessionRow.userId);
  if (!user) {
    revokeSessionById(db, sessionRow.id);
    return { ok: false, status: 401, code: 'SESSION_INVALID', error: 'Account no longer exists.' };
  }

  if (user.status !== 'active') {
    revokeAllUserSessions(db, user.id);
    return {
      ok: false,
      status: 403,
      code: user.status === 'suspended' ? 'ACCOUNT_SUSPENDED' : 'ACCOUNT_DISABLED',
      error:
        user.status === 'suspended'
          ? 'Account has been suspended.'
          : 'Account has been disabled.',
    };
  }

  // Sliding session renewal when more than 50% of TTL has elapsed
  const ttlMs = sessionRow.rememberMe ? REMEMBER_ME_SESSION_TTL_MS : STANDARD_SESSION_TTL_MS;
  const remainingMs = expiresMs - nowMs;
  let renewed = false;
  let nextExpiresAt = sessionRow.expiresAt;
  const nowIso = new Date(nowMs).toISOString();

  if (remainingMs < ttlMs / 2) {
    nextExpiresAt = new Date(nowMs + ttlMs).toISOString();
    db.prepare('UPDATE admin_sessions SET expires_at = ?, last_activity_at = ? WHERE id = ?').run(
      nextExpiresAt,
      nowIso,
      sessionRow.id
    );
    renewed = true;
  } else {
    db.prepare('UPDATE admin_sessions SET last_activity_at = ? WHERE id = ?').run(nowIso, sessionRow.id);
  }

  return {
    ok: true,
    user,
    session: {
      id: sessionRow.id,
      csrfTokenHash: sessionRow.csrfTokenHash,
      rememberMe: Boolean(sessionRow.rememberMe),
      expiresAt: nextExpiresAt,
      maxAgeSeconds: Math.floor(ttlMs / 1000),
      renewed,
    },
  };
}

export async function initiatePasswordReset({
  db = getDb(),
  email,
  req = null,
  actorUser = null,
  nowMs = Date.now(),
}) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { created: false, emailResult: null };
  }

  const user = db
    .prepare('SELECT id, full_name AS fullName, email, status FROM staff_users WHERE lower(email) = ? LIMIT 1')
    .get(cleanEmail);

  if (!user || user.status !== 'active') {
    logAdminActivity({
      db,
      actorUserId: actorUser?.id ?? null,
      actorEmail: actorUser?.email ?? cleanEmail,
      action: 'auth.password_reset_ignored',
      module: 'auth',
      targetType: 'staff_user',
      targetId: user ? String(user.id) : null,
      metadata: { reason: user ? `account_${user.status}` : 'no_matching_account' },
      req,
    });
    return { created: false, emailResult: null };
  }

  // Invalidate any previous unused reset tokens for this user
  const nowIso = new Date(nowMs).toISOString();
  db.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL').run(
    nowIso,
    user.id
  );

  const rawToken = generateSecureToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(nowMs + RESET_TOKEN_TTL_MS).toISOString();

  db.prepare(
    `
    INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, requested_ip, created_at)
    VALUES (?, ?, ?, ?, ?)
  `
  ).run(user.id, tokenHash, expiresAt, req ? getClientIp(req) : null, nowIso);

  const basePortalUrl = (
    process.env.ADMIN_PORTAL_URL ||
    (req?.headers?.origin ? `${req.headers.origin}/admin` : 'http://localhost:3000/admin')
  ).replace(/\/$/, '');
  const resetUrl = `${basePortalUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;

  const emailResult = await dispatchPasswordResetEmail({
    toEmail: user.email,
    recipientName: user.fullName,
    resetUrl,
    expiresMinutes: Math.round(RESET_TOKEN_TTL_MS / 60000),
  });

  logAdminActivity({
    db,
    actorUserId: actorUser?.id ?? user.id,
    actorEmail: actorUser?.email ?? user.email,
    action: actorUser ? 'staff.password_reset_triggered' : 'auth.password_reset_requested',
    module: actorUser ? 'staff' : 'auth',
    targetType: 'staff_user',
    targetId: String(user.id),
    metadata: {
      deliveryStatus: emailResult.status,
      expiresAt,
    },
    req,
  });

  return {
    created: true,
    rawToken,
    resetUrl,
    expiresAt,
    emailResult,
  };
}

export function completePasswordReset({ db = getDb(), token, newPassword, req = null, nowMs = Date.now() }) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) {
    throw new AuthError('Password reset token is required.', 400, 'INVALID_RESET_TOKEN');
  }

  const pwCheck = validateStrongPassword(newPassword, { minLength: 10, requireComplexity: true });
  if (!pwCheck.valid) {
    throw new AuthError(pwCheck.errors.join(' '), 400, 'WEAK_PASSWORD');
  }

  const tokenHash = hashToken(cleanToken);
  const tokenRow = db
    .prepare(
      `
      SELECT t.id, t.user_id AS userId, t.expires_at AS expiresAt, t.used_at AS usedAt,
             u.email, u.status
      FROM password_reset_tokens t
      JOIN staff_users u ON u.id = t.user_id
      WHERE t.token_hash = ?
      LIMIT 1
    `
    )
    .get(tokenHash);

  if (!tokenRow || tokenRow.usedAt) {
    throw new AuthError(
      'This password reset link is invalid or has already been used.',
      400,
      'INVALID_RESET_TOKEN'
    );
  }

  const expiresMs = Date.parse(tokenRow.expiresAt);
  if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) {
    throw new AuthError(
      'This password reset link has expired. Please request a new reset link.',
      400,
      'EXPIRED_RESET_TOKEN'
    );
  }

  if (tokenRow.status !== 'active') {
    throw new AuthError(
      'This account is currently disabled or suspended and cannot reset its password.',
      403,
      'ACCOUNT_INACTIVE'
    );
  }

  const nowIso = new Date(nowMs).toISOString();
  const nextHash = hashPassword(newPassword);

  runInTransaction(db, () => {
    db.prepare(
      `
      UPDATE staff_users
      SET password_hash = ?, password_changed_at = ?, failed_login_attempts = 0,
          locked_until = NULL, updated_at = ?
      WHERE id = ?
    `
    ).run(nextHash, nowIso, nowIso, tokenRow.userId);

    db.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE id = ?').run(nowIso, tokenRow.id);
    // Revoke all existing sessions after password recovery
    revokeAllUserSessions(db, tokenRow.userId);

    logAdminActivity({
      db,
      actorUserId: tokenRow.userId,
      actorEmail: tokenRow.email,
      action: 'auth.password_reset_completed',
      module: 'auth',
      targetType: 'staff_user',
      targetId: String(tokenRow.userId),
      metadata: { sessionsRevoked: true },
      req,
    });
  });

  return { ok: true };
}

export function changeStaffPassword({
  db = getDb(),
  userId,
  currentPassword,
  newPassword,
  currentSessionId = null,
  req = null,
}) {
  const row = db
    .prepare('SELECT id, email, password_hash AS passwordHash FROM staff_users WHERE id = ?')
    .get(Number(userId));
  if (!row) {
    throw new AuthError('Account not found.', 404, 'USER_NOT_FOUND');
  }

  if (!verifyPassword(currentPassword, row.passwordHash)) {
    logAdminActivity({
      db,
      actorUserId: row.id,
      actorEmail: row.email,
      action: 'auth.password_change_failed',
      module: 'auth',
      targetType: 'staff_user',
      targetId: String(row.id),
      metadata: { reason: 'current_password_mismatch' },
      req,
    });
    throw new AuthError('Current password is incorrect.', 400, 'INVALID_CURRENT_PASSWORD');
  }

  if (currentPassword === newPassword) {
    throw new AuthError('New password must be different from your current password.', 400, 'PASSWORD_REUSED');
  }

  const pwCheck = validateStrongPassword(newPassword, { minLength: 10, requireComplexity: true });
  if (!pwCheck.valid) {
    throw new AuthError(pwCheck.errors.join(' '), 400, 'WEAK_PASSWORD');
  }

  const nowIso = new Date().toISOString();
  const nextHash = hashPassword(newPassword);

  db.prepare(
    'UPDATE staff_users SET password_hash = ?, password_changed_at = ?, updated_at = ? WHERE id = ?'
  ).run(nextHash, nowIso, nowIso, row.id);

  // Revoke all other active sessions on password change
  const revokedCount = revokeAllUserSessions(db, row.id, { exceptSessionId: currentSessionId });

  logAdminActivity({
    db,
    actorUserId: row.id,
    actorEmail: row.email,
    action: 'auth.password_changed',
    module: 'auth',
    targetType: 'staff_user',
    targetId: String(row.id),
    metadata: { otherSessionsRevoked: revokedCount },
    req,
  });

  return { ok: true, revokedOtherSessions: revokedCount };
}

export function generateMfaEnrollment({ db = getDb(), userId }) {
  const user = db.prepare('SELECT id, email, mfa_enabled AS mfaEnabled FROM staff_users WHERE id = ?').get(Number(userId));
  if (!user) throw new AuthError('Account not found.', 404, 'USER_NOT_FOUND');

  const secret = generateTotpSecret();
  const otpauthUri = buildTotpUri({ secret, email: user.email });
  db.prepare('UPDATE staff_users SET mfa_secret = ?, updated_at = ? WHERE id = ?').run(
    secret,
    new Date().toISOString(),
    user.id
  );
  return { secret, otpauthUri, mfaEnabled: Boolean(user.mfaEnabled) };
}

export function enableStaffMfa({ db = getDb(), userId, code, req = null }) {
  const user = db
    .prepare('SELECT id, email, mfa_secret AS mfaSecret FROM staff_users WHERE id = ?')
    .get(Number(userId));
  if (!user || !user.mfaSecret) {
    throw new AuthError('Generate an MFA secret before enabling MFA.', 400, 'MFA_NOT_INITIALIZED');
  }
  if (!verifyTotpCode(user.mfaSecret, code)) {
    throw new AuthError('Verification code is invalid. Check your authenticator app.', 400, 'INVALID_MFA_CODE');
  }

  db.prepare('UPDATE staff_users SET mfa_enabled = 1, updated_at = ? WHERE id = ?').run(
    new Date().toISOString(),
    user.id
  );

  logAdminActivity({
    db,
    actorUserId: user.id,
    actorEmail: user.email,
    action: 'security.mfa_enabled',
    module: 'security',
    targetType: 'staff_user',
    targetId: String(user.id),
    metadata: { method: 'totp' },
    req,
  });

  return { mfaEnabled: true };
}

export function disableStaffMfa({ db = getDb(), userId, currentPassword, req = null }) {
  const user = db
    .prepare('SELECT id, email, password_hash AS passwordHash FROM staff_users WHERE id = ?')
    .get(Number(userId));
  if (!user) throw new AuthError('Account not found.', 404, 'USER_NOT_FOUND');
  if (!verifyPassword(currentPassword, user.passwordHash)) {
    throw new AuthError('Current password is required to disable MFA.', 400, 'INVALID_CURRENT_PASSWORD');
  }

  db.prepare('UPDATE staff_users SET mfa_enabled = 0, mfa_secret = NULL, updated_at = ? WHERE id = ?').run(
    new Date().toISOString(),
    user.id
  );

  logAdminActivity({
    db,
    actorUserId: user.id,
    actorEmail: user.email,
    action: 'security.mfa_disabled',
    module: 'security',
    targetType: 'staff_user',
    targetId: String(user.id),
    metadata: {},
    req,
  });

  return { mfaEnabled: false };
}

export function listSessionsForUser(db = getDb(), userId, currentSessionId = null) {
  const rows = db
    .prepare(
      `
      SELECT id, remember_me AS rememberMe, ip_address AS ipAddress,
             user_agent AS userAgent, expires_at AS expiresAt,
             last_activity_at AS lastActivityAt, created_at AS createdAt
      FROM admin_sessions
      WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?
      ORDER BY last_activity_at DESC
    `
    )
    .all(Number(userId), new Date().toISOString());

  return rows.map((row) => ({
    ...row,
    rememberMe: Boolean(row.rememberMe),
    isCurrent: row.id === currentSessionId,
  }));
}
