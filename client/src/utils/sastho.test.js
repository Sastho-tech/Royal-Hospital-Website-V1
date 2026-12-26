import assert from 'node:assert/strict';
import test from 'node:test';
import { findByDoctorName, findSasthoDoctor, findWebsiteDoctor, formatDhakaTime, freeSessions, normalizePhone } from './sastho.js';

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

test('doctors with another spelling in Sastho are linked both ways', () => {
  const website = [{ slug: 'dr-md-badrul-alam', name: 'Dr. Md. Badrul Alam' }, { slug: 'x', name: 'Dr. Harun Ur Rashid' }];
  const sastho = [{ doctorId: 'cmphvao6p01qz0jpp3fb7slgq', name: 'DR. MD BODRUL ALAM' }, { doctorId: 'h', name: 'Harun Ur Rashid' }];
  website.forEach((doctor, index) => {
    assert.equal(findSasthoDoctor(sastho, doctor), sastho[index]);
    assert.equal(findWebsiteDoctor(website, sastho[index]), doctor);
  });
  assert.equal(findSasthoDoctor([], website[0]), null);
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
