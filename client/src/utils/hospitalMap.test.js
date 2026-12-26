import assert from 'node:assert/strict';
import test from 'node:test';
import { buildMapEmbedUrl } from './hospitalMap.js';

const query = (location, lang) => new URL(buildMapEmbedUrl(location, lang)).searchParams;

test('shows the Google listing, also for the old wrong position', () => {
  for (const location of [undefined, { latitude: 24.5969, longitude: 88.8311 }]) {
    assert.equal(query(location).get('q'), 'Royal Ultrasound & Hospital, Taherpur');
    assert.equal(query(location).get('ll'), '24.5156353,88.8475639');
  }
  assert.equal(query(undefined, 'bn').get('hl'), 'bn');
});

test('shows a pin at a position set by staff', () => {
  assert.equal(query({ latitude: 24.52, longitude: 88.85 }).get('q'), '24.52,88.85');
});
