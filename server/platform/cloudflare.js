/**
 * Cloudflare platform: SQLite storage of a Durable Object plus an R2 bucket.
 * Selected through the "workerd" condition of "#platform" in server/package.json.
 */
import migration001 from '../db/migrations/001_admin_auth_rbac.sql';
import migration002 from '../db/migrations/002_patient_auth_domain.sql';
import migration003 from '../db/migrations/003_website_visitor_analytics.sql';

// Rows are limited to 2 MB. One UTF-16 unit is at most 3 bytes of UTF-8.
const PART_LENGTH = 500_000;

const CONTENT_TYPES = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

let storage = null;
let uploads = null;

export function bindPlatform(bindings) {
  storage = bindings.storage;
  uploads = bindings.uploads;
  storage.sql.exec(`
    CREATE TABLE IF NOT EXISTS app_documents (
      name TEXT NOT NULL,
      part INTEGER NOT NULL,
      value TEXT NOT NULL,
      PRIMARY KEY (name, part)
    ) WITHOUT ROWID;
  `);
}

/** The subset of node:sqlite's DatabaseSync that the app uses. */
export function openDatabase() {
  const { sql } = storage;
  return {
    exec(statements) {
      sql.exec(statements);
    },
    prepare(statement) {
      return {
        get: (...params) => sql.exec(statement, ...params).toArray()[0],
        all: (...params) => sql.exec(statement, ...params).toArray(),
        run(...params) {
          sql.exec(statement, ...params).toArray();
          return sql.exec('SELECT changes() AS changes, last_insert_rowid() AS lastInsertRowid').one();
        },
      };
    },
    // Durable Objects reject BEGIN/COMMIT statements
    transaction: (fn) => storage.transactionSync(fn),
  };
}

// Keep in step with server/db/migrations (server/tests/platform.test.js checks this)
export function loadMigrations() {
  return [
    { name: '001_admin_auth_rbac.sql', sql: migration001 },
    { name: '002_patient_auth_domain.sql', sql: migration002 },
    { name: '003_website_visitor_analytics.sql', sql: migration003 },
  ];
}

export function readDocument(name) {
  const parts = storage.sql
    .exec('SELECT value FROM app_documents WHERE name = ? ORDER BY part', name)
    .toArray();
  return parts.length ? parts.map((row) => row.value).join('') : null;
}

export function writeDocument(name, text) {
  if (readDocument(name) === text) return;
  storage.transactionSync(() => {
    storage.sql.exec('DELETE FROM app_documents WHERE name = ?', name);
    let part = 0;
    for (let start = 0; start < text.length; part += 1) {
      let end = Math.min(start + PART_LENGTH, text.length);
      // Never split a surrogate pair across two rows
      if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1])) end -= 1;
      storage.sql.exec(
        'INSERT INTO app_documents (name, part, value) VALUES (?, ?, ?)',
        name,
        part,
        text.slice(start, end)
      );
      start = end;
    }
  });
}

export async function readStoredData(only) {
  if (only) {
    return Object.fromEntries(
      only.map((name) => {
        const text = readDocument(`store:${name}`);
        return [name, text === null ? undefined : JSON.parse(text)];
      })
    );
  }
  const names = storage.sql
    .exec("SELECT name FROM app_documents WHERE part = 0 AND name LIKE 'store:%'")
    .toArray();
  if (!names.length) return null;
  return Object.fromEntries(
    names.map(({ name }) => [name.slice('store:'.length), JSON.parse(readDocument(name))])
  );
}

export async function writeStoredData(data) {
  storage.transactionSync(() => {
    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined) writeDocument(`store:${key}`, JSON.stringify(value));
    }
  });
}

export async function saveUpload(fileName, buffer) {
  const ext = fileName.slice(fileName.lastIndexOf('.')).toLowerCase();
  await uploads.put(fileName, buffer, {
    httpMetadata: { contentType: CONTENT_TYPES[ext] || 'application/octet-stream' },
  });
}

// The website is served by Workers static assets, and uploads by server/worker/index.js
export function registerStaticRoutes() {}
