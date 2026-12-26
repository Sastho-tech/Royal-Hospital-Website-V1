import { Router } from 'express';
import { getDb } from '../db/database.js';
import { generateReference, readDb, writeDb } from '../store/jsonStore.js';
import {
  createPatientSession,
  PATIENT_SESSION_COOKIE,
  registerPatientAccount,
  resolvePatientFromRequest,
} from './patientAuth.js';
import { normalizePhone } from '../../client/src/utils/sastho.js';
import { isSasthoRequest, recordSasthoRequest } from '../services/sasthoRequests.js';
import { createSlidingWindowRateLimiter, getClientIp } from '../utils/rateLimiter.js';
import { getLeaveMessage } from '../utils/cmsLogic.js';
import { asyncRoute, cleanText, hospitalToday, isCalendarDate } from '../utils/requestHelpers.js';
import { buildCookieOptions, serializeCookie } from '../utils/securityCrypto.js';

const router = Router();

// Counts only references that do not exist, so normal use is never limited
const failedLookupLimiter = createSlidingWindowRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
});

// Generous, because many mobile users share one IP address
const bookingLimiter = createSlidingWindowRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 30,
});

// Each one asks Sastho, which allows this website 60 requests a minute
const recordLimiter = createSlidingWindowRateLimiter({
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
    const body = req.body || {};
    const careMode = body.careMode === 'specialty' ? 'specialty' : 'doctor';
    const patientName = cleanText(body.patientName, 120);
    const patientPhone = cleanText(body.patientPhone, 40);
    const patientAddress = cleanText(body.patientAddress, 300);
    const patientAge = cleanText(body.patientAge, 10);
    const patientGender = cleanText(body.patientGender, 40);
    const preferredDate = cleanText(body.preferredDate, 10);
    const { patientPassword = '', patientConfirmPassword = '', createPatientAccount = false } = body;

    if (!patientName || !patientPhone || !preferredDate) {
      return res.status(400).json({
        error: 'Patient name, phone number, and preferred date are required.',
      });
    }
    if (!isCalendarDate(preferredDate) || preferredDate < hospitalToday()) {
      return res.status(400).json({ error: 'Please choose today or a future date.' });
    }

    const db = await readDb();
    const doctorSlug = cleanText(body.doctorSlug, 200);
    const doctor = doctorSlug ? db.doctors.find((d) => d.slug === doctorSlug) : null;
    if (doctorSlug && !doctor) {
      return res.status(400).json({ error: 'This doctor is no longer listed. Please choose another doctor.' });
    }
    const leaveMessage = getLeaveMessage(doctor, preferredDate);
    if (leaveMessage) return res.status(409).json({ error: leaveMessage });
    if (!bookingLimiter.consume(getClientIp(req)).allowed) {
      return res.status(429).json({
        error: 'Too many booking requests. Please try again later or call the hospital.',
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

    const reference = generateReference('RYL');
    const appointment = {
      reference,
      status: 'Pending confirmation',
      careMode,
      doctorSlug: doctor?.slug || null,
      doctorName: doctor?.name || null,
      specialty: doctor?.specialty || cleanText(body.specialty, 120) || null,
      visitPreference: cleanText(body.visitPreference, 80) || 'In-person hospital visit',
      preferredDate,
      preferredTime: cleanText(body.preferredTime, 40) || 'Morning',
      patientId,
      patientName,
      patientPhone,
      patientAddress,
      patientAge,
      patientGender,
      notes: cleanText(body.notes, 2000),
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

/** Adds a request that the visitor sent to Sastho to the list in the admin portal. */
router.post('/sastho', asyncRoute(async (req, res) => {
  const code = cleanText(req.body?.code, 20).toUpperCase();
  const phone = normalizePhone(cleanText(req.body?.phone, 40));
  if (!/^[A-Z0-9]{4,20}$/.test(code) || !phone) {
    return res.status(400).json({ error: 'Request code and phone number are required.' });
  }
  if (!recordLimiter.consume(getClientIp(req)).allowed) {
    return res.status(429).json({ error: 'Too many requests. Please try again later.' });
  }
  try {
    await recordSasthoRequest({
      code,
      phone,
      name: cleanText(req.body.name, 120),
      doctorId: cleanText(req.body.doctorId, 60),
    });
  } catch (err) {
    const unknown = err.code === 'APPOINTMENT_NOT_FOUND';
    return res.status(unknown ? 404 : 502).json({
      error: unknown ? 'Appointment request not found.' : 'Sastho could not be asked.',
    });
  }
  return res.status(204).end();
}));

/**
 * Controlled public lookup by reference number:
 * masks sensitive contact details unless caller is the authenticated patient owner.
 */
router.get('/:reference', limitReferenceGuessing, asyncRoute(async (req, res) => {
  const db = await readDb();
  const ref = req.params.reference.trim().toUpperCase();
  const appointment = db.appointments.find((a) => a.reference === ref && !isSasthoRequest(a));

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
}));

router.patch('/:reference', limitReferenceGuessing, asyncRoute(async (req, res) => {
  const db = await readDb();
  const ref = req.params.reference.trim().toUpperCase();
  const index = db.appointments.findIndex((a) => a.reference === ref && !isSasthoRequest(a));

  if (index === -1) {
    failedLookupLimiter.consume(getClientIp(req));
    return res.status(404).json({ error: 'Appointment request not found.' });
  }

  const { action } = req.body || {};
  const preferredDate = cleanText(req.body?.preferredDate, 10);
  const preferredTime = cleanText(req.body?.preferredTime, 40);
  const reason = cleanText(req.body?.reason, 300);
  const current = db.appointments[index];

  if (current.status === 'Completed' || current.status === 'Cancelled') {
    return res.status(409).json({
      error: 'This appointment is already closed. Please book a new one or call the hospital.',
    });
  }
  if (
    action === 'change' &&
    preferredDate &&
    (!isCalendarDate(preferredDate) || preferredDate < hospitalToday())
  ) {
    return res.status(400).json({ error: 'Please choose today or a future date.' });
  }
  if (action === 'change' && preferredDate && preferredDate !== current.preferredDate) {
    const doctor = db.doctors.find((d) => d.slug === current.doctorSlug);
    const leaveMessage = getLeaveMessage(doctor, preferredDate);
    if (leaveMessage) return res.status(409).json({ error: leaveMessage });
  }

  if (action === 'cancel') {
    db.appointments[index] = {
      ...current,
      status: 'Cancellation requested',
      cancellationReason: reason || 'Patient requested cancellation',
      updatedAt: new Date().toISOString(),
    };
  } else if (action === 'change') {
    db.appointments[index] = {
      ...current,
      status: 'Change requested',
      preferredDate: preferredDate || current.preferredDate,
      preferredTime: preferredTime || current.preferredTime,
      changeReason: reason,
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
}));

export default router;
