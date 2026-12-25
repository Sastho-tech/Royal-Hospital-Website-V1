import { getDb } from '../db/database.js';
import { getClientIp } from '../utils/rateLimiter.js';

const SENSITIVE_KEY_PATTERN = /(password|passcode|secret|token|hash|cookie|authorization|mfa_secret|otp)/i;

export function sanitizeAuditMetadata(value, depth = 0) {
  if (depth > 4) return '[truncated]';
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => sanitizeAuditMetadata(item, depth + 1));
  }
  if (typeof value === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        clean[k] = '[REDACTED]';
      } else {
        clean[k] = sanitizeAuditMetadata(v, depth + 1);
      }
    }
    return clean;
  }
  if (typeof value === 'string' && value.length > 500) {
    return `${value.slice(0, 500)}…`;
  }
  return value;
}

export function logAdminActivity({
  db = getDb(),
  actorUserId = null,
  actorEmail = null,
  action,
  module,
  targetType = null,
  targetId = null,
  metadata = {},
  req = null,
  ipAddress = null,
  userAgent = null,
}) {
  if (!action || !module) return null;

  const resolvedIp = ipAddress || (req ? getClientIp(req) : null);
  const resolvedUa = userAgent || (req ? String(req.headers?.['user-agent'] || '').slice(0, 300) : null);
  const safeMeta = JSON.stringify(sanitizeAuditMetadata(metadata || {}));
  const now = new Date().toISOString();

  const stmt = db.prepare(`
    INSERT INTO admin_activity_logs (
      actor_user_id, actor_email, action, module, target_type, target_id, metadata, ip_address, user_agent, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const result = stmt.run(
    actorUserId ?? null,
    actorEmail ? String(actorEmail).slice(0, 180) : null,
    String(action),
    String(module),
    targetType ? String(targetType) : null,
    targetId !== null && targetId !== undefined ? String(targetId) : null,
    safeMeta,
    resolvedIp,
    resolvedUa,
    now
  );

  return { id: Number(result.lastInsertRowid), createdAt: now };
}

export function queryAdminActivityLogs({
  db = getDb(),
  module = '',
  action = '',
  actorUserId = null,
  search = '',
  limit = 100,
  offset = 0,
} = {}) {
  const clauses = [];
  const params = [];

  if (module && module !== 'all') {
    clauses.push('l.module = ?');
    params.push(String(module));
  }
  if (action && action !== 'all') {
    clauses.push('l.action = ?');
    params.push(String(action));
  }
  if (actorUserId) {
    clauses.push('l.actor_user_id = ?');
    params.push(Number(actorUserId));
  }
  if (search && String(search).trim()) {
    // instr() rather than LIKE: Cloudflare limits LIKE patterns to 50 bytes
    const term = String(search).trim();
    clauses.push(
      `(${['action', 'actor_email', 'target_id', 'metadata']
        .map((column) => `instr(lower(l.${column}), lower(?)) > 0`)
        .join(' OR ')})`
    );
    params.push(term, term, term, term);
  }

  const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const safeLimit = Math.min(250, Math.max(1, Number(limit) || 100));
  const safeOffset = Math.max(0, Number(offset) || 0);

  const rows = db
    .prepare(
      `
      SELECT
        l.id,
        l.actor_user_id AS actorUserId,
        COALESCE(u.full_name, l.actor_email, 'System') AS actorName,
        COALESCE(u.email, l.actor_email) AS actorEmail,
        l.action,
        l.module,
        l.target_type AS targetType,
        l.target_id AS targetId,
        l.metadata,
        l.ip_address AS ipAddress,
        l.user_agent AS userAgent,
        l.created_at AS createdAt
      FROM admin_activity_logs l
      LEFT JOIN staff_users u ON u.id = l.actor_user_id
      ${whereSql}
      ORDER BY l.created_at DESC, l.id DESC
      LIMIT ? OFFSET ?
    `
    )
    .all(...params, safeLimit, safeOffset);

  const countRow = db
    .prepare(`SELECT COUNT(*) AS total FROM admin_activity_logs l ${whereSql}`)
    .get(...params);

  return {
    total: Number(countRow?.total || 0),
    logs: rows.map((row) => {
      let parsedMeta = {};
      try {
        parsedMeta = JSON.parse(row.metadata || '{}');
      } catch {
        parsedMeta = {};
      }
      return {
        ...row,
        metadata: parsedMeta,
      };
    }),
  };
}
