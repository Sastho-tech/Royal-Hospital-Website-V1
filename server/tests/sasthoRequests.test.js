import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'royal-requests-'));
process.env.SITE_DATA_PATH = path.join(directory, 'db.json');
process.env.ADMIN_DB_PATH = path.join(directory, 'hospital.sqlite');

const { createApp } = await import('../app.js');
const { getDb } = await import('../db/database.js');
const { readDb, writeDb } = await import('../store/jsonStore.js');
const { refreshSasthoRequests } = await import('../services/sasthoRequests.js');
const { aggregateVisitAnalytics } = await import('../utils/analyticsLogic.js');

const phone = '01700000000';
const now = Date.parse('2026-12-26T14:00:00Z');
const requests = {};
const servers = [];
let base;
let apiUrl;
let asked = [];

async function listen(server) {
  servers.push(server);
  await new Promise((resolve) => server.once('listening', resolve));
  return `http://127.0.0.1:${server.address().port}`;
}

const add = (body) =>
  fetch(`${base}/sastho`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, ...body }),
  });

before(async () => {
  apiUrl = await listen(
    http
      .createServer(async (req, res) => {
        const { code, phone: given } = JSON.parse(Buffer.concat(await req.toArray()).toString());
        asked.push(code);
        const found = given === phone && requests[code];
        res.statusCode = found ? 200 : 404;
        res.end(JSON.stringify(found ? { success: true, data: found } : { error: { code: 'APPOINTMENT_NOT_FOUND' } }));
      })
      .listen(0)
  );
  process.env.SASTHO_API_URL = apiUrl;
  base = `${await listen(createApp().listen(0))}/api/appointments`;
  requests.AAAA2222 = {
    requestCode: 'AAAA2222',
    status: 'PENDING',
    statusReason: null,
    serialNo: null,
    doctorName: 'Harun Ur Rashid',
    appointmentDate: '2026-12-31',
    timeOf: '2026-12-31T10:00:00.000Z',
  };
});

after(async () => {
  for (const server of servers) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
  getDb().close?.();
  delete process.env.SASTHO_API_URL;
  fs.rmSync(directory, { recursive: true, force: true });
});

test('a request known to Sastho is listed once, with the details from Sastho', async () => {
  assert.equal((await add({ code: 'aaaa2222', name: 'Test Patient' })).status, 204);
  assert.equal((await add({ code: 'AAAA2222' })).status, 204);
  const { appointments } = await readDb();
  assert.equal(appointments.length, 1);
  const [saved] = appointments;
  assert.deepEqual(
    [saved.reference, saved.patientName, saved.doctorSlug, saved.preferredDate, saved.preferredTime, saved.status],
    ['AAAA2222', 'Test Patient', 'dr-harun-ur-rashid', '2026-12-31', '4:00 PM', 'Pending confirmation']
  );
  const counts = aggregateVisitAnalytics([], appointments);
  assert.deepEqual([counts.websiteAppointmentsTotal, counts.websiteAppointmentsPending], [1, 1]);
});

test('invented requests are not listed, and codes alone show nothing', async () => {
  assert.equal((await add({ code: 'BBBB3333' })).status, 404);
  assert.equal((await add({ code: 'AAAA2222', phone: '01711111111' })).status, 404);
  assert.equal((await add({ code: '../x' })).status, 400);
  assert.equal((await readDb()).appointments.length, 1);
  assert.equal((await fetch(`${base}/AAAA2222`)).status, 404);
  const change = await fetch(`${base}/AAAA2222`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'cancel' }),
  });
  assert.equal(change.status, 404);
});

test('the status follows Sastho until the appointment is over', async () => {
  Object.assign(requests.AAAA2222, { status: 'CONFIRMED', serialNo: '7@1', timeOf: '2026-12-31T10:30:00.000Z' });
  assert.equal(await refreshSasthoRequests({ apiUrl, now }), 1);
  let [saved] = (await readDb()).appointments;
  assert.deepEqual([saved.status, saved.serialNo, saved.preferredTime], ['Confirmed', '7@1', '4:30 PM']);

  requests.AAAA2222.status = 'CANCELLED';
  await refreshSasthoRequests({ apiUrl, now });
  [saved] = (await readDb()).appointments;
  assert.equal(saved.status, 'Cancelled');
  asked = [];
  assert.equal(await refreshSasthoRequests({ apiUrl, now }), 0);
  assert.deepEqual(asked, []);
});

test('a few requests per run, longest unchecked first, and none of the past', async () => {
  const db = await readDb();
  const old = db.appointments[0];
  db.appointments = Array.from({ length: 7 }, (_, i) => {
    const reference = `CODE000${i}`;
    requests[reference] = { ...requests.AAAA2222, status: 'SUBMITTED' };
    return { ...old, reference, status: 'Pending confirmation', checkedAt: 7 - i };
  });
  db.appointments[6].preferredDate = '2026-12-01';
  await writeDb(db);
  asked = [];
  assert.equal(await refreshSasthoRequests({ apiUrl, now }), 5);
  assert.deepEqual(asked, ['CODE0005', 'CODE0004', 'CODE0003', 'CODE0002', 'CODE0001']);
});
