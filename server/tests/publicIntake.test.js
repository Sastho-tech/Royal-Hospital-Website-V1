import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'royal-intake-'));
process.env.SITE_DATA_PATH = path.join(directory, 'db.json');
process.env.ADMIN_DB_PATH = path.join(directory, 'hospital.sqlite');

const { createApp } = await import('../app.js');
const { getDb } = await import('../db/database.js');
const { hospitalToday } = await import('../utils/requestHelpers.js');
const { readDb, writeDb } = await import('../store/jsonStore.js');

let server;
let base;
const booking = {
  careMode: 'doctor',
  doctorSlug: 'dr-harun-ur-rashid',
  patientName: 'Test Patient',
  patientPhone: '01700000000',
  preferredDate: hospitalToday(),
};

async function send(method, route, body) {
  const res = await fetch(base + route, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

before(async () => {
  server = createApp().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  getDb().close?.();
  fs.rmSync(directory, { recursive: true, force: true });
});

test('unexpected input gets an error answer instead of stopping the server', async () => {
  assert.equal((await send('POST', '/inquiries', { name: {}, phone: [], message: null })).status, 400);
  const malformed = await send('POST', '/inquiries', '{bad');
  assert.deepEqual(malformed, { status: 400, body: { error: 'Invalid request.' } });
  assert.equal((await fetch(`${base}/health`)).status, 200);
});

test('contact form messages are not visible to the public', async () => {
  const sent = await send('POST', '/inquiries', { name: 'A', phone: '017', message: 'Hello' });
  assert.equal(sent.status, 201);
  assert.equal((await fetch(`${base}/admin/inquiries`)).status, 401);
});

test('bookings need a listed doctor and a date that is not over', async () => {
  const created = await send('POST', '/appointments', { ...booking, doctorName: 'Someone Else' });
  assert.equal(created.status, 201);
  assert.match(created.body.doctorName, /Harun/);
  assert.equal((await send('POST', '/appointments', { ...booking, doctorSlug: 'nobody' })).status, 400);
  assert.equal((await send('POST', '/appointments', { ...booking, preferredDate: '2020-01-01' })).status, 400);
  assert.equal((await send('POST', '/appointments', { ...booking, preferredDate: '2099-02-31' })).status, 400);
});

test('doctors on leave cannot be booked, and no patient account is created', async () => {
  const { body } = await send('POST', '/appointments', booking);
  const url = `/appointments/${body.reference}`;
  const setDoctor = async (changes) => {
    const db = await readDb();
    Object.assign(db.doctors.find((d) => d.slug === booking.doctorSlug), changes);
    await writeDb(db);
  };
  const withAccount = {
    ...booking,
    patientPhone: '01711112222',
    patientAddress: 'Taherpur',
    patientAge: '30',
    createPatientAccount: true,
    patientPassword: 'secret-123',
    patientConfirmPassword: 'secret-123',
  };

  await setDoctor({ closedDates: ['2099-01-05'] });
  assert.equal((await send('POST', '/appointments', { ...booking, preferredDate: '2099-01-05' })).status, 409);
  assert.equal((await send('PATCH', url, { action: 'change', preferredDate: '2099-01-05' })).status, 409);
  assert.equal((await send('PATCH', url, { action: 'change', preferredDate: '2099-01-06' })).status, 200);

  await setDoctor({ closedDates: [], status: 'On Leave' });
  assert.equal((await send('POST', '/appointments', withAccount)).status, 409);
  const accounts = getDb().prepare('SELECT COUNT(*) AS n FROM patients WHERE phone LIKE ?').get('%1711112222');
  assert.equal(accounts.n, 0);
  assert.equal((await send('PATCH', url, { action: 'cancel' })).status, 200);

  await setDoctor({ status: 'Active' });
  assert.equal((await send('POST', '/appointments', booking)).status, 201);
});

test('a closed appointment cannot be reopened by the patient', async () => {
  const { body } = await send('POST', '/appointments', booking);
  const url = `/appointments/${body.reference}`;
  assert.equal((await send('PATCH', url, { action: 'cancel' })).body.status, 'Cancellation requested');
  const db = await readDb();
  db.appointments.find((a) => a.reference === body.reference).status = 'Cancelled';
  await writeDb(db);
  assert.equal((await send('PATCH', url, { action: 'change' })).status, 409);
});

test('deleted demo content does not come back', async () => {
  const db = await readDb();
  db.gallery = [];
  await writeDb(db);
  assert.deepEqual((await (await fetch(`${base}/gallery`)).json()).items, []);
});
