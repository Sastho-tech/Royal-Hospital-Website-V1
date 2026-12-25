import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { createDatabase, runInTransaction } from '../db/database.js';
import { isAllowedAdminOrigin } from '../middleware/adminSecurity.js';
import { generateReference } from '../store/jsonStore.js';

test('the Cloudflare platform lists every migration file', () => {
  const files = fs
    .readdirSync(new URL('../db/migrations/', import.meta.url))
    .filter((file) => file.endsWith('.sql'));
  const source = fs.readFileSync(new URL('../platform/cloudflare.js', import.meta.url), 'utf8');
  for (const file of files) {
    assert.ok(source.includes(`../db/migrations/${file}'`), `${file} is not imported`);
    assert.ok(source.includes(`name: '${file}'`), `${file} is not in loadMigrations()`);
  }
});

test('runInTransaction returns the result, and undoes writes on an exception', () => {
  const db = createDatabase(':memory:');
  const count = () => db.prepare('SELECT COUNT(*) AS cnt FROM permissions').get().cnt;
  const before = count();
  const add = () =>
    db.prepare("INSERT INTO permissions (permission_key, module) VALUES ('test.key', 'test')").run();

  assert.throws(() =>
    runInTransaction(db, () => {
      add();
      throw new Error('stop');
    })
  );
  assert.equal(count(), before);
  assert.equal(runInTransaction(db, () => (add(), 'done')), 'done');
  assert.equal(count(), before + 1);
  db.close();
});

test('booking references are random and easy to read aloud', () => {
  const references = Array.from({ length: 2000 }, () => generateReference('RYL'));
  for (const reference of references) {
    assert.match(reference, /^RYL-\d{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
  }
  assert.equal(new Set(references).size, references.length);
});

test('admin requests are accepted only from this site and configured origins', (t) => {
  const { NODE_ENV, ADMIN_ALLOWED_ORIGINS } = process.env;
  t.after(() => {
    for (const [key, value] of Object.entries({ NODE_ENV, ADMIN_ALLOWED_ORIGINS })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const req = { headers: { host: 'hospital.example' } };
  process.env.NODE_ENV = 'production';
  process.env.ADMIN_ALLOWED_ORIGINS = 'https://admin.example';

  assert.equal(isAllowedAdminOrigin('https://hospital.example', req), true);
  assert.equal(isAllowedAdminOrigin('https://admin.example', req), true);
  for (const origin of [
    'https://attacker.run.app',
    'https://x.aistudio.google.com',
    'http://localhost:3000',
    'https://hospital.example.evil.com',
  ]) {
    assert.equal(isAllowedAdminOrigin(origin, req), false, origin);
  }
  process.env.NODE_ENV = 'development';
  assert.equal(isAllowedAdminOrigin('http://localhost:3000', req), true);
});
