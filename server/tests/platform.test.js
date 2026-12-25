import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { createDatabase, runInTransaction } from '../db/database.js';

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
