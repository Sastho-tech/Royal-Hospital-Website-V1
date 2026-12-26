/**
 * Chamber days and hours from Sastho, the hospital's management system.
 *
 * Sastho has no weekly timetable to read, only the sessions of one doctor on one date.
 * So a few doctors at a time are checked for the coming 7 days, and the website shows the result.
 */
import { findSasthoDoctor } from '../../client/src/utils/sastho.js';
import { readDb, readSasthoSchedule, writeDb } from '../store/jsonStore.js';
import { hospitalToday } from '../utils/requestHelpers.js';

const DEFAULT_API_URL = 'https://royal.sastho.app/api/v1';
const DAY_MS = 24 * 60 * 60 * 1000;
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// 7 requests each: stays below 50 requests a run (Cloudflare) and 60 a minute (Sastho)
const DOCTORS_PER_RUN = 6;

async function getData(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  const answer = await res.json().catch(() => null);
  if (!res.ok || !answer?.success) {
    throw new Error(`Sastho answered ${res.status} ${answer?.error?.code || ''}`.trim());
  }
  return answer.data;
}

function clock(iso) {
  const time = new Date(new Date(iso).getTime() + DHAKA_OFFSET_MS);
  const hour = time.getUTCHours();
  return `${hour % 12 || 12}:${String(time.getUTCMinutes()).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** Hours are empty when the times in Sastho cannot be right, such as an end before the start. */
function readSessions(date, slots) {
  const day = WEEK[new Date(`${date}T00:00:00Z`).getUTCDay()];
  return (slots || [])
    .sort((a, b) => new Date(a.startTime) - new Date(b.startTime))
    .map((slot) => ({
      day,
      hours:
        new Date(slot.startTime) < new Date(slot.endTime)
          ? `${clock(slot.startTime)} – ${clock(slot.endTime)}`
          : '',
    }));
}

/** Checks the doctors whose times were read longest ago. Keeps the last known times on errors. */
export async function refreshSasthoSchedule({ apiUrl = DEFAULT_API_URL, now = Date.now() } = {}) {
  const sasthoDoctors = (await getData(`${apiUrl}/doctors`)).filter((doctor) => doctor.chamber);
  const { doctors } = await readDb();
  const known = await readSasthoSchedule();
  const linked = doctors
    .map((doctor) => ({ slug: doctor.slug, id: findSasthoDoctor(sasthoDoctors, doctor)?.doctorId }))
    .filter((doctor) => doctor.id);
  // A new or changed link has not been checked yet, so it goes first
  const checkedAt = ({ slug, id }) => (known[slug]?.id === id && known[slug].checkedAt) || 0;
  const due = [...linked]
    .sort((a, b) => checkedAt(a) - checkedAt(b))
    .slice(0, DOCTORS_PER_RUN);

  // From tomorrow: sessions of today may already be over
  const dates = Array.from({ length: 7 }, (_, i) => hospitalToday(now + (i + 1) * DAY_MS));
  const checked = {};
  let failure = null;
  for (const { slug, id } of due) {
    try {
      const answers = await Promise.all(
        dates.map((date) => getData(`${apiUrl}/doctors/${encodeURIComponent(id)}/slots?date=${date}`))
      );
      checked[slug] = {
        id,
        checkedAt: now,
        sessions: answers.flatMap((answer, i) => readSessions(dates[i], answer.slots)),
      };
    } catch (err) {
      failure = err;
      break;
    }
  }

  // Read again: the website may have saved something in the meantime
  const db = await readDb();
  const all = { ...db.sasthoSchedule, ...checked };
  db.sasthoSchedule = Object.fromEntries(
    // The first times were stored without an id
    linked.filter(({ slug, id }) => all[slug] && (all[slug].id ?? id) === id).map(({ slug }) => [slug, all[slug]])
  );
  await writeDb(db);
  if (failure) throw failure;
  return Object.keys(checked);
}

/** Replaces the website's own chamber times of every doctor whose times are known from Sastho. */
export function applySasthoSchedule(doctors, schedule) {
  return doctors.map((doctor) => {
    const known = schedule[doctor.slug];
    if (!known) return doctor;
    const byDay = new Map();
    for (const { day, hours } of known.sessions) {
      byDay.set(day, [byDay.get(day), hours].filter(Boolean).join(', '));
    }
    const byHours = new Map();
    for (const day of ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']) {
      if (!byDay.has(day)) continue;
      const hours = byDay.get(day);
      byHours.set(hours, [...(byHours.get(hours) || []), day]);
    }
    const chamberTimes = [...byHours].map(([hours, days]) => ({ days, hours }));
    const { schedule: _ownText, ...rest } = doctor;
    return {
      ...rest,
      chamberDays: [...byDay.keys()],
      chamberHours: chamberTimes.length === 1 ? chamberTimes[0].hours : '',
      chamberTimes,
    };
  });
}
