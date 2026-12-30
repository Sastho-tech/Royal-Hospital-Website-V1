import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'royal-schedule-'));
process.env.SITE_DATA_PATH = path.join(directory, 'db.json');
after(() => fs.rmSync(directory, { recursive: true, force: true }));

const { applySasthoSchedule, refreshSasthoSchedule } = await import('../services/sasthoSchedule.js');
const { readDb, readSasthoSchedule, writeDb } = await import('../store/jsonStore.js');

const now = Date.parse('2026-12-26T14:00:00Z'); // Saturday
const slot = (date, start, end) => ({ startTime: `${date}T${start}:00.000Z`, endTime: `${date}T${end}:00.000Z` });
const realFetch = globalThis.fetch;
let calls;

function mockSastho(slotsFor) {
  calls = 0;
  const names = [
    ['h', 'Harun Ur Rashid'], ['r', 'Sultana Naznin Rita'], ['a', 'Ahsan Habib (Mamun)'], ['m', 'Mahbub-Ul-Islam'],
    ['d', 'Shamima Akter Daisy'], ['s', 'Sajid Hafiz'], ['i', 'Ashik Iqbal'],
  ];
  globalThis.fetch = async (url) => {
    calls += 1;
    const { pathname, searchParams } = new URL(url);
    const data = pathname.endsWith('/doctors')
      ? names.map(([doctorId, name]) => ({ doctorId, name, chamber: doctorId === 'i' ? null : {} }))
      : { slots: slotsFor(pathname.split('/').at(-2), searchParams.get('date')) };
    return Response.json({ success: true, data });
  };
}
after(() => (globalThis.fetch = realFetch));

test('public chamber times follow Sastho', async () => {
  mockSastho((id, date) => {
    if (id === 'h' && date === '2026-12-31') return [slot(date, '10:00', '14:00')];
    if (id === 'r' && ['2026-12-27', '2026-12-29'].includes(date)) return [slot(date, '10:00', '16:00')];
    if (id === 'r' && date === '2027-01-01') return [slot(date, '03:00', '10:00')];
    // Typed as 4 AM to 11 PM: Sastho then ends the session before it starts
    if (id === 'm' && date === '2026-12-30') return [{ startTime: `${date}T22:00:00.000Z`, endTime: `${date}T17:00:00.000Z` }];
    return [];
  });
  assert.equal((await refreshSasthoSchedule({ now })).length, 4);
  assert.equal(calls, 29);
  await refreshSasthoSchedule({ now: now + 1 });

  const { doctors } = await readDb();
  const shown = Object.fromEntries(
    applySasthoSchedule(doctors, await readSasthoSchedule()).map((d) => [d.slug, d])
  );
  const { chamberDays, chamberHours } = shown['dr-harun-ur-rashid'];
  assert.deepEqual([chamberDays, chamberHours], [['Thu'], '4:00 PM – 8:00 PM']);
  assert.deepEqual(shown['dr-sultana-naznin-rita'].chamberTimes, [
    { days: ['Sun', 'Tue'], hours: '4:00 PM – 10:00 PM' },
    { days: ['Fri'], hours: '9:00 AM – 4:00 PM' },
  ]);
  assert.deepEqual(shown['dr-md-mahbub-ul-islam'].chamberTimes, [{ days: ['Wed'], hours: '' }]);
  assert.deepEqual(shown['dr-shamima-akter-daisy'].chamberDays, []);
  // Without a chamber in Sastho the website's own times stay
  const own = doctors.find((d) => d.slug === 'dr-md-ashik-iqbal');
  assert.deepEqual(shown['dr-md-ashik-iqbal'], own);
});

test('a link chosen in the admin portal is used and checked first', async () => {
  const db = await readDb();
  db.doctors.find((d) => d.slug === 'dr-md-tahidul-islam-roni').sasthoDoctorId = 'h';
  await writeDb(db);
  mockSastho((id, date) => [slot(date, '10:00', '14:00')]);
  const checked = await refreshSasthoSchedule({ now: now + 2 });
  assert.ok(checked.slice(0, 2).includes('dr-md-tahidul-islam-roni'));
  assert.equal((await readSasthoSchedule())['dr-md-tahidul-islam-roni'].sessions.length, 7);
});

test('one doctor can be read at once, without touching the others', async () => {
  const before = await readSasthoSchedule();
  mockSastho((id, date) => [slot(date, '11:00', '14:00')]);
  assert.deepEqual(await refreshSasthoSchedule({ now: now + 3, slug: 'dr-harun-ur-rashid' }), ['dr-harun-ur-rashid']);
  assert.equal(calls, 8);
  const { 'dr-harun-ur-rashid': harun, ...others } = await readSasthoSchedule();
  assert.equal(harun.sessions[0].hours, '5:00 PM – 8:00 PM');
  assert.deepEqual(others, Object.fromEntries(Object.entries(before).filter(([slug]) => slug !== 'dr-harun-ur-rashid')));
  assert.deepEqual(await refreshSasthoSchedule({ slug: 'dr-md-ashik-iqbal' }), []);
});

test('the last known times stay when Sastho does not answer', async () => {
  const before = await readSasthoSchedule();
  globalThis.fetch = async () => Response.json({ error: { code: 'TENANT_NOT_FOUND' } }, { status: 404 });
  await assert.rejects(refreshSasthoSchedule({ now }), /404 TENANT_NOT_FOUND/);
  assert.deepEqual(await readSasthoSchedule(), before);
});
