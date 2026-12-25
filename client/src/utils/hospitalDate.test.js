import assert from 'node:assert/strict';
import test from 'node:test';
import { hospitalToday, publishTimestamp } from './hospitalDate.js';

const night = Date.parse('2026-12-24T20:30:00Z'); // 02:30 on 25 December in Bangladesh

test('uses the calendar date in Bangladesh', () => {
  assert.equal(hospitalToday(night), '2026-12-25');
});

test('a post dated today is live at once, not later in the day', () => {
  assert.equal(publishTimestamp('2026-12-25', '', night), new Date(night).toISOString());
  assert.equal(publishTimestamp('2026-12-26', '', night), '2026-12-25T18:00:00.000Z');
});

test('editing a post without changing its date keeps the publication time', () => {
  const published = '2026-12-20T05:00:00.000Z';
  assert.equal(publishTimestamp('2026-12-20', published, night), published);
});
