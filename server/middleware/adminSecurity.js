import { getDb } from '../db/database.js';
import {
  ADMIN_SESSION_COOKIE,
  clearAdminSessionCookie,
  resolveAdminSession,
  setAdminSessionCookie,
} from '../services/adminAuthService.js';
import { logAdminActivity } from '../services/auditLogService.js';
import { hasAnyPermission, hasPermission } from '../utils/rbacDefinitions.js';
import { hashToken, parseCookies, timingSafeEqualStrings } from '../utils/securityCrypto.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function isAllowedAdminOrigin(origin, req) {
  if (!origin) return true; // Same-origin non-browser or server-to-server calls
  try {
    const parsed = new URL(origin);
    const reqHost = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();

    if (reqHost && parsed.host.toLowerCase() === reqHost) {
      return true;
    }

    const extraOrigins = String(process.env.ADMIN_ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (extraOrigins.includes(origin)) {
      return true;
    }

    // The Vite dev server runs on a different port from the API
    return (
      process.env.NODE_ENV !== 'production' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    );
  } catch {
    return false;
  }
}

/**
 * Verifies Origin header on state-changing requests to prevent cross-site form attacks.
 */
export function verifyAdminOrigin(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  const origin = req.headers.origin;
  if (origin && !isAllowedAdminOrigin(origin, req)) {
    return res.status(403).json({
      error: 'Cross-origin administrative request blocked.',
      code: 'ORIGIN_NOT_ALLOWED',
    });
  }
  return next();
}

/**
 * Enforces valid, non-expired, non-revoked HttpOnly cookie session + active staff status.
 */
export function requireAdminAuth(req, res, next) {
  const cookies = parseCookies(req.headers?.cookie || '');
  const rawToken = cookies[ADMIN_SESSION_COOKIE];
  const resolved = resolveAdminSession(getDb(), rawToken);

  if (!resolved.ok) {
    if (rawToken) {
      clearAdminSessionCookie(res, req);
    }
    return res.status(resolved.status).json({
      error: resolved.error,
      code: resolved.code,
    });
  }

  if (resolved.session.renewed) {
    setAdminSessionCookie(res, req, rawToken, resolved.session.maxAgeSeconds);
  }

  req.adminUser = resolved.user;
  req.adminSession = resolved.session;
  req.adminRawToken = rawToken;
  return next();
}

/**
 * Enforces CSRF token verification on authenticated state-changing requests.
 */
export function requireCsrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();

  const origin = req.headers.origin;
  if (origin && !isAllowedAdminOrigin(origin, req)) {
    return res.status(403).json({
      error: 'Invalid request origin.',
      code: 'CSRF_ORIGIN_MISMATCH',
    });
  }

  const submittedToken = String(req.headers['x-csrf-token'] || '').trim();
  const expectedHash = req.adminSession?.csrfTokenHash || '';

  if (!submittedToken || !expectedHash) {
    return res.status(403).json({
      error: 'Missing CSRF security token. Please refresh and try again.',
      code: 'CSRF_TOKEN_MISSING',
    });
  }

  const submittedHash = hashToken(submittedToken);
  if (!timingSafeEqualStrings(submittedHash, expectedHash)) {
    logAdminActivity({
      actorUserId: req.adminUser?.id ?? null,
      actorEmail: req.adminUser?.email ?? null,
      action: 'security.csrf_rejected',
      module: 'security',
      targetType: 'endpoint',
      targetId: `${req.method} ${req.originalUrl}`,
      metadata: {},
      req,
    });
    return res.status(403).json({
      error: 'Invalid CSRF security token.',
      code: 'CSRF_TOKEN_INVALID',
    });
  }

  return next();
}

/**
 * Backend RBAC authorization middleware: requires a single specific permission.
 */
export function requirePermission(permissionKey) {
  return (req, res, next) => {
    const user = req.adminUser;
    if (!user) {
      return res.status(401).json({ error: 'Admin authentication required.', code: 'AUTH_REQUIRED' });
    }
    if (!hasPermission(user.permissions, permissionKey)) {
      logAdminActivity({
        actorUserId: user.id,
        actorEmail: user.email,
        action: 'auth.access_denied',
        module: 'auth',
        targetType: 'permission',
        targetId: permissionKey,
        metadata: { method: req.method, path: req.originalUrl, role: user.role },
        req,
      });
      return res.status(403).json({
        error: 'Access denied. You do not have permission to perform this action.',
        code: 'FORBIDDEN',
        requiredPermission: permissionKey,
      });
    }
    return next();
  };
}

/**
 * Backend RBAC authorization middleware: requires at least one of the listed permissions.
 */
export function requireAnyPermission(permissionKeys = []) {
  return (req, res, next) => {
    const user = req.adminUser;
    if (!user) {
      return res.status(401).json({ error: 'Admin authentication required.', code: 'AUTH_REQUIRED' });
    }
    if (!hasAnyPermission(user.permissions, permissionKeys)) {
      logAdminActivity({
        actorUserId: user.id,
        actorEmail: user.email,
        action: 'auth.access_denied',
        module: 'auth',
        targetType: 'permission',
        targetId: permissionKeys.join(','),
        metadata: { method: req.method, path: req.originalUrl, role: user.role },
        req,
      });
      return res.status(403).json({
        error: 'Access denied. Insufficient role permissions.',
        code: 'FORBIDDEN',
        requiredPermissions: permissionKeys,
      });
    }
    return next();
  };
}
