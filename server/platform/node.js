/**
 * Node.js platform: SQLite file, JSON file and uploads folder on local disk.
 * Selected through the "#platform" import in server/package.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import express from 'express';

const SERVER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIGRATIONS_DIR = path.join(SERVER_DIR, 'db', 'migrations');
const DEFAULT_DB_PATH = process.env.ADMIN_DB_PATH || path.join(SERVER_DIR, 'db', 'hospital.sqlite');
const storePath = () => process.env.SITE_DATA_PATH || path.join(SERVER_DIR, 'store', 'db.json');
const UPLOAD_DIR = path.join(SERVER_DIR, 'uploads');
const CLIENT_DIST = path.join(SERVER_DIR, '..', 'client', 'dist');

export function openDatabase(dbPath = DEFAULT_DB_PATH) {
  const onDisk = dbPath !== ':memory:';
  if (onDisk) fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (onDisk) db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA busy_timeout = 5000;');
  return db;
}

export function loadMigrations() {
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith('.sql'))
    .sort()
    .map((name) => ({ name, sql: fs.readFileSync(path.join(MIGRATIONS_DIR, name), 'utf8') }));
}

export async function readStoredData(only) {
  try {
    const data = JSON.parse(await fs.promises.readFile(storePath(), 'utf8'));
    return only ? Object.fromEntries(only.map((name) => [name, data[name]])) : data;
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

/** Collections that are not given stay as they are, as on Cloudflare. */
export async function writeStoredData(changes) {
  const data = { ...(await readStoredData()), ...changes };
  await fs.promises.mkdir(path.dirname(storePath()), { recursive: true });
  await fs.promises.writeFile(storePath(), JSON.stringify(data, null, 2), 'utf8');
}

export async function saveUpload(fileName, buffer) {
  await fs.promises.mkdir(UPLOAD_DIR, { recursive: true });
  const resolvedPath = path.resolve(UPLOAD_DIR, fileName);
  if (!resolvedPath.startsWith(UPLOAD_DIR + path.sep)) {
    throw new Error('Invalid upload destination.');
  }
  await fs.promises.writeFile(resolvedPath, buffer);
}

export function registerStaticRoutes(app) {
  // Serve admin-uploaded images safely with nosniff header
  app.use(
    '/uploads',
    express.static(UPLOAD_DIR, {
      setHeaders(res) {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        // Every upload gets a new random name, so a cached copy never goes stale
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      },
    })
  );

  app.use(express.static(CLIENT_DIST));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
}
