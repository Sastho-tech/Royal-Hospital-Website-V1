import { Router } from 'express';
import { getDb, runInTransaction } from '../db/database.js';
import { readDb } from '../store/jsonStore.js';
import {
  requireAdminAuth,
  requireCsrfProtection,
  requirePermission,
  verifyAdminOrigin,
} from '../middleware/adminSecurity.js';
import {
  initiatePasswordReset,
  loadStaffUserWithPermissions,
  revokeAllUserSessions,
} from '../services/adminAuthService.js';
import { logAdminActivity, queryAdminActivityLogs } from '../services/auditLogService.js';
import { getEmailServiceStatus } from '../services/emailService.js';
import { hashPassword, validateStrongPassword } from '../utils/securityCrypto.js';

const router = Router();

router.use(verifyAdminOrigin);
router.use(requireAdminAuth);
router.use(requireCsrfProtection);

function sanitizeStaffListRow(row) {
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    username: row.username,
    roleId: row.roleId,
    role: row.roleSlug,
    roleName: row.roleName,
    departmentId: row.departmentId || null,
    doctorId: row.doctorId || null,
    status: row.status,
    mfaEnabled: Boolean(row.mfaEnabled),
    activeSessions: Number(row.activeSessions || 0),
    lastLoginAt: row.lastLoginAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function countActiveSuperAdmins(db) {
  return Number(
    db
      .prepare(
        `
        SELECT COUNT(*) AS cnt
        FROM staff_users u
        JOIN roles r ON r.id = u.role_id
        WHERE r.slug = 'super_admin' AND u.status = 'active'
      `
      )
      .get()?.cnt || 0
  );
}

/* =========================================================
   Staff Account Management (/api/admin/users)
   ========================================================= */

router.get('/users', requirePermission('staff.view'), (_req, res) => {
  try {
    const db = getDb();
    const nowIso = new Date().toISOString();
    const rows = db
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
          u.created_at AS createdAt,
          u.updated_at AS updatedAt,
          (
            SELECT COUNT(*) FROM admin_sessions s
            WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at > ?
          ) AS activeSessions
        FROM staff_users u
        JOIN roles r ON r.id = u.role_id
        ORDER BY u.created_at ASC
      `
      )
      .all(nowIso);

    const roles = db
      .prepare('SELECT id, slug, name, description, is_system_role AS isSystemRole FROM roles ORDER BY id ASC')
      .all()
      .map((r) => ({ ...r, isSystemRole: Boolean(r.isSystemRole) }));

    return res.json({ users: rows.map(sanitizeStaffListRow), roles });
  } catch {
    return res.status(500).json({ error: 'Failed to load staff accounts.' });
  }
});

router.get('/users/:id', requirePermission('staff.view'), (req, res) => {
  const user = loadStaffUserWithPermissions(getDb(), req.params.id);
  if (!user) return res.status(404).json({ error: 'Staff account not found.' });
  return res.json({ user });
});

router.post('/users', requirePermission('staff.create'), (req, res) => {
  try {
    const db = getDb();
    const body = req.body || {};
    const fullName = String(body.fullName || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    const roleSlugOrId = body.roleId ?? body.role ?? '';
    const departmentId = body.departmentId ? String(body.departmentId).trim() : null;
    const doctorId = body.doctorId ? String(body.doctorId).trim() : null;

    if (fullName.length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'A valid staff email address is required.' });
    }
    if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
      return res.status(400).json({
        error: 'Username must be 3–40 characters using letters, numbers, dot, underscore, or hyphen.',
      });
    }

    const pwCheck = validateStrongPassword(password, { minLength: 10, requireComplexity: true });
    if (!pwCheck.valid) {
      return res.status(400).json({ error: pwCheck.errors.join(' ') });
    }

    const roleRow = Number.isInteger(Number(roleSlugOrId)) && String(roleSlugOrId).trim() !== ''
      ? db.prepare('SELECT id, slug, name FROM roles WHERE id = ?').get(Number(roleSlugOrId))
      : db.prepare('SELECT id, slug, name FROM roles WHERE slug = ?').get(String(roleSlugOrId));

    if (!roleRow) {
      return res.status(400).json({ error: 'Please select a valid staff role.' });
    }

    // Prevent role escalation: only a Super Admin can create another Super Admin
    if (roleRow.slug === 'super_admin' && req.adminUser.role !== 'super_admin') {
      return res.status(403).json({
        error: 'Only a Super Admin can assign the Super Admin role.',
        code: 'ROLE_ESCALATION_BLOCKED',
      });
    }

    const duplicate = db
      .prepare('SELECT id FROM staff_users WHERE lower(email) = ? OR lower(username) = ? LIMIT 1')
      .get(email, username);
    if (duplicate) {
      return res.status(409).json({ error: 'A staff account with that email or username already exists.' });
    }

    const now = new Date().toISOString();
    const passwordHash = hashPassword(password);

    let userId;
    runInTransaction(db, () => {
      const info = db
        .prepare(
          `
          INSERT INTO staff_users (
            full_name, email, username, password_hash, role_id,
            department_id, doctor_id, status, password_changed_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)
        `
        )
        .run(fullName, email, username, passwordHash, roleRow.id, departmentId, doctorId, now, now, now);

      userId = Number(info.lastInsertRowid);
      db.prepare('INSERT INTO user_roles (user_id, role_id, assigned_at) VALUES (?, ?, ?)').run(
        userId,
        roleRow.id,
        now
      );

      logAdminActivity({
        db,
        actorUserId: req.adminUser.id,
        actorEmail: req.adminUser.email,
        action: 'staff.created',
        module: 'staff',
        targetType: 'staff_user',
        targetId: String(userId),
        metadata: { email, username, role: roleRow.slug, departmentId, doctorId },
        req,
      });
    });

    return res.status(201).json({ user: loadStaffUserWithPermissions(db, userId) });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to create staff account.' });
  }
});

router.patch('/users/:id', requirePermission('staff.update'), (req, res) => {
  try {
    const db = getDb();
    const targetId = Number(req.params.id);
    const existing = loadStaffUserWithPermissions(db, targetId);
    if (!existing) {
      return res.status(404).json({ error: 'Staff account not found.' });
    }

    const body = req.body || {};
    const nextName =
      typeof body.fullName === 'string' && body.fullName.trim().length >= 2
        ? body.fullName.trim()
        : existing.fullName;
    const nextDepartmentId =
      body.departmentId !== undefined
        ? body.departmentId
          ? String(body.departmentId).trim()
          : null
        : existing.departmentId;
    const nextDoctorId =
      body.doctorId !== undefined
        ? body.doctorId
          ? String(body.doctorId).trim()
          : null
        : existing.doctorId;

    let nextRole = { id: existing.roleId, slug: existing.role, name: existing.roleName };
    const roleChanged = body.roleId !== undefined || body.role !== undefined;

    if (roleChanged) {
      const requested = body.roleId ?? body.role;
      const foundRole =
        Number.isInteger(Number(requested)) && String(requested).trim() !== ''
          ? db.prepare('SELECT id, slug, name FROM roles WHERE id = ?').get(Number(requested))
          : db.prepare('SELECT id, slug, name FROM roles WHERE slug = ?').get(String(requested));
      if (!foundRole) {
        return res.status(400).json({ error: 'Selected role does not exist.' });
      }
      if (
        (foundRole.slug === 'super_admin' || existing.role === 'super_admin') &&
        req.adminUser.role !== 'super_admin'
      ) {
        return res.status(403).json({
          error: 'Only a Super Admin can modify Super Admin role assignments.',
          code: 'ROLE_ESCALATION_BLOCKED',
        });
      }
      if (existing.role === 'super_admin' && foundRole.slug !== 'super_admin' && countActiveSuperAdmins(db) <= 1) {
        return res.status(400).json({
          error: 'Cannot demote the last active Super Admin account.',
        });
      }
      nextRole = foundRole;
    }

    const now = new Date().toISOString();
    runInTransaction(db, () => {
      db.prepare(
        `
        UPDATE staff_users
        SET full_name = ?, role_id = ?, department_id = ?, doctor_id = ?, updated_at = ?
        WHERE id = ?
      `
      ).run(nextName, nextRole.id, nextDepartmentId, nextDoctorId, now, targetId);

      if (nextRole.id !== existing.roleId) {
        db.prepare('DELETE FROM user_roles WHERE user_id = ?').run(targetId);
        db.prepare('INSERT INTO user_roles (user_id, role_id, assigned_at) VALUES (?, ?, ?)').run(
          targetId,
          nextRole.id,
          now
        );
      }

      logAdminActivity({
        db,
        actorUserId: req.adminUser.id,
        actorEmail: req.adminUser.email,
        action: nextRole.id !== existing.roleId ? 'staff.role_changed' : 'staff.updated',
        module: 'staff',
        targetType: 'staff_user',
        targetId: String(targetId),
        metadata: {
          previousRole: existing.role,
          newRole: nextRole.slug,
          departmentId: nextDepartmentId,
          doctorId: nextDoctorId,
        },
        req,
      });
    });

    return res.json({ user: loadStaffUserWithPermissions(db, targetId) });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to update staff account.' });
  }
});

function changeStaffAccountStatus(statusValue, auditAction) {
  return (req, res) => {
    const db = getDb();
    const targetId = Number(req.params.id);
    const existing = loadStaffUserWithPermissions(db, targetId);
    if (!existing) {
      return res.status(404).json({ error: 'Staff account not found.' });
    }

    if (targetId === req.adminUser.id && statusValue !== 'active') {
      return res.status(400).json({ error: 'You cannot disable or suspend your own active account.' });
    }
    if (existing.role === 'super_admin' && req.adminUser.role !== 'super_admin') {
      return res.status(403).json({ error: 'Only a Super Admin can modify a Super Admin account.' });
    }
    if (
      existing.role === 'super_admin' &&
      existing.status === 'active' &&
      statusValue !== 'active' &&
      countActiveSuperAdmins(db) <= 1
    ) {
      return res.status(400).json({ error: 'Cannot disable or suspend the last active Super Admin.' });
    }

    const now = new Date().toISOString();
    db.prepare(
      'UPDATE staff_users SET status = ?, failed_login_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = ?'
    ).run(statusValue, now, targetId);

    let revokedSessions = 0;
    if (statusValue !== 'active') {
      revokedSessions = revokeAllUserSessions(db, targetId);
    }

    logAdminActivity({
      db,
      actorUserId: req.adminUser.id,
      actorEmail: req.adminUser.email,
      action: auditAction,
      module: 'staff',
      targetType: 'staff_user',
      targetId: String(targetId),
      metadata: { targetEmail: existing.email, newStatus: statusValue, revokedSessions },
      req,
    });

    return res.json({ user: loadStaffUserWithPermissions(db, targetId), revokedSessions });
  };
}

router.post('/users/:id/disable', requirePermission('staff.disable'), changeStaffAccountStatus('disabled', 'staff.disabled'));
router.post('/users/:id/suspend', requirePermission('staff.disable'), changeStaffAccountStatus('suspended', 'staff.suspended'));
router.post('/users/:id/activate', requirePermission('staff.disable'), changeStaffAccountStatus('active', 'staff.activated'));

router.post('/users/:id/revoke-sessions', requirePermission('staff.disable'), (req, res) => {
  const db = getDb();
  const targetId = Number(req.params.id);
  const existing = loadStaffUserWithPermissions(db, targetId);
  if (!existing) {
    return res.status(404).json({ error: 'Staff account not found.' });
  }
  const revokedCount = revokeAllUserSessions(db, targetId);
  logAdminActivity({
    db,
    actorUserId: req.adminUser.id,
    actorEmail: req.adminUser.email,
    action: 'staff.sessions_revoked',
    module: 'staff',
    targetType: 'staff_user',
    targetId: String(targetId),
    metadata: { targetEmail: existing.email, revokedCount },
    req,
  });
  return res.json({ ok: true, revokedCount });
});

router.post('/users/:id/trigger-password-reset', requirePermission('staff.update'), async (req, res) => {
  try {
    const db = getDb();
    const targetId = Number(req.params.id);
    const existing = loadStaffUserWithPermissions(db, targetId);
    if (!existing) {
      return res.status(404).json({ error: 'Staff account not found.' });
    }
    if (existing.status !== 'active') {
      return res.status(400).json({ error: 'Activate the account before triggering password recovery.' });
    }

    const result = await initiatePasswordReset({
      db,
      email: existing.email,
      req,
      actorUser: req.adminUser,
    });

    const emailStatus = getEmailServiceStatus();
    return res.json({
      ok: true,
      emailDelivered: Boolean(result.emailResult?.delivered),
      deliveryStatus: result.emailResult?.status || 'smtp_not_configured',
      expiresAt: result.expiresAt,
      // Only return one-time handoff URL to an authenticated Super Admin when SMTP is unconfigured
      manualHandoffUrl: !emailStatus.configured ? result.resetUrl : null,
      notice: emailStatus.configured
        ? result.emailResult?.message
        : 'SMTP email is not configured. Share this single-use reset link securely with the staff member (expires in 30 minutes).',
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to trigger password reset.' });
  }
});

/* =========================================================
   RBAC Roles & Permissions Management (/api/admin/roles)
   ========================================================= */

router.get('/roles', requirePermission('roles.manage'), (_req, res) => {
  const db = getDb();
  const roles = db
    .prepare(
      `
      SELECT r.id, r.slug, r.name, r.description, r.is_system_role AS isSystemRole,
             (SELECT COUNT(*) FROM staff_users u WHERE u.role_id = r.id) AS userCount
      FROM roles r
      ORDER BY r.id ASC
    `
    )
    .all();

  const permissions = db
    .prepare('SELECT id, permission_key AS key, module, description FROM permissions ORDER BY module, permission_key')
    .all();

  const rolePermsStmt = db.prepare(`
    SELECT p.permission_key AS key
    FROM role_permissions rp
    JOIN permissions p ON p.id = rp.permission_id
    WHERE rp.role_id = ?
    ORDER BY p.permission_key ASC
  `);

  const hydratedRoles = roles.map((role) => ({
    ...role,
    isSystemRole: Boolean(role.isSystemRole),
    userCount: Number(role.userCount || 0),
    permissions: rolePermsStmt.all(role.id).map((p) => p.key),
  }));

  return res.json({ roles: hydratedRoles, permissions });
});

router.post('/roles', requirePermission('roles.manage'), (req, res) => {
  try {
    const db = getDb();
    const { name = '', description = '', permissions = [] } = req.body || {};
    const cleanName = String(name).trim();
    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Role name must be at least 2 characters.' });
    }
    const slug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!slug) {
      return res.status(400).json({ error: 'Invalid role name.' });
    }

    const exists = db.prepare('SELECT id FROM roles WHERE slug = ? OR lower(name) = ?').get(slug, cleanName.toLowerCase());
    if (exists) {
      return res.status(409).json({ error: 'A role with that name already exists.' });
    }

    const now = new Date().toISOString();
    const permKeys = Array.isArray(permissions) ? [...new Set(permissions.map(String))] : [];

    let roleId;
    runInTransaction(db, () => {
      const info = db
        .prepare(
          'INSERT INTO roles (slug, name, description, is_system_role, created_at, updated_at) VALUES (?, ?, ?, 0, ?, ?)'
        )
        .run(slug, cleanName, String(description || '').trim(), now, now);
      roleId = Number(info.lastInsertRowid);

      const findPerm = db.prepare('SELECT id FROM permissions WHERE permission_key = ?');
      const addPerm = db.prepare('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)');
      for (const key of permKeys) {
        const permRow = findPerm.get(key);
        if (permRow) addPerm.run(roleId, permRow.id);
      }

      logAdminActivity({
        db,
        actorUserId: req.adminUser.id,
        actorEmail: req.adminUser.email,
        action: 'role.created',
        module: 'roles',
        targetType: 'role',
        targetId: slug,
        metadata: { name: cleanName, permissionCount: permKeys.length },
        req,
      });
    });

    return res.status(201).json({
      role: { id: roleId, slug, name: cleanName, description: String(description || '').trim(), isSystemRole: false, permissions: permKeys },
    });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to create role.' });
  }
});

router.patch('/roles/:id/permissions', requirePermission('roles.manage'), (req, res) => {
  try {
    const db = getDb();
    const roleId = Number(req.params.id);
    const role = db.prepare('SELECT id, slug, name FROM roles WHERE id = ?').get(roleId);
    if (!role) {
      return res.status(404).json({ error: 'Role not found.' });
    }
    if (role.slug === 'super_admin') {
      return res.status(400).json({ error: 'Super Admin permissions are locked to full system authority.' });
    }

    const permKeys = Array.isArray(req.body?.permissions)
      ? [...new Set(req.body.permissions.map(String))]
      : null;
    if (!permKeys) {
      return res.status(400).json({ error: 'permissions array is required.' });
    }

    const now = new Date().toISOString();
    const validKeys = [];
    runInTransaction(db, () => {
      db.prepare('DELETE FROM role_permissions WHERE role_id = ?').run(roleId);
      const findPerm = db.prepare('SELECT id, permission_key AS key FROM permissions WHERE permission_key = ?');
      const addPerm = db.prepare('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)');
      for (const key of permKeys) {
        const row = findPerm.get(key);
        if (row) {
          addPerm.run(roleId, row.id);
          validKeys.push(row.key);
        }
      }
      db.prepare('UPDATE roles SET updated_at = ? WHERE id = ?').run(now, roleId);

      logAdminActivity({
        db,
        actorUserId: req.adminUser.id,
        actorEmail: req.adminUser.email,
        action: 'role.permissions_updated',
        module: 'roles',
        targetType: 'role',
        targetId: role.slug,
        metadata: { roleName: role.name, permissions: validKeys },
        req,
      });
    });

    return res.json({ roleId, slug: role.slug, permissions: validKeys });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to update role permissions.' });
  }
});

/* =========================================================
   Audit Activity Logs (/api/admin/activity-logs)
   ========================================================= */

router.get('/activity-logs', requirePermission('audit_logs.view'), (req, res) => {
  try {
    const { module = '', action = '', search = '', limit = 100, offset = 0 } = req.query;
    const result = queryAdminActivityLogs({
      db: getDb(),
      module: String(module),
      action: String(action),
      search: String(search),
      limit: Number(limit) || 100,
      offset: Number(offset) || 0,
    });
    return res.json(result);
  } catch {
    return res.status(500).json({ error: 'Failed to load activity logs.' });
  }
});

/* =========================================================
   Administrative Security Settings (/api/admin/settings)
   ========================================================= */

router.get('/settings', requirePermission('settings.manage'), (_req, res) => {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const activeSessionCount = Number(
    db
      .prepare('SELECT COUNT(*) AS cnt FROM admin_sessions WHERE revoked_at IS NULL AND expires_at > ?')
      .get(nowIso)?.cnt || 0
  );
  const staffSummary = db
    .prepare(
      `
      SELECT status, COUNT(*) AS cnt
      FROM staff_users
      GROUP BY status
    `
    )
    .all();

  const mfaAdopted = Number(
    db.prepare('SELECT COUNT(*) AS cnt FROM staff_users WHERE mfa_enabled = 1').get()?.cnt || 0
  );

  return res.json({
    security: {
      passwordHashing: 'scrypt (N=16384, r=8, p=1, 64-byte key)',
      sessionTransport: 'HttpOnly Cookie + Server-Verified CSRF Token',
      standardSessionHours: 8,
      rememberMeDays: 14,
      resetTokenMinutes: 30,
      progressiveLockoutPolicy: '5 failures: 5m · 8 failures: 15m · 10+ failures: 30m',
      activeSessionCount,
      mfaAdoptedCount: mfaAdopted,
      staffByStatus: staffSummary,
    },
    email: getEmailServiceStatus(),
  });
});

/* =========================================================
   Authorized Patients Directory (/api/admin/patients)
   ========================================================= */

router.get('/patients', requirePermission('patients.view'), (req, res) => {
  const db = getDb();
  const q = String(req.query.search || '').trim();
  const rows = q
    ? db
        .prepare(
          `
          SELECT id, full_name AS fullName, phone, address, age, gender, status,
                 last_login_at AS lastLoginAt, created_at AS createdAt
          FROM patients
          WHERE instr(lower(full_name), lower(?)) > 0
             OR instr(lower(phone), lower(?)) > 0
             OR instr(lower(address), lower(?)) > 0
          ORDER BY created_at DESC
          LIMIT 200
        `
        )
        .all(q, q, q)
    : db
        .prepare(
          `
          SELECT id, full_name AS fullName, phone, address, age, gender, status,
                 last_login_at AS lastLoginAt, created_at AS createdAt
          FROM patients
          ORDER BY created_at DESC
          LIMIT 200
        `
        )
        .all();

  return res.json({ total: rows.length, patients: rows });
});

router.post('/patients', requirePermission('patients.create'), (req, res) => {
  try {
    const db = getDb();
    const { fullName = '', phone = '', address = '', age = '', gender = 'Prefer not to say', password = '' } =
      req.body || {};
    const cleanName = String(fullName).trim();
    const cleanPhone = String(phone).replace(/\s+/g, '').trim();
    if (cleanName.length < 2 || cleanPhone.length < 7) {
      return res.status(400).json({ error: 'Patient full name and valid phone number are required.' });
    }
    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ error: 'Initial patient password must be at least 6 characters.' });
    }

    const exists = db.prepare('SELECT id FROM patients WHERE phone = ?').get(cleanPhone);
    if (exists) {
      return res.status(409).json({ error: 'A patient with this phone number is already registered.' });
    }

    const now = new Date().toISOString();
    const parsedAge = age !== '' && Number.isFinite(Number(age)) ? Math.max(0, Math.min(130, Number(age))) : null;
    const info = db
      .prepare(
        `
        INSERT INTO patients (full_name, phone, address, age, gender, password_hash, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)
      `
      )
      .run(
        cleanName,
        cleanPhone,
        String(address || '').trim(),
        parsedAge,
        String(gender || 'Prefer not to say').trim(),
        hashPassword(password),
        now,
        now
      );

    const patientId = Number(info.lastInsertRowid);
    logAdminActivity({
      db,
      actorUserId: req.adminUser.id,
      actorEmail: req.adminUser.email,
      action: 'patient.registered_by_staff',
      module: 'patients',
      targetType: 'patient',
      targetId: String(patientId),
      metadata: { phone: cleanPhone },
      req,
    });

    const created = db
      .prepare(
        'SELECT id, full_name AS fullName, phone, address, age, gender, status, created_at AS createdAt FROM patients WHERE id = ?'
      )
      .get(patientId);
    return res.status(201).json({ patient: created });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to register patient.' });
  }
});

router.patch('/patients/:id', requirePermission('patients.update'), (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const existing = db
    .prepare('SELECT id, full_name AS fullName, phone, address, age, gender, status FROM patients WHERE id = ?')
    .get(id);
  if (!existing) return res.status(404).json({ error: 'Patient not found.' });

  const body = req.body || {};
  const nextName = typeof body.fullName === 'string' && body.fullName.trim() ? body.fullName.trim() : existing.fullName;
  const nextAddress = typeof body.address === 'string' ? body.address.trim() : existing.address;
  const nextGender = typeof body.gender === 'string' && body.gender.trim() ? body.gender.trim() : existing.gender;
  const nextAge =
    body.age !== undefined
      ? body.age === '' || body.age === null
        ? null
        : Math.max(0, Math.min(130, Number(body.age)))
      : existing.age;
  const nextStatus = body.status === 'disabled' ? 'disabled' : body.status === 'active' ? 'active' : existing.status;

  db.prepare(
    'UPDATE patients SET full_name = ?, address = ?, age = ?, gender = ?, status = ?, updated_at = ? WHERE id = ?'
  ).run(nextName, nextAddress, nextAge, nextGender, nextStatus, new Date().toISOString(), id);

  logAdminActivity({
    db,
    actorUserId: req.adminUser.id,
    actorEmail: req.adminUser.email,
    action: 'patient.updated',
    module: 'patients',
    targetType: 'patient',
    targetId: String(id),
    metadata: { status: nextStatus },
    req,
  });

  const updated = db
    .prepare(
      'SELECT id, full_name AS fullName, phone, address, age, gender, status, created_at AS createdAt FROM patients WHERE id = ?'
    )
    .get(id);
  return res.json({ patient: updated });
});

/* =========================================================
   Operational Reports (/api/admin/reports)
   ========================================================= */

router.get('/reports', requirePermission('reports.view'), async (req, res) => {
  try {
    const cms = await readDb();
    const sqlDb = getDb();
    const deptScope =
      req.adminUser.role === 'department_manager' && req.adminUser.departmentId
        ? req.adminUser.departmentId.toLowerCase()
        : null;

    const doctors = deptScope
      ? cms.doctors.filter(
          (d) =>
            String(d.specialty || '').toLowerCase().includes(deptScope) ||
            (Array.isArray(d.filterTags) && d.filterTags.some((t) => t.toLowerCase() === deptScope))
        )
      : cms.doctors;

    const appointments = deptScope
      ? cms.appointments.filter((a) => String(a.specialty || '').toLowerCase().includes(deptScope))
      : cms.appointments;

    const statusCounts = appointments.reduce((acc, appt) => {
      acc[appt.status] = (acc[appt.status] || 0) + 1;
      return acc;
    }, {});

    const specialtyCounts = doctors.reduce((acc, doc) => {
      const key = doc.specialty || 'General';
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});

    const totalPatients = deptScope
      ? null
      : Number(sqlDb.prepare('SELECT COUNT(*) AS cnt FROM patients').get()?.cnt || 0);

    return res.json({
      scope: deptScope ? `Department: ${req.adminUser.departmentId}` : 'Hospital-Wide',
      totals: {
        doctors: doctors.length,
        activeDoctors: doctors.filter((d) => (d.status || 'Active') === 'Active').length,
        appointments: appointments.length,
        registeredPatients: totalPatients,
        services: cms.services.length,
        departments: cms.specialties.length,
      },
      appointmentsByStatus: statusCounts,
      doctorsBySpecialty: specialtyCounts,
    });
  } catch {
    return res.status(500).json({ error: 'Failed to generate operational report.' });
  }
});

export default router;
