/**
 * Appointments requested on the website go straight to Sastho.
 * The website keeps a list of them, so that the admin portal can show and count them.
 */
import { findWebsiteDoctor, formatDhakaTime } from '../../client/src/utils/sastho.js';
import { readDb, writeDb } from '../store/jsonStore.js';
import { hospitalToday } from '../utils/requestHelpers.js';

const DEFAULT_API_URL = 'https://royal.sastho.app/api/v1';
const DAY_MS = 24 * 60 * 60 * 1000;
// Together with the chamber times this stays below 50 requests a run (Cloudflare)
const REQUESTS_PER_RUN = 5;
const CLOSED = ['REJECTED', 'EXPIRED', 'FAILED', 'CANCELLED'];

export const isSasthoRequest = (appointment) => appointment.source === 'sastho';

function websiteStatus(status) {
  if (status === 'CONFIRMED') return 'Confirmed';
  return CLOSED.includes(status) ? 'Cancelled' : 'Pending confirmation';
}

async function getRequest(apiUrl, code, phone) {
  const res = await fetch(`${apiUrl}/guest/requests/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, phone }),
    signal: AbortSignal.timeout(15_000),
  });
  const answer = await res.json().catch(() => null);
  if (!res.ok || !answer?.success) {
    throw Object.assign(new Error(`Sastho answered ${res.status}`), { code: answer?.error?.code });
  }
  return answer.data;
}

function latest(request) {
  return {
    status: websiteStatus(request.status),
    sasthoStatus: request.status,
    statusReason: request.statusReason || '',
    serialNo: request.serialNo || '',
    preferredDate: request.appointmentDate,
    preferredTime: request.timeOf ? formatDhakaTime(request.timeOf) : '',
  };
}

/** Only requests that Sastho knows are kept, with the doctor, date and status that Sastho gives. */
export async function recordSasthoRequest({
  code,
  phone,
  name = '',
  doctorId = '',
  apiUrl = process.env.SASTHO_API_URL || DEFAULT_API_URL,
  now = Date.now(),
}) {
  const request = await getRequest(apiUrl, code, phone);
  const db = await readDb();
  const known = db.appointments.find((item) => isSasthoRequest(item) && item.reference === code);
  const time = new Date(now).toISOString();
  if (known) {
    Object.assign(known, latest(request), { checkedAt: now, updatedAt: time });
    known.patientName ||= name;
  } else {
    const doctor = findWebsiteDoctor(db.doctors, { doctorId, name: request.doctorName });
    db.appointments.push({
      reference: code,
      source: 'sastho',
      careMode: 'doctor',
      doctorSlug: doctor?.slug || null,
      doctorName: doctor?.name || request.doctorName,
      specialty: doctor?.specialty || null,
      visitPreference: 'In-person hospital visit',
      patientId: null,
      patientName: name,
      patientPhone: phone,
      ...latest(request),
      checkedAt: now,
      createdAt: time,
      updatedAt: time,
    });
  }
  await writeDb({ appointments: db.appointments });
}

/** Follows the status of coming appointments, the ones checked longest ago first. */
export async function refreshSasthoRequests({ apiUrl = DEFAULT_API_URL, now = Date.now() } = {}) {
  // An unconfirmed request expires after its date, so look a little back
  const since = hospitalToday(now - 2 * DAY_MS);
  const due = (await readDb()).appointments
    .filter((item) => isSasthoRequest(item) && item.status !== 'Cancelled' && item.preferredDate >= since)
    .sort((a, b) => a.checkedAt - b.checkedAt)
    .slice(0, REQUESTS_PER_RUN);
  if (due.length === 0) return 0;

  const answers = new Map();
  for (const { reference, patientPhone } of due) {
    try {
      answers.set(reference, latest(await getRequest(apiUrl, reference, patientPhone)));
    } catch (err) {
      if (err.code !== 'APPOINTMENT_NOT_FOUND') break;
      answers.set(reference, {});
    }
  }
  if (answers.size === 0) return 0;

  // Read again: the website may have saved something in the meantime
  const db = await readDb();
  for (const item of db.appointments) {
    const answer = isSasthoRequest(item) && answers.get(item.reference);
    if (!answer) continue;
    const changed = answer.sasthoStatus && answer.sasthoStatus !== item.sasthoStatus;
    Object.assign(item, answer, { checkedAt: now });
    if (changed) item.updatedAt = new Date(now).toISOString();
  }
  await writeDb({ appointments: db.appointments });
  return answers.size;
}
