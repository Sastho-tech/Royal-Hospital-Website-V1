import { loadMigrations, openDatabase } from '#platform';
import { SYSTEM_PERMISSIONS, SYSTEM_ROLES } from '../utils/rbacDefinitions.js';

let sharedDbInstance = null;

/** Runs a synchronous function atomically: an exception undoes all of its writes. */
export function runInTransaction(db, fn) {
  if (db.transaction) return db.transaction(fn);
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function ensureMigrationTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);
}

export function runMigrations(db) {
  ensureMigrationTable(db);
  const existingStmt = db.prepare('SELECT version FROM schema_migrations WHERE version = ?');
  const insertMigration = db.prepare(
    'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)'
  );

  const applied = [];
  for (const { name: file, sql } of loadMigrations()) {
    const version = file.split('_')[0];
    const already = existingStmt.get(version);
    if (already) continue;

    runInTransaction(db, () => {
      db.exec(sql);
      insertMigration.run(version, file, new Date().toISOString());
    });
    applied.push(file);
  }
  return applied;
}

// Runs at every startup. Rows that are already up to date are skipped, because even
// writes that change nothing count towards Cloudflare's daily limit.
export function seedRbacSystem(db) {
  const now = new Date().toISOString();

  const upsertPerm = db.prepare(`
    INSERT INTO permissions (permission_key, module, description)
    VALUES (?, ?, ?)
    ON CONFLICT(permission_key) DO UPDATE SET
      module = excluded.module,
      description = excluded.description
  `);

  const upsertRole = db.prepare(`
    INSERT INTO roles (slug, name, description, is_system_role, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(slug) DO UPDATE SET
      name = excluded.name,
      description = excluded.description,
      is_system_role = excluded.is_system_role,
      updated_at = excluded.updated_at
  `);

  const permIsCurrent = db.prepare(
    'SELECT 1 FROM permissions WHERE permission_key = ? AND module = ? AND description = ?'
  );
  const roleIsCurrent = db.prepare(
    'SELECT 1 FROM roles WHERE slug = ? AND name = ? AND description = ? AND is_system_role = ?'
  );
  const hasRolePerm = db.prepare(
    'SELECT 1 FROM role_permissions WHERE role_id = ? AND permission_id = ?'
  );
  const selectRoleBySlug = db.prepare('SELECT id FROM roles WHERE slug = ?');
  const selectPermByKey = db.prepare('SELECT id FROM permissions WHERE permission_key = ?');
  const countRolePerms = db.prepare('SELECT COUNT(*) AS cnt FROM role_permissions WHERE role_id = ?');
  const insertRolePerm = db.prepare(`
    INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
    VALUES (?, ?)
  `);

  runInTransaction(db, () => {
    for (const perm of SYSTEM_PERMISSIONS) {
      const values = [perm.key, perm.module, perm.description];
      if (!permIsCurrent.get(...values)) upsertPerm.run(...values);
    }

    for (const role of SYSTEM_ROLES) {
      const values = [role.slug, role.name, role.description, role.isSystemRole ? 1 : 0];
      if (!roleIsCurrent.get(...values)) upsertRole.run(...values, now, now);
      const roleRow = selectRoleBySlug.get(role.slug);
      if (!roleRow) continue;

      // Always keep super_admin synced with all system permissions; for other roles seed defaults on initial setup
      const existingCount = Number(countRolePerms.get(roleRow.id)?.cnt || 0);
      if (role.slug === 'super_admin' || existingCount === 0) {
        for (const permKey of role.permissions) {
          const permRow = selectPermByKey.get(permKey);
          if (permRow && !hasRolePerm.get(roleRow.id, permRow.id)) {
            insertRolePerm.run(roleRow.id, permRow.id);
          }
        }
      }
    }
  });
}

export function createDatabase(dbPath) {
  const db = openDatabase(dbPath);
  runMigrations(db);
  seedRbacSystem(db);
  return db;
}

export function getDb() {
  if (!sharedDbInstance) {
    sharedDbInstance = createDatabase();
  }
  return sharedDbInstance;
}

export function setDb(db) {
  sharedDbInstance = db;
}

export { setDb as setDbForTesting };
