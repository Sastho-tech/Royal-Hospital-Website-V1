import { Router } from 'express';
import { getDb } from '../db/database.js';
import { generateReference, readDb, writeDb } from '../store/jsonStore.js';
import {
  createPatientSession,
  PATIENT_SESSION_COOKIE,
  registerPatientAccount,
  resolvePatientFromRequest,
} from './patientAuth.js';
import { createSlidingWindowRateLimiter, getClientIp } from '../utils/rateLimiter.js';
import { buildCookieOptions, serializeCookie } from '../utils/securityCrypto.js';

const router = Router();

// Counts only references that do not exist, so normal use is never limited
const failedLookupLimiter = createSlidingWindowRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
});

function limitReferenceGuessing(req, res, next) {
  const limit = failedLookupLimiter.check(getClientIp(req));
  if (limit.allowed) return next();
  res.setHeader('Retry-After', String(limit.retryAfterSeconds));
  return res.status(429).json({
    error: 'Too many incorrect reference numbers. Please try again later or call the hospital.',
  });
}

function maskPhone(phone = '') {
  const str = String(phone).trim();
  if (str.length <= 4) return '****';
  return `${str.slice(0, 3)}****${str.slice(-3)}`;
}

/**
 * Public appointment request endpoint.
 * Supports optional patient account registration during booking (no OTP required).
 */
router.post('/', async (req, res) => {
  try {
    const {
      careMode = 'doctor',
      doctorSlug,
      doctorName,
      specialty,
      visitPreference = 'In-person hospital visit',
      preferredDate,
      preferredTime = 'Morning',
      patientName,
      patientPhone,
      patientAddress = '',
      patientAge = '',
      patientGender = '',
      patientPassword = '',
      patientConfirmPassword = '',
      createPatientAccount = false,
      notes = '',
    } = req.body || {};

    if (!patientName?.trim() || !patientPhone?.trim() || !preferredDate?.trim()) {
      return res.status(400).json({
        error: 'Patient name, phone number, and preferred date are required.',
      });
    }

    const signedInPatient = resolvePatientFromRequest(req);
    let patientId = signedInPatient?.id || null;
    let registeredPatient = null;

    if (!patientId && createPatientAccount) {
      const sqlDb = getDb();
      registeredPatient = registerPatientAccount(sqlDb, {
        fullName: patientName,
        phone: patientPhone,
        address: patientAddress,
        age: patientAge,
        gender: patientGender || 'Prefer not to say',
        password: patientPassword,
        confirmPassword: patientConfirmPassword,
      });
      patientId = registeredPatient.id;

      const session = createPatientSession(sqlDb, registeredPatient.id, req);
      const opts = buildCookieOptions(req, {
        maxAgeSeconds: 7 * 24 * 60 * 60,
        httpOnly: true,
      });
      res.append('Set-Cookie', serializeCookie(PATIENT_SESSION_COOKIE, session.rawToken, opts));
    }

    const db = await readDb();
    const reference = generateReference('RYL');
    const appointment = {
      reference,
      status: 'Pending confirmation',
      careMode,
      doctorSlug: doctorSlug || null,
      doctorName: doctorName || null,
      specialty: specialty || null,
      visitPreference,
      preferredDate,
      preferredTime,
      patientId,
      patientName: patientName.trim(),
      patientPhone: patientPhone.trim(),
      patientAddress: String(patientAddress || '').trim(),
      patientAge: patientAge || '',
      patientGender: String(patientGender || '').trim(),
      notes: String(notes || '').trim(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    db.appointments.push(appointment);
    await writeDb(db);

    return res.status(201).json({
      ...appointment,
      patientAccountCreated: Boolean(registeredPatient),
    });
  } catch (err) {
    return res.status(err.status || 400).json({
      error: err.message || 'Unable to submit appointment request.',
    });
  }
});

/**
 * Controlled public lookup by reference number:
 * masks sensitive contact details unless caller is the authenticated patient owner.
 */
router.get('/:reference', limitReferenceGuessing, async (req, res) => {
  const db = await readDb();
  const ref = req.params.reference.trim().toUpperCase();
  const appointment = db.appointments.find((a) => a.reference === ref);

  if (!appointment) {
    failedLookupLimiter.consume(getClientIp(req));
    return res.status(404).json({ error: 'Appointment request not found.' });
  }

  const patient = resolvePatientFromRequest(req);
  // Never match by phone: accounts do not verify that the number is theirs
  const isOwner = Boolean(patient) && appointment.patientId === patient.id;

  return res.json({
    reference: appointment.reference,
    status: appointment.status,
    careMode: appointment.careMode,
    doctorSlug: appointment.doctorSlug,
    doctorName: appointment.doctorName,
    specialty: appointment.specialty,
    visitPreference: appointment.visitPreference,
    preferredDate: appointment.preferredDate,
    preferredTime: appointment.preferredTime,
    patientName: appointment.patientName,
    patientPhone: isOwner ? appointment.patientPhone : maskPhone(appointment.patientPhone),
    createdAt: appointment.createdAt,
    updatedAt: appointment.updatedAt,
  });
});

router.patch('/:reference', limitReferenceGuessing, async (req, res) => {
  const db = await readDb();
  const ref = req.params.reference.trim().toUpperCase();
  const index = db.appointments.findIndex((a) => a.reference === ref);

  if (index === -1) {
    failedLookupLimiter.consume(getClientIp(req));
    return res.status(404).json({ error: 'Appointment request not found.' });
  }

  const { action, preferredDate, preferredTime, reason } = req.body || {};
  const current = db.appointments[index];

  if (action === 'cancel') {
    db.appointments[index] = {
      ...current,
      status: 'Cancellation requested',
      cancellationReason: String(reason || 'Patient requested cancellation').slice(0, 300),
      updatedAt: new Date().toISOString(),
    };
  } else if (action === 'change') {
    db.appointments[index] = {
      ...current,
      status: 'Change requested',
      preferredDate: preferredDate || current.preferredDate,
      preferredTime: preferredTime || current.preferredTime,
      changeReason: String(reason || '').slice(0, 300),
      updatedAt: new Date().toISOString(),
    };
  } else {
    return res.status(400).json({ error: 'Invalid action. Use "change" or "cancel".' });
  }

  await writeDb(db);
  return res.json({
    reference: db.appointments[index].reference,
    status: db.appointments[index].status,
    doctorName: db.appointments[index].doctorName,
    specialty: db.appointments[index].specialty,
    preferredDate: db.appointments[index].preferredDate,
    preferredTime: db.appointments[index].preferredTime,
    patientName: db.appointments[index].patientName,
    patientPhone: maskPhone(db.appointments[index].patientPhone),
    updatedAt: db.appointments[index].updatedAt,
  });
});

export default router;
