import assert from 'node:assert/strict';
import test from 'node:test';
import { findByDoctorName, formatDhakaTime, freeSessions, normalizePhone } from './sastho.js';

test('phone numbers are accepted the way people write them', () => {
  for (const value of ['01712345678', '+880 1712-345678', '8801712345678', '০১৭১২৩৪৫৬৭৮']) {
    assert.equal(normalizePhone(value), '01712345678');
  }
  for (const value of ['', '1712345678', '017123456', '0171234567890']) {
    assert.equal(normalizePhone(value), '');
  }
});

test('doctors are matched by name only when the match is certain', () => {
  const list = [{ name: 'Harun Ur Rashid' }, { name: 'Dr. Md. Ahsan Habib' }, { name: 'Dr. Sultana' }];
  assert.equal(findByDoctorName(list, 'Associate Professor Dr. Harun Ur Rashid'), list[0]);
  assert.equal(findByDoctorName(list, 'Dr. Md. Ahsan Habib (Mamun)'), list[1]);
  assert.equal(findByDoctorName(list, 'Dr. Sultana Naznin Rita'), null);
  assert.equal(findByDoctorName([...list, { name: 'Ahsan Habib Khan' }], 'Dr. Ahsan Habib'), null);
  assert.equal(findByDoctorName(list, ''), null);
});

test('only sessions with a free serial are offered, in hospital time', () => {
  const time = '2026-11-13T04:00:00.000Z';
  const sessions = freeSessions([
    { slotId: 'a', timeSlots: [{ time, isAvailable: false }] },
    { slotId: 'b', timeSlots: [{ time, isAvailable: true }, { time, isAvailable: false }] },
  ]);
  assert.deepEqual(sessions.map((s) => [s.slotId, s.free.length]), [['b', 1]]);
  assert.match(formatDhakaTime(time), /^10:00\sAM$/);
});
