import { randomInt } from 'node:crypto';
import { readStoredData, writeStoredData } from '#platform';
import {
  DIAGNOSTIC_SERVICES,
  DOCTORS,
  INITIAL_GALLERY,
  JOURNAL_ARTICLES,
  SPECIALTIES,
} from '../data/seed.js';
import { DEFAULT_SITE_CONTENT } from '../data/siteContentSeed.js';
import { mergeSiteContent } from '../utils/cmsLogic.js';

function createDefaultDb() {
  return {
    appointments: [],
    inquiries: [],
    adminAuth: null,
    doctors: DOCTORS.map((d) => ({ ...d })),
    gallery: INITIAL_GALLERY.map((g) => ({ ...g })),
    blogPosts: JOURNAL_ARTICLES.map((p) => ({ ...p })),
    services: DIAGNOSTIC_SERVICES.map((s) => ({ ...s, details: [...(s.details || [])] })),
    specialties: SPECIALTIES.map((s) => ({ ...s, highlights: [...(s.highlights || [])] })),
    siteContent: structuredClone(DEFAULT_SITE_CONTENT),
  };
}

export async function readDb() {
  const parsed = await readStoredData();
  if (!parsed) {
    const initial = createDefaultDb();
    await writeStoredData(initial);
    return initial;
  }

  // Backfill newly introduced CMS collections cleanly on existing db.json files
  let mutated = false;
  if (!Array.isArray(parsed.appointments)) {
    parsed.appointments = [];
    mutated = true;
  }
  if (!Array.isArray(parsed.inquiries)) {
    parsed.inquiries = [];
    mutated = true;
  }
  if (!('adminAuth' in parsed)) {
    parsed.adminAuth = null;
    mutated = true;
  }
  if (!Array.isArray(parsed.doctors)) {
    parsed.doctors = DOCTORS.map((d) => ({ ...d }));
    mutated = true;
  }
  if (!Array.isArray(parsed.gallery)) {
    parsed.gallery = INITIAL_GALLERY.map((g) => ({ ...g }));
    mutated = true;
  }
  if (!Array.isArray(parsed.blogPosts)) {
    parsed.blogPosts = JOURNAL_ARTICLES.map((p) => ({ ...p }));
    mutated = true;
  }
  if (!Array.isArray(parsed.services)) {
    parsed.services = DIAGNOSTIC_SERVICES.map((s) => ({ ...s, details: [...(s.details || [])] }));
    mutated = true;
  }
  if (!Array.isArray(parsed.specialties)) {
    parsed.specialties = SPECIALTIES.map((s) => ({ ...s, highlights: [...(s.highlights || [])] }));
    mutated = true;
  }
  if (!parsed.siteContent || typeof parsed.siteContent !== 'object') {
    parsed.siteContent = structuredClone(DEFAULT_SITE_CONTENT);
    mutated = true;
  } else {
    parsed.siteContent = mergeSiteContent(DEFAULT_SITE_CONTENT, parsed.siteContent);
    // Earlier versions came with a map position about 9 km from the hospital
    const place = parsed.siteContent.home.locationBand;
    if (place.latitude === 24.5969 && place.longitude === 88.8311) {
      place.latitude = DEFAULT_SITE_CONTENT.home.locationBand.latitude;
      place.longitude = DEFAULT_SITE_CONTENT.home.locationBand.longitude;
    }
  }

  if (mutated) {
    await writeStoredData(parsed);
  }

  return parsed;
}

/**
 * Reads only the named collections, for public pages.
 * Website visits then never load the (ever growing) list of appointments.
 */
export async function readCollections(...names) {
  const partial = await readStoredData(names);
  if (partial && names.every((name) => partial[name])) return partial;
  // First start, or a collection added by an update: let readDb fill it in
  return readDb();
}

/** Chamber times read from Sastho, by doctor slug. Empty until the first check. */
export async function readSasthoSchedule() {
  const partial = await readStoredData(['sasthoSchedule']);
  return partial?.sasthoSchedule || {};
}

/** Also takes only the changed collections. Cloudflare limits how much is written per day. */
export async function writeDb(data) {
  await writeStoredData(data);
}

// No 0/O or 1/I/L, because patients read references aloud and type them in
const REFERENCE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/**
 * Anyone holding an appointment reference can view and change that booking,
 * so it must be impossible to guess: 8 random characters, e.g. RYL-2026-K7PM-3XQD.
 */
export function generateReference(prefix = 'RYL') {
  const pick = () => REFERENCE_ALPHABET[randomInt(REFERENCE_ALPHABET.length)];
  const group = () => Array.from({ length: 4 }, pick).join('');
  return `${prefix}-${new Date().getFullYear()}-${group()}-${group()}`;
}
