import assert from 'node:assert/strict';
import test from 'node:test';
import { findByDoctorName, findSasthoDoctor, findWebsiteDoctor, daySerials, formatDhakaTime, formatHospitalDate, groupByHour, normalizePhone } from './sastho.js';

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

test('the link chosen in the admin portal decides', () => {
  const sastho = [{ doctorId: 'a', name: 'Rahim Uddin' }, { doctorId: 'b', name: 'R. Uddin' }];
  const chosen = { slug: 'x', name: 'Dr. Rahim Uddin', sasthoDoctorId: 'b' };
  assert.equal(findSasthoDoctor(sastho, chosen), sastho[1]);
  assert.equal(findWebsiteDoctor([chosen], sastho[1]), chosen);
  assert.equal(findWebsiteDoctor([chosen], sastho[0]), null);
  assert.equal(findSasthoDoctor([sastho[0]], chosen), null);
});

test('serials are listed in order, without past ones, and grouped by hour', () => {
  const at = (clock) => `2026-11-13T${clock}:00.000Z`;
  const serials = daySerials(
    [
      { slotId: 'b', doctorChamberId: 'c', timeSlots: [{ time: at('05:00'), isAvailable: true }] },
      {
        slotId: 'a',
        doctorChamberId: 'c',
        timeSlots: [
          { time: at('03:55'), isAvailable: true },
          { time: at('04:00'), isAvailable: false },
          { time: at('04:05'), isAvailable: true },
        ],
      },
      { slotId: 'broken' },
    ],
    Date.parse(at('03:58'))
  );
  assert.deepEqual(serials.map((s) => [s.slotId, s.free]), [['a', false], ['a', true], ['b', true]]);
  assert.deepEqual(groupByHour(serials).map((h) => [h.serials.length, h.free]), [[2, 1], [1, 1]]);
  assert.match(formatDhakaTime(at('04:00')), /^10:00\sAM$/);
  assert.equal(formatHospitalDate('2027-01-01'), 'Friday, January 1, 2027');
});
