import { getDb, runInTransaction } from '../db/database.js';
import { hashPassword, validateStrongPassword } from '../utils/securityCrypto.js';
import { logAdminActivity } from '../services/auditLogService.js';

/**
 * One-Time Initial Super Admin Provisioning CLI
 * Usage:
 *   SUPER_ADMIN_NAME="Hospital Director" \
 *   SUPER_ADMIN_EMAIL="director@royalhospital.com" \
 *   SUPER_ADMIN_USERNAME="superadmin" \
 *   SUPER_ADMIN_PASSWORD="<strong-password>" \
 *   npm run admin:provision
 */
export function provisionInitialSuperAdmin({
  db = getDb(),
  fullName,
  email,
  username,
  password,
  source = 'cli',
  req = null,
}) {
  const cleanName = String(fullName || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanUsername = String(username || '').trim().toLowerCase();

  if (cleanName.length < 2) {
    throw new Error('Super Admin full name must be at least 2 characters.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('A valid Super Admin email address is required.');
  }
  if (!/^[a-z0-9._-]{3,40}$/.test(cleanUsername)) {
    throw new Error('Username must be 3–40 characters (letters, numbers, dot, underscore, hyphen).');
  }

  const pwCheck = validateStrongPassword(password, { minLength: 10, requireComplexity: true });
  if (!pwCheck.valid) {
    throw new Error(pwCheck.errors.join(' '));
  }

  const superAdminRole = db.prepare("SELECT id, slug, name FROM roles WHERE slug = 'super_admin'").get();
  if (!superAdminRole) {
    throw new Error('System RBAC roles have not been initialized. Run database migrations first.');
  }

  // Prevent duplicate initial Super Admin provisioning
  const existingSuperAdmin = db
    .prepare(
      `
      SELECT u.id
      FROM staff_users u
      JOIN roles r ON r.id = u.role_id
      WHERE r.slug = 'super_admin'
      LIMIT 1
    `
    )
    .get();

  if (existingSuperAdmin) {
    throw new Error(
      'An initial Super Admin account already exists. Duplicate initial provisioning is blocked.'
    );
  }

  const duplicateIdentity = db
    .prepare('SELECT id FROM staff_users WHERE lower(email) = ? OR lower(username) = ? LIMIT 1')
    .get(cleanEmail, cleanUsername);
  if (duplicateIdentity) {
    throw new Error('A staff account with that email or username already exists.');
  }

  const now = new Date().toISOString();
  const passwordHash = hashPassword(password);

  let userId;
  runInTransaction(db, () => {
    const insertUser = db.prepare(`
      INSERT INTO staff_users (
        full_name, email, username, password_hash, role_id, status, password_changed_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)
    `);
    const info = insertUser.run(
      cleanName,
      cleanEmail,
      cleanUsername,
      passwordHash,
      superAdminRole.id,
      now,
      now,
      now
    );
    userId = Number(info.lastInsertRowid);

    db.prepare('INSERT INTO user_roles (user_id, role_id, assigned_at) VALUES (?, ?, ?)').run(
      userId,
      superAdminRole.id,
      now
    );

    logAdminActivity({
      db,
      actorUserId: userId,
      actorEmail: cleanEmail,
      action: 'super_admin.provisioned',
      module: 'staff',
      targetType: 'staff_user',
      targetId: String(userId),
      metadata: { source, username: cleanUsername, role: 'super_admin' },
      req,
    });
  });

  return {
    id: userId,
    fullName: cleanName,
    email: cleanEmail,
    username: cleanUsername,
    role: 'super_admin',
    roleName: superAdminRole.name,
    status: 'active',
    createdAt: now,
  };
}

// Run when invoked directly via CLI: node server/scripts/provisionSuperAdmin.js
const isDirectExecution =
  process.argv[1] &&
  (process.argv[1].endsWith('provisionSuperAdmin.js') ||
    process.argv[1].endsWith('provisionSuperAdmin'));

if (isDirectExecution) {
  try {
    const fullName = process.env.SUPER_ADMIN_NAME;
    const email = process.env.SUPER_ADMIN_EMAIL;
    const username = process.env.SUPER_ADMIN_USERNAME;
    const password = process.env.SUPER_ADMIN_PASSWORD;

    if (!email || !password || !username || !fullName) {
      console.error(
        'Missing required environment variables: SUPER_ADMIN_NAME, SUPER_ADMIN_EMAIL, SUPER_ADMIN_USERNAME, SUPER_ADMIN_PASSWORD'
      );
      process.exit(1);
    }

    const created = provisionInitialSuperAdmin({
      fullName,
      email,
      username,
      password,
      source: 'cli',
    });

    console.log(
      `Initial Super Admin provisioned successfully (id=${created.id}, email=${created.email}, username=${created.username}).`
    );
    process.exit(0);
  } catch (err) {
    console.error(`Provisioning failed: ${err.message}`);
    process.exit(1);
  }
}
