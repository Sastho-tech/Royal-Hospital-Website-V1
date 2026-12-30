import crypto from 'node:crypto';
import { saveUpload } from '#platform';
import { Router } from 'express';
import { getDb } from '../db/database.js';
import { generateReference, readCollections, readDb, writeDb } from '../store/jsonStore.js';
import {
  requireAdminAuth,
  requireAnyPermission,
  requireCsrfProtection,
  requirePermission,
  verifyAdminOrigin,
} from '../middleware/adminSecurity.js';
import { logAdminActivity } from '../services/auditLogService.js';
import { isSasthoRequest } from '../services/sasthoRequests.js';
import { applySasthoSchedule, refreshSasthoSchedule } from '../services/sasthoSchedule.js';
import { hasPermission } from '../utils/rbacDefinitions.js';
import { DEFAULT_SITE_CONTENT } from '../data/siteContentSeed.js';
import {
  ALLOWED_BLOG_CATEGORIES,
  ALLOWED_GALLERY_CATEGORIES,
  ALLOWED_ORIENTATIONS,
  filterAndSortBlogPosts,
  mergeSiteContent,
  normalizeDoctorSchedule,
  normalizeServiceItem,
  sanitizeImageUrl,
  slugify,
  sortGalleryItems,
  sortOrderedItems,
  validateUploadedImageBase64,
} from '../utils/cmsLogic.js';
import { asyncRoute } from '../utils/requestHelpers.js';
import { aggregateVisitAnalytics } from '../utils/analyticsLogic.js';

const router = Router();

router.use(verifyAdminOrigin);
router.use(requireAdminAuth);
router.use(requireCsrfProtection);

// Bookings waiting for the hospital to act
const PENDING_STATUSES = ['Pending confirmation', 'Change requested', 'Cancellation requested'];

function formatReadableDate(isoString) {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return 'Recently';
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

function doctorBelongsToDepartment(doctor, departmentId) {
  if (!departmentId) return false;
  const target = String(departmentId).toLowerCase();
  return (
    String(doctor.specialty || '').toLowerCase().includes(target) ||
    (Array.isArray(doctor.filterTags) && doctor.filterTags.some((t) => String(t).toLowerCase() === target))
  );
}

function canUserEditDoctor(user, doctor) {
  if (hasPermission(user.permissions, 'doctors.update') || hasPermission(user.permissions, 'schedules.manage')) {
    return true;
  }
  if (
    (hasPermission(user.permissions, 'doctors.update_own') ||
      hasPermission(user.permissions, 'schedules.manage_own')) &&
    user.doctorId &&
    (doctor.id === user.doctorId || doctor.slug === user.doctorId)
  ) {
    return true;
  }
  if (
    (hasPermission(user.permissions, 'doctors.update_department') ||
      hasPermission(user.permissions, 'schedules.manage_department')) &&
    user.departmentId &&
    doctorBelongsToDepartment(doctor, user.departmentId)
  ) {
    return true;
  }
  return false;
}

/** Same rule as creating: services.manage covers both kinds, departments.manage only departments. */
function canManageServiceKind(user, kind) {
  return (
    hasPermission(user.permissions, 'services.manage') ||
    (kind === 'specialty' && hasPermission(user.permissions, 'departments.manage'))
  );
}

function filterAppointmentsForUser(user, appointments) {
  if (hasPermission(user.permissions, 'appointments.view')) {
    return appointments;
  }
  if (hasPermission(user.permissions, 'appointments.view_own') && user.doctorId) {
    return appointments.filter((a) => a.doctorSlug === user.doctorId || a.doctorId === user.doctorId);
  }
  if (hasPermission(user.permissions, 'appointments.view_department') && user.departmentId) {
    const dept = user.departmentId.toLowerCase();
    return appointments.filter((a) => String(a.specialty || '').toLowerCase().includes(dept));
  }
  return [];
}

/* ========================
   Role-Scoped Overview Dashboard
   ======================== */

router.get('/overview', requirePermission('dashboard.view'), async (req, res) => {
  try {
    const db = await readDb();
    const sqlDb = getDb();
    const perms = req.adminUser.permissions;

    const publicBlogs = filterAndSortBlogPosts(db.blogPosts, {
      includeExpired: false,
      includeDrafts: false,
    });
    const allBlogs = filterAndSortBlogPosts(db.blogPosts, {
      includeExpired: true,
      includeDrafts: true,
    });
    const visibleGallery = sortGalleryItems(db.gallery, { includeHidden: false });

    const scopedAppointments = filterAppointmentsForUser(req.adminUser, db.appointments);
    const canSeeAppointments =
      hasPermission(perms, 'appointments.view') ||
      hasPermission(perms, 'appointments.view_own') ||
      hasPermission(perms, 'appointments.view_department');

    const pendingAppointments = scopedAppointments.filter(
      (a) => PENDING_STATUSES.includes(a.status)
    ).length;

    const staffCount = hasPermission(perms, 'staff.view')
      ? Number(sqlDb.prepare('SELECT COUNT(*) AS cnt FROM staff_users').get()?.cnt || 0)
      : null;

    const patientCount = hasPermission(perms, 'patients.view')
      ? Number(sqlDb.prepare('SELECT COUNT(*) AS cnt FROM patients').get()?.cnt || 0)
      : null;

    const visitRows = sqlDb
      .prepare(
        `
        SELECT id, visitor_key, visitor_type, patient_name, source_label, referrer_host,
               location_hint, landing_path, last_path, pages_viewed, duration_seconds,
               device_type, booked_appointment, started_at, last_seen_at
        FROM website_visits
        ORDER BY started_at DESC
        LIMIT 2000
      `
      )
      .all();

    const analytics = aggregateVisitAnalytics(visitRows, canSeeAppointments ? scopedAppointments : []);
    const canSeeContent = hasPermission(perms, 'content.view');
    const canSeeGallery = hasPermission(perms, 'media.manage') || canSeeContent;

    res.json({
      role: req.adminUser.role,
      roleName: req.adminUser.roleName,
      analytics,
      stats: {
        totalDoctors: db.doctors.length,
        activeDoctors: db.doctors.filter((d) => (d.status || 'Active') === 'Active').length,
        totalAppointments: canSeeAppointments ? scopedAppointments.length : null,
        pendingAppointments: canSeeAppointments ? pendingAppointments : null,
        confirmedAppointments: canSeeAppointments
          ? scopedAppointments.filter((a) => a.status === 'Confirmed').length
          : null,
        totalGallery: canSeeGallery ? db.gallery.length : null,
        visibleGallery: canSeeGallery ? visibleGallery.length : null,
        totalBlogPosts: canSeeContent ? allBlogs.length : null,
        liveBlogPosts: canSeeContent ? publicBlogs.length : null,
        totalServices: db.services.length + db.specialties.length,
        totalDepartments: db.specialties.length,
        totalStaff: staffCount,
        totalPatients: patientCount,
      },
      recentAppointments: canSeeAppointments ? [...scopedAppointments].reverse().slice(0, 8) : [],
      recentBlogPosts: canSeeContent
        ? publicBlogs.slice(0, 4).map((p) => ({
            id: p.id,
            slug: p.slug,
            title: p.title,
            category: p.category,
            date: p.date || formatReadableDate(p.publishedAt),
            image: p.image,
          }))
        : [],
      recentGalleryItems: canSeeGallery
        ? visibleGallery.slice(0, 4).map((g) => ({
            id: g.id,
            title: g.title,
            category: g.category,
            type: g.type || 'photo',
            image: g.image,
          }))
        : [],
    });
  } catch {
    res.status(500).json({ error: 'Failed to load dashboard overview.' });
  }
});

/* ========================
   Secure Image Upload
   ======================== */

router.post(
  '/upload',
  requireAnyPermission([
    'media.manage',
    'content.create',
    'content.update',
    'doctors.create',
    'doctors.update',
    'doctors.update_own',
    'services.manage',
  ]),
  async (req, res) => {
    try {
      const { dataUrl } = req.body || {};
      const { buffer, ext } = validateUploadedImageBase64(dataUrl);

      const fileName = `${crypto.randomUUID()}${ext}`;
      await saveUpload(fileName, buffer);
      logAdminActivity({
        actorUserId: req.adminUser.id,
        actorEmail: req.adminUser.email,
        action: 'media.uploaded',
        module: 'media',
        targetType: 'file',
        targetId: fileName,
        metadata: { bytes: buffer.length, ext },
        req,
      });

      return res.status(201).json({
        url: `/uploads/${fileName}`,
        fileName,
        bytes: buffer.length,
      });
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Image upload failed.' });
    }
  }
);

/* ========================
   Doctors & Schedules CMS
   ======================== */

router.get(
  '/doctors',
  requireAnyPermission(['doctors.view', 'schedules.view', 'departments.view']),
  async (req, res) => {
    try {
      const db = await readDb();
      let doctors = sortOrderedItems(db.doctors);

      // Doctor role sees own assigned profile first; Department Manager sees department-scoped doctors if requested
      if (req.adminUser.role === 'doctor' && req.adminUser.doctorId) {
        doctors = doctors.filter(
          (d) => d.id === req.adminUser.doctorId || d.slug === req.adminUser.doctorId
        );
      } else if (req.adminUser.role === 'department_manager' && req.adminUser.departmentId) {
        doctors = doctors.filter((d) => doctorBelongsToDepartment(d, req.adminUser.departmentId));
      }

      // What the website shows. The form keeps editing the website's own times.
      const shown = applySasthoSchedule(doctors, db.sasthoSchedule || {});
      doctors = doctors.map((doctor, i) => ({ ...doctor, sasthoTimes: shown[i].chamberTimes || null }));

      res.json({ doctors, allDoctorsCount: db.doctors.length });
    } catch {
      res.status(500).json({ error: 'Failed to fetch doctors.' });
    }
  }
);

router.put('/doctors/reorder', requirePermission('doctors.update'), async (req, res) => {
  try {
    const { orderedIds } = req.body || {};
    if (!Array.isArray(orderedIds)) {
      return res.status(400).json({ error: 'orderedIds array is required.' });
    }

    const db = await readDb();
    const orderMap = new Map(orderedIds.map((id, idx) => [String(id), idx + 1]));
    db.doctors = db.doctors.map((doc, idx) => ({
      ...doc,
      displayOrder: orderMap.has(doc.id)
        ? orderMap.get(doc.id)
        : Number.isFinite(Number(doc.displayOrder))
          ? Number(doc.displayOrder)
          : orderedIds.length + idx + 1,
    }));

    await writeDb(db);

    logAdminActivity({
      actorUserId: req.adminUser.id,
      actorEmail: req.adminUser.email,
      action: 'doctor.reordered',
      module: 'doctors',
      targetType: 'doctor_directory',
      targetId: 'all',
      metadata: { count: orderedIds.length },
      req,
    });

    return res.json({ doctors: sortOrderedItems(db.doctors) });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to reorder doctors.' });
  }
});

router.post('/doctors', requirePermission('doctors.create'), async (req, res) => {
  try {
    const body = req.body || {};
    const name = String(body.name || '').trim();
    const specialty = String(body.specialty || '').trim();
    if (!name || !specialty) {
      return res.status(400).json({ error: 'Doctor name and specialty are required.' });
    }

    const db = await readDb();
    let slug = slugify(body.slug || name);
    if (db.doctors.some((d) => d.slug === slug)) {
      slug = `${slug}-${Date.now().toString().slice(-4)}`;
    }

    const scheduleFields = normalizeDoctorSchedule(body);
    const portrait = sanitizeImageUrl(body.portrait, '') || null;
    const rawTags = Array.isArray(body.filterTags)
      ? body.filterTags
      : typeof body.filterTags === 'string'
        ? body.filterTags.split(',')
        : [specialty];
    const filterTags = rawTags.map((t) => String(t).trim()).filter(Boolean);
    const maxOrder = db.doctors.reduce(
      (max, d, idx) => Math.max(max, Number.isFinite(Number(d.displayOrder)) ? Number(d.displayOrder) : idx + 1),
      0
    );

    const newDoctor = {
      id: `doc-${crypto.randomUUID().slice(0, 8)}`,
      slug,
      name,
      ...(typeof body.nameBn === 'string' && body.nameBn.trim() ? { nameBn: body.nameBn.trim() } : {}),
      role: String(body.role || 'Consultant').trim(),
      ...(typeof body.roleBn === 'string' && body.roleBn.trim() ? { roleBn: body.roleBn.trim() } : {}),
      specialty,
      ...(typeof body.specialtyBn === 'string' && body.specialtyBn.trim()
        ? { specialtyBn: body.specialtyBn.trim() }
        : {}),
      filterTags: filterTags.length ? filterTags : ['Medicine'],
      portrait,
      featured: Boolean(body.featured),
      displayOrder: Number.isFinite(Number(body.displayOrder))
        ? Math.max(1, Math.floor(Number(body.displayOrder)))
        : maxOrder + 1,
      qualifications: String(body.qualifications || '').trim(),
      ...(typeof body.qualificationsBn === 'string' && body.qualificationsBn.trim()
        ? { qualificationsBn: body.qualificationsBn.trim() }
        : {}),
      bio: String(body.bio || '').trim(),
      ...(typeof body.bioBn === 'string' && body.bioBn.trim() ? { bioBn: body.bioBn.trim() } : {}),
      ...(typeof body.scheduleNoticeBn === 'string' && body.scheduleNoticeBn.trim()
        ? { scheduleNoticeBn: body.scheduleNoticeBn.trim() }
        : {}),
      sasthoDoctorId: String(body.sasthoDoctorId || '').trim().slice(0, 100),
      ...scheduleFields,
    };

    db.doctors.push(newDoctor);
    await writeDb(db);

    logAdminActivity({
      actorUserId: req.adminUser.id,
      actorEmail: req.adminUser.email,
      action: 'doctor.created',
      module: 'doctors',
      targetType: 'doctor',
      targetId: newDoctor.id,
      metadata: { name: newDoctor.name, specialty: newDoctor.specialty },
      req,
    });

    return res.status(201).json(newDoctor);
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to add doctor.' });
  }
});

router.put(
  '/doctors/:id',
  requireAnyPermission([
    'doctors.update',
    'doctors.update_own',
    'doctors.update_department',
    'schedules.manage',
    'schedules.manage_own',
    'schedules.manage_department',
  ]),
  async (req, res) => {
    try {
      const db = await readDb();
      const idx = db.doctors.findIndex((d) => d.id === req.params.id || d.slug === req.params.id);
      if (idx === -1) {
        return res.status(404).json({ error: 'Doctor not found.' });
      }

      const existing = db.doctors[idx];
      if (!canUserEditDoctor(req.adminUser, existing)) {
        return res.status(403).json({
          error: 'Access denied. You can only modify doctors within your assigned scope.',
          code: 'SCOPE_FORBIDDEN',
        });
      }

      const body = req.body || {};
      const scheduleFields = normalizeDoctorSchedule(body, existing);

      const nextFilterTags =
        body.filterTags !== undefined
          ? (Array.isArray(body.filterTags)
              ? body.filterTags
              : String(body.filterTags || '').split(',')
            )
              .map((t) => String(t).trim())
              .filter(Boolean)
          : existing.filterTags;

      const updated = {
        ...existing,
        name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name,
        nameBn: typeof body.nameBn === 'string' ? body.nameBn.trim() : existing.nameBn || '',
        role: typeof body.role === 'string' && body.role.trim() ? body.role.trim() : existing.role || 'Consultant',
        roleBn: typeof body.roleBn === 'string' ? body.roleBn.trim() : existing.roleBn || '',
        specialty:
          typeof body.specialty === 'string' && body.specialty.trim()
            ? body.specialty.trim()
            : existing.specialty,
        specialtyBn:
          typeof body.specialtyBn === 'string' ? body.specialtyBn.trim() : existing.specialtyBn || '',
        filterTags: nextFilterTags && nextFilterTags.length ? nextFilterTags : existing.filterTags || ['Medicine'],
        qualifications:
          typeof body.qualifications === 'string'
            ? body.qualifications.trim()
            : existing.qualifications,
        qualificationsBn:
          typeof body.qualificationsBn === 'string'
            ? body.qualificationsBn.trim()
            : existing.qualificationsBn || '',
        bio: typeof body.bio === 'string' ? body.bio.trim() : existing.bio,
        bioBn: typeof body.bioBn === 'string' ? body.bioBn.trim() : existing.bioBn || '',
        scheduleNoticeBn:
          typeof body.scheduleNoticeBn === 'string'
            ? body.scheduleNoticeBn.trim()
            : existing.scheduleNoticeBn || '',
        featured: body.featured !== undefined ? Boolean(body.featured) : existing.featured,
        displayOrder: Number.isFinite(Number(body.displayOrder))
          ? Math.max(1, Math.floor(Number(body.displayOrder)))
          : existing.displayOrder,
        portrait:
          body.portrait !== undefined
            ? sanitizeImageUrl(body.portrait, '') || null
            : existing.portrait,
        sasthoDoctorId:
          typeof body.sasthoDoctorId === 'string'
            ? body.sasthoDoctorId.trim().slice(0, 100)
            : existing.sasthoDoctorId || '',
        ...scheduleFields,
      };

      db.doctors[idx] = updated;
      await writeDb(db);

      logAdminActivity({
        actorUserId: req.adminUser.id,
        actorEmail: req.adminUser.email,
        action: 'doctor.updated',
        module: 'doctors',
        targetType: 'doctor',
        targetId: updated.id,
        metadata: { name: updated.name, status: updated.status },
        req,
      });

      return res.json(updated);
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Failed to update doctor.' });
    }
  }
);

/** Reads the chamber times of one doctor from Sastho now, instead of at the next scheduled check. */
router.post(
  '/doctors/:id/sastho-times',
  requireAnyPermission([
    'doctors.create',
    'doctors.update',
    'doctors.update_own',
    'doctors.update_department',
    'schedules.manage',
    'schedules.manage_own',
    'schedules.manage_department',
  ]),
  asyncRoute(async (req, res) => {
    const doctor = (await readDb()).doctors.find((d) => d.id === req.params.id);
    if (!doctor) return res.status(404).json({ error: 'Doctor not found.' });
    if (!canUserEditDoctor(req.adminUser, doctor) && !hasPermission(req.adminUser.permissions, 'doctors.create')) {
      return res.status(403).json({ error: 'Access denied for this doctor.', code: 'SCOPE_FORBIDDEN' });
    }
    try {
      const checked = await refreshSasthoSchedule({ slug: doctor.slug });
      return res.json({ linked: checked.length > 0 });
    } catch {
      return res.status(502).json({ error: 'Sastho did not answer. Please try again in a minute.' });
    }
  })
);

router.delete('/doctors/:id', requirePermission('doctors.delete'), async (req, res) => {
  try {
    const db = await readDb();
    const target = db.doctors.find((d) => d.id === req.params.id || d.slug === req.params.id);
    if (!target) {
      return res.status(404).json({ error: 'Doctor not found.' });
    }
    db.doctors = db.doctors.filter((d) => d.id !== target.id);
    await writeDb(db);

    logAdminActivity({
      actorUserId: req.adminUser.id,
      actorEmail: req.adminUser.email,
      action: 'doctor.deleted',
      module: 'doctors',
      targetType: 'doctor',
      targetId: target.id,
      metadata: { name: target.name },
      req,
    });
    return res.json({ deleted: true, id: target.id });
  } catch {
    return res.status(500).json({ error: 'Failed to delete doctor.' });
  }
});

/* ========================
   Appointments Management
   ======================== */

router.get(
  '/appointments',
  requireAnyPermission(['appointments.view', 'appointments.view_own', 'appointments.view_department']),
  async (req, res) => {
    try {
      const db = await readDb();
      const visible = filterAppointmentsForUser(req.adminUser, db.appointments);
      res.json({ appointments: [...visible].reverse() });
    } catch {
      res.status(500).json({ error: 'Failed to load appointments.' });
    }
  }
);

router.post('/appointments', requirePermission('appointments.create'), async (req, res) => {
  try {
    const body = req.body || {};
    const patientName = String(body.patientName || '').trim();
    const patientPhone = String(body.patientPhone || '').trim();
    const preferredDate = String(body.preferredDate || '').trim();

    if (!patientName || !patientPhone || !preferredDate) {
      return res.status(400).json({
        error: 'Patient name, phone number, and preferred date are required.',
      });
    }

    const db = await readDb();
    const doctor = body.doctorSlug ? db.doctors.find((d) => d.slug === body.doctorSlug) : null;
    const reference = generateReference('RYL');
    const now = new Date().toISOString();

    const appointment = {
      reference,
      status: body.status === 'Confirmed' ? 'Confirmed' : 'Pending confirmation',
      careMode: doctor ? 'doctor' : body.careMode || 'specialty',
      doctorSlug: doctor?.slug || body.doctorSlug || null,
      doctorName: doctor?.name || body.doctorName || null,
      specialty: doctor?.specialty || body.specialty || null,
      visitPreference: String(body.visitPreference || 'In-person hospital visit').trim(),
      preferredDate,
      preferredTime: String(body.preferredTime || 'Morning').trim(),
      patientName,
      patientPhone,
      patientAge: String(body.patientAge || '').trim(),
      patientGender: String(body.patientGender || '').trim(),
      patientAddress: String(body.patientAddress || '').trim(),
      patientId: body.patientId ? Number(body.patientId) : null,
      notes: String(body.notes || '').trim(),
      createdByStaffId: req.adminUser.id,
      createdAt: now,
      updatedAt: now,
    };

    db.appointments.push(appointment);
    await writeDb(db);

    logAdminActivity({
      actorUserId: req.adminUser.id,
      actorEmail: req.adminUser.email,
      action: 'appointment.created',
      module: 'appointments',
      targetType: 'appointment',
      targetId: reference,
      metadata: { doctorSlug: appointment.doctorSlug, status: appointment.status },
      req,
    });

    return res.status(201).json(appointment);
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to create appointment.' });
  }
});

router.patch(
  '/appointments/:reference',
  requireAnyPermission(['appointments.update', 'appointments.update_own', 'appointments.cancel']),
  async (req, res) => {
    try {
      const db = await readDb();
      const ref = String(req.params.reference || '').trim().toUpperCase();
      const idx = db.appointments.findIndex((a) => a.reference === ref);
      if (idx === -1) {
        return res.status(404).json({ error: 'Appointment not found.' });
      }

      const current = db.appointments[idx];
      if (isSasthoRequest(current)) {
        return res.status(409).json({ error: 'This appointment is managed in Sastho. Please change it there.' });
      }
      const body = req.body || {};

      // Enforce doctor ownership if user only has appointments.update_own
      if (!hasPermission(req.adminUser.permissions, 'appointments.update')) {
        if (body.status === 'Cancelled' && hasPermission(req.adminUser.permissions, 'appointments.cancel')) {
          // allowed to cancel
        } else if (
          hasPermission(req.adminUser.permissions, 'appointments.update_own') &&
          req.adminUser.doctorId &&
          current.doctorSlug === req.adminUser.doctorId
        ) {
          // allowed for own doctor appointments
        } else {
          return res.status(403).json({
            error: 'Access denied for this appointment record.',
            code: 'SCOPE_FORBIDDEN',
          });
        }
      }

      if (body.status === 'Cancelled' && !hasPermission(req.adminUser.permissions, 'appointments.cancel')) {
        return res.status(403).json({
          error: 'Access denied. You do not have permission to cancel appointments.',
          code: 'FORBIDDEN',
        });
      }

      const allowedStatuses = [
        'Pending confirmation',
        'Confirmed',
        'Completed',
        'Change requested',
        'Cancellation requested',
        'Cancelled',
      ];

      db.appointments[idx] = {
        ...current,
        status: allowedStatuses.includes(body.status) ? body.status : current.status,
        preferredDate:
          typeof body.preferredDate === 'string' && body.preferredDate.trim()
            ? body.preferredDate.trim()
            : current.preferredDate,
        preferredTime:
          typeof body.preferredTime === 'string' && body.preferredTime.trim()
            ? body.preferredTime.trim()
            : current.preferredTime,
        adminNotes:
          typeof body.adminNotes === 'string' ? body.adminNotes.trim() : current.adminNotes || '',
        updatedAt: new Date().toISOString(),
      };

      await writeDb(db);

      logAdminActivity({
        actorUserId: req.adminUser.id,
        actorEmail: req.adminUser.email,
        action: body.status === 'Cancelled' ? 'appointment.cancelled' : 'appointment.updated',
        module: 'appointments',
        targetType: 'appointment',
        targetId: ref,
        metadata: { status: db.appointments[idx].status },
        req,
      });

      return res.json(db.appointments[idx]);
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Failed to update appointment.' });
    }
  }
);

/* ========================
   Contact Form Messages
   ======================== */

router.get('/inquiries', requirePermission('appointments.view'), asyncRoute(async (_req, res) => {
  const { inquiries } = await readCollections('inquiries');
  res.json({ inquiries: [...inquiries].reverse() });
}));

/* ========================
   Gallery Manager CMS
   ======================== */

router.get(
  '/gallery',
  requireAnyPermission(['media.manage', 'content.view']),
  async (_req, res) => {
    try {
      const db = await readDb();
      res.json({ items: sortGalleryItems(db.gallery, { includeHidden: true }) });
    } catch {
      res.status(500).json({ error: 'Failed to load gallery.' });
    }
  }
);

router.put('/gallery/reorder', requirePermission('media.manage'), async (req, res) => {
  try {
    const { orderedIds } = req.body || {};
    if (!Array.isArray(orderedIds)) {
      return res.status(400).json({ error: 'orderedIds array is required.' });
    }

    const db = await readDb();
    const orderMap = new Map(orderedIds.map((id, idx) => [String(id), idx + 1]));
    db.gallery = db.gallery.map((item) => ({
      ...item,
      displayOrder: orderMap.has(item.id) ? orderMap.get(item.id) : item.displayOrder,
    }));

    await writeDb(db);
    return res.json({ items: sortGalleryItems(db.gallery, { includeHidden: true }) });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to reorder gallery.' });
  }
});

router.post('/gallery', requirePermission('media.manage'), async (req, res) => {
  try {
    const body = req.body || {};
    const title = String(body.title || '').trim();
    const image = sanitizeImageUrl(body.image, '');
    if (!title || !image) {
      return res.status(400).json({ error: 'Title and a valid image path or upload are required.' });
    }

    const db = await readDb();
    const maxOrder = db.gallery.reduce((m, item) => Math.max(m, Number(item.displayOrder) || 0), 0);
    const type = body.type === 'poster' ? 'poster' : 'photo';
    const orientation = ALLOWED_ORIENTATIONS.includes(body.orientation)
      ? body.orientation
      : type === 'poster'
        ? 'poster'
        : 'landscape';
    const category = ALLOWED_GALLERY_CATEGORIES.includes(body.category)
      ? body.category
      : type === 'poster'
        ? 'New Doctor Posters'
        : 'Hospital & Facilities';

    const newItem = {
      id: `gal-${crypto.randomUUID().slice(0, 8)}`,
      type,
      title,
      caption: String(body.caption || '').trim(),
      category,
      image,
      orientation,
      displayOrder: Number.isFinite(Number(body.displayOrder))
        ? Math.max(1, Math.floor(Number(body.displayOrder)))
        : maxOrder + 1,
      visible: body.visible !== false,
      posterMeta:
        type === 'poster'
          ? {
              badge: String(body.posterMeta?.badge || 'New Visiting Specialist').trim(),
              doctorName: String(body.posterMeta?.doctorName || title).trim(),
              qualifications: String(body.posterMeta?.qualifications || '').trim(),
              specialty: String(body.posterMeta?.specialty || '').trim(),
              schedule: String(body.posterMeta?.schedule || '').trim(),
              doctorSlug: String(body.posterMeta?.doctorSlug || '').trim(),
              accent: body.posterMeta?.accent === 'berry' ? 'berry' : 'sapphire',
            }
          : undefined,
      createdAt: new Date().toISOString(),
    };

    db.gallery.push(newItem);
    await writeDb(db);

    logAdminActivity({
      actorUserId: req.adminUser.id,
      actorEmail: req.adminUser.email,
      action: 'gallery.created',
      module: 'media',
      targetType: 'gallery_item',
      targetId: newItem.id,
      metadata: { title: newItem.title, category: newItem.category },
      req,
    });

    return res.status(201).json(newItem);
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to add gallery item.' });
  }
});

router.put('/gallery/:id', requirePermission('media.manage'), async (req, res) => {
  try {
    const db = await readDb();
    const idx = db.gallery.findIndex((item) => item.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Gallery item not found.' });
    }

    const existing = db.gallery[idx];
    const body = req.body || {};
    const type = body.type === 'poster' ? 'poster' : body.type === 'photo' ? 'photo' : existing.type;

    const updated = {
      ...existing,
      type,
      title: typeof body.title === 'string' && body.title.trim() ? body.title.trim() : existing.title,
      caption: typeof body.caption === 'string' ? body.caption.trim() : existing.caption,
      category: ALLOWED_GALLERY_CATEGORIES.includes(body.category)
        ? body.category
        : existing.category,
      image: body.image !== undefined ? sanitizeImageUrl(body.image, existing.image) : existing.image,
      orientation: ALLOWED_ORIENTATIONS.includes(body.orientation)
        ? body.orientation
        : existing.orientation,
      displayOrder: Number.isFinite(Number(body.displayOrder))
        ? Math.max(1, Math.floor(Number(body.displayOrder)))
        : existing.displayOrder,
      visible: body.visible !== undefined ? Boolean(body.visible) : existing.visible,
      posterMeta:
        type === 'poster'
          ? {
              badge: String(
                body.posterMeta?.badge ?? existing.posterMeta?.badge ?? 'New Visiting Specialist'
              ).trim(),
              doctorName: String(
                body.posterMeta?.doctorName ?? existing.posterMeta?.doctorName ?? existing.title
              ).trim(),
              qualifications: String(
                body.posterMeta?.qualifications ?? existing.posterMeta?.qualifications ?? ''
              ).trim(),
              specialty: String(
                body.posterMeta?.specialty ?? existing.posterMeta?.specialty ?? ''
              ).trim(),
              schedule: String(
                body.posterMeta?.schedule ?? existing.posterMeta?.schedule ?? ''
              ).trim(),
              doctorSlug: String(
                body.posterMeta?.doctorSlug ?? existing.posterMeta?.doctorSlug ?? ''
              ).trim(),
              accent:
                (body.posterMeta?.accent ?? existing.posterMeta?.accent) === 'berry'
                  ? 'berry'
                  : 'sapphire',
            }
          : undefined,
    };

    db.gallery[idx] = updated;
    await writeDb(db);
    return res.json(updated);
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to update gallery item.' });
  }
});

router.delete('/gallery/:id', requirePermission('media.manage'), async (req, res) => {
  try {
    const db = await readDb();
    const before = db.gallery.length;
    db.gallery = db.gallery.filter((item) => item.id !== req.params.id);
    if (db.gallery.length === before) {
      return res.status(404).json({ error: 'Gallery item not found.' });
    }
    await writeDb(db);
    logAdminActivity({
      actorUserId: req.adminUser.id,
      actorEmail: req.adminUser.email,
      action: 'gallery.deleted',
      module: 'media',
      targetType: 'gallery_item',
      targetId: req.params.id,
      metadata: {},
      req,
    });
    return res.json({ deleted: true, id: req.params.id });
  } catch {
    return res.status(500).json({ error: 'Failed to delete gallery item.' });
  }
});

/* ========================
   Blog & News CMS
   ======================== */

router.get('/blog', requirePermission('content.view'), async (_req, res) => {
  try {
    const db = await readDb();
    const posts = filterAndSortBlogPosts(db.blogPosts, {
      includeExpired: true,
      includeDrafts: true,
    });
    res.json({ posts });
  } catch {
    res.status(500).json({ error: 'Failed to load blog posts.' });
  }
});

router.put('/blog/reorder', requirePermission('content.update'), async (req, res) => {
  try {
    const { orderedIds } = req.body || {};
    if (!Array.isArray(orderedIds)) {
      return res.status(400).json({ error: 'orderedIds array is required.' });
    }

    const db = await readDb();
    const orderMap = new Map(orderedIds.map((id, idx) => [String(id), idx + 1]));
    db.blogPosts = db.blogPosts.map((post) => ({
      ...post,
      displayOrder: orderMap.has(post.id) ? orderMap.get(post.id) : post.displayOrder,
    }));

    await writeDb(db);
    return res.json({
      posts: filterAndSortBlogPosts(db.blogPosts, { includeExpired: true, includeDrafts: true }),
    });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to reorder blog posts.' });
  }
});

router.post('/blog', requirePermission('content.create'), async (req, res) => {
  try {
    const body = req.body || {};
    const title = String(body.title || '').trim();
    if (!title) {
      return res.status(400).json({ error: 'Post title is required.' });
    }

    const wantsPublish = body.status !== 'draft';
    if (wantsPublish && !hasPermission(req.adminUser.permissions, 'content.publish')) {
      return res.status(403).json({
        error: 'You can save drafts, but publishing requires the content.publish permission.',
        code: 'FORBIDDEN',
      });
    }

    const db = await readDb();
    let slug = slugify(body.slug || title);
    if (db.blogPosts.some((p) => p.slug === slug)) {
      slug = `${slug}-${Date.now().toString().slice(-4)}`;
    }

    const paragraphs = Array.isArray(body.paragraphs)
      ? body.paragraphs.map((p) => String(p).trim()).filter(Boolean)
      : String(body.content || '')
          .split(/\n{2,}|\n/)
          .map((p) => p.trim())
          .filter(Boolean);

    const publishedAt =
      typeof body.publishedAt === 'string' && !Number.isNaN(new Date(body.publishedAt).getTime())
        ? new Date(body.publishedAt).toISOString()
        : new Date().toISOString();

    const maxOrder = db.blogPosts.reduce((m, p) => Math.max(m, Number(p.displayOrder) || 0), 0);
    const publishDurationDays = Number.isFinite(Number(body.publishDurationDays))
      ? Math.max(0, Math.floor(Number(body.publishDurationDays)))
      : 30;

    const newPost = {
      id: `post-${crypto.randomUUID().slice(0, 8)}`,
      slug,
      title,
      category: ALLOWED_BLOG_CATEGORIES.includes(body.category) ? body.category : 'Hospital News',
      date: formatReadableDate(publishedAt),
      publishedAt,
      publishDurationDays,
      displayOrder: Number.isFinite(Number(body.displayOrder))
        ? Math.max(1, Math.floor(Number(body.displayOrder)))
        : maxOrder + 1,
      pinned: Boolean(body.pinned),
      status: body.status === 'draft' ? 'draft' : 'published',
      author: String(body.author || req.adminUser.fullName || 'Royal Hospital Desk').trim(),
      relatedDoctorSlug: String(body.relatedDoctorSlug || '').trim() || null,
      image: sanitizeImageUrl(body.image, '/assets/gallery/pathology-lab.jpg'),
      excerpt:
        String(body.excerpt || '').trim() ||
        (paragraphs[0] ? paragraphs[0].slice(0, 180) : title),
      paragraphs: paragraphs.length ? paragraphs : [title],
    };

    db.blogPosts.push(newPost);
    await writeDb(db);

    logAdminActivity({
      actorUserId: req.adminUser.id,
      actorEmail: req.adminUser.email,
      action: 'blog.created',
      module: 'content',
      targetType: 'blog_post',
      targetId: newPost.id,
      metadata: { title: newPost.title, status: newPost.status },
      req,
    });

    return res.status(201).json(newPost);
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to create blog post.' });
  }
});

router.put('/blog/:id', requirePermission('content.update'), async (req, res) => {
  try {
    const db = await readDb();
    const idx = db.blogPosts.findIndex((p) => p.id === req.params.id || p.slug === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Blog post not found.' });
    }

    const existing = db.blogPosts[idx];
    const body = req.body || {};

    if (
      body.status === 'published' &&
      existing.status !== 'published' &&
      !hasPermission(req.adminUser.permissions, 'content.publish')
    ) {
      return res.status(403).json({
        error: 'Publishing posts requires the content.publish permission.',
        code: 'FORBIDDEN',
      });
    }

    const paragraphs =
      body.paragraphs !== undefined
        ? Array.isArray(body.paragraphs)
          ? body.paragraphs.map((p) => String(p).trim()).filter(Boolean)
          : existing.paragraphs
        : body.content !== undefined
          ? String(body.content)
              .split(/\n{2,}|\n/)
              .map((p) => p.trim())
              .filter(Boolean)
          : existing.paragraphs;

    const publishedAt =
      typeof body.publishedAt === 'string' && !Number.isNaN(new Date(body.publishedAt).getTime())
        ? new Date(body.publishedAt).toISOString()
        : existing.publishedAt;

    const updated = {
      ...existing,
      title: typeof body.title === 'string' && body.title.trim() ? body.title.trim() : existing.title,
      category: ALLOWED_BLOG_CATEGORIES.includes(body.category) ? body.category : existing.category,
      publishedAt,
      date: formatReadableDate(publishedAt),
      publishDurationDays: Number.isFinite(Number(body.publishDurationDays))
        ? Math.max(0, Math.floor(Number(body.publishDurationDays)))
        : existing.publishDurationDays,
      displayOrder: Number.isFinite(Number(body.displayOrder))
        ? Math.max(1, Math.floor(Number(body.displayOrder)))
        : existing.displayOrder,
      pinned: body.pinned !== undefined ? Boolean(body.pinned) : existing.pinned,
      status: body.status === 'draft' ? 'draft' : body.status === 'published' ? 'published' : existing.status,
      author: typeof body.author === 'string' && body.author.trim() ? body.author.trim() : existing.author,
      relatedDoctorSlug:
        body.relatedDoctorSlug !== undefined
          ? String(body.relatedDoctorSlug || '').trim() || null
          : existing.relatedDoctorSlug,
      image: body.image !== undefined ? sanitizeImageUrl(body.image, existing.image) : existing.image,
      excerpt: typeof body.excerpt === 'string' ? body.excerpt.trim() : existing.excerpt,
      paragraphs: paragraphs.length ? paragraphs : existing.paragraphs,
    };

    db.blogPosts[idx] = updated;
    await writeDb(db);
    return res.json(updated);
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to update blog post.' });
  }
});

router.delete('/blog/:id', requirePermission('content.publish'), async (req, res) => {
  try {
    const db = await readDb();
    const before = db.blogPosts.length;
    db.blogPosts = db.blogPosts.filter((p) => p.id !== req.params.id && p.slug !== req.params.id);
    if (db.blogPosts.length === before) {
      return res.status(404).json({ error: 'Blog post not found.' });
    }
    await writeDb(db);
    logAdminActivity({
      actorUserId: req.adminUser.id,
      actorEmail: req.adminUser.email,
      action: 'blog.deleted',
      module: 'content',
      targetType: 'blog_post',
      targetId: req.params.id,
      metadata: {},
      req,
    });
    return res.json({ deleted: true, id: req.params.id });
  } catch {
    return res.status(500).json({ error: 'Failed to delete blog post.' });
  }
});

/* ========================
   Services & Departments CMS
   ======================== */

router.get(
  '/services',
  requireAnyPermission(['services.view', 'departments.view']),
  async (_req, res) => {
    try {
      const db = await readDb();
      res.json({
        services: sortOrderedItems(db.services),
        specialties: sortOrderedItems(db.specialties),
      });
    } catch {
      res.status(500).json({ error: 'Failed to load services and departments.' });
    }
  }
);

router.put(
  '/services/:kind/reorder',
  requireAnyPermission(['services.manage', 'departments.manage']),
  async (req, res) => {
    try {
      const kind =
        req.params.kind === 'specialty'
          ? 'specialty'
          : req.params.kind === 'service'
            ? 'service'
            : null;
      if (!kind) {
        return res.status(400).json({ error: 'Kind must be service or specialty.' });
      }
      const required = kind === 'specialty' ? 'departments.manage' : 'services.manage';
      if (
        !hasPermission(req.adminUser.permissions, required) &&
        !hasPermission(req.adminUser.permissions, 'services.manage')
      ) {
        return res.status(403).json({ error: 'Access denied for this module.', code: 'FORBIDDEN' });
      }

      const { orderedSlugs } = req.body || {};
      if (!Array.isArray(orderedSlugs)) {
        return res.status(400).json({ error: 'orderedSlugs array is required.' });
      }

      const db = await readDb();
      const listKey = kind === 'specialty' ? 'specialties' : 'services';
      const orderMap = new Map(orderedSlugs.map((slug, idx) => [String(slug), idx + 1]));
      db[listKey] = db[listKey].map((item, idx) => ({
        ...item,
        displayOrder: orderMap.has(item.slug)
          ? orderMap.get(item.slug)
          : Number.isFinite(Number(item.displayOrder))
            ? Number(item.displayOrder)
            : orderedSlugs.length + idx + 1,
      }));

      await writeDb(db);
      logAdminActivity({
        actorUserId: req.adminUser.id,
        actorEmail: req.adminUser.email,
        action: kind === 'specialty' ? 'department.reordered' : 'service.reordered',
        module: kind === 'specialty' ? 'departments' : 'services',
        targetType: kind,
        targetId: 'all',
        metadata: { count: orderedSlugs.length },
        req,
      });

      return res.json({
        services: sortOrderedItems(db.services),
        specialties: sortOrderedItems(db.specialties),
      });
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Failed to reorder items.' });
    }
  }
);

router.post(
  '/services',
  requireAnyPermission(['services.manage', 'departments.manage']),
  async (req, res) => {
    try {
      const body = req.body || {};
      const kind = body.kind === 'specialty' ? 'specialty' : 'service';
      const required = kind === 'specialty' ? 'departments.manage' : 'services.manage';
      if (!hasPermission(req.adminUser.permissions, required) && !hasPermission(req.adminUser.permissions, 'services.manage')) {
        return res.status(403).json({ error: 'Access denied for this module.', code: 'FORBIDDEN' });
      }

      const db = await readDb();
      const listKey = kind === 'specialty' ? 'specialties' : 'services';
      const maxOrder = db[listKey].reduce(
        (max, s, idx) => Math.max(max, Number.isFinite(Number(s.displayOrder)) ? Number(s.displayOrder) : idx + 1),
        0
      );

      const item = normalizeServiceItem({ displayOrder: maxOrder + 1, ...body }, kind);
      if (
        db.services.some((s) => s.slug === item.slug) ||
        db.specialties.some((s) => s.slug === item.slug)
      ) {
        item.slug = `${item.slug}-${Date.now().toString().slice(-4)}`;
      }

      db[listKey].push(item);
      await writeDb(db);

      logAdminActivity({
        actorUserId: req.adminUser.id,
        actorEmail: req.adminUser.email,
        action: kind === 'specialty' ? 'department.created' : 'service.created',
        module: kind === 'specialty' ? 'departments' : 'services',
        targetType: kind,
        targetId: item.slug,
        metadata: { name: item.name },
        req,
      });

      return res.status(201).json({ kind, item });
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Failed to add service.' });
    }
  }
);

router.put(
  '/services/:kind/:slug',
  requireAnyPermission(['services.manage', 'departments.manage']),
  async (req, res) => {
    try {
      const kind =
        req.params.kind === 'specialty'
          ? 'specialty'
          : req.params.kind === 'service'
            ? 'service'
            : null;
      if (!kind) {
        return res.status(400).json({ error: 'Kind must be service or specialty.' });
      }
      if (!canManageServiceKind(req.adminUser, kind)) {
        return res.status(403).json({ error: 'Access denied for this module.', code: 'FORBIDDEN' });
      }

      const db = await readDb();
      const listKey = kind === 'specialty' ? 'specialties' : 'services';
      const idx = db[listKey].findIndex((item) => item.slug === req.params.slug);
      if (idx === -1) {
        return res.status(404).json({ error: 'Service or specialty not found.' });
      }

      const existing = db[listKey][idx];
      const updated = normalizeServiceItem(req.body || {}, kind, existing);
      db[listKey][idx] = updated;
      await writeDb(db);
      return res.json({ kind, item: updated });
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Failed to update service.' });
    }
  }
);

router.delete(
  '/services/:kind/:slug',
  requireAnyPermission(['services.manage', 'departments.manage']),
  async (req, res) => {
    try {
      const kind =
        req.params.kind === 'specialty'
          ? 'specialty'
          : req.params.kind === 'service'
            ? 'service'
            : null;
      if (!kind) {
        return res.status(400).json({ error: 'Kind must be service or specialty.' });
      }
      if (!canManageServiceKind(req.adminUser, kind)) {
        return res.status(403).json({ error: 'Access denied for this module.', code: 'FORBIDDEN' });
      }

      const db = await readDb();
      const listKey = kind === 'specialty' ? 'specialties' : 'services';
      const before = db[listKey].length;
      db[listKey] = db[listKey].filter((item) => item.slug !== req.params.slug);
      if (db[listKey].length === before) {
        return res.status(404).json({ error: 'Service or specialty not found.' });
      }

      await writeDb(db);
      return res.json({ deleted: true, kind, slug: req.params.slug });
    } catch {
      return res.status(500).json({ error: 'Failed to delete service.' });
    }
  }
);

/* ========================
   Full Site Content & Sections CMS
   ======================== */

router.get('/site-content', requirePermission('content.view'), async (_req, res) => {
  try {
    const db = await readDb();
    res.json({
      content: mergeSiteContent(DEFAULT_SITE_CONTENT, db.siteContent),
      defaults: DEFAULT_SITE_CONTENT,
    });
  } catch {
    res.status(500).json({ error: 'Failed to load site content.' });
  }
});

router.put('/site-content', requirePermission('content.update'), async (req, res) => {
  try {
    const patch = req.body?.content || req.body || {};
    if (!patch || typeof patch !== 'object') {
      return res.status(400).json({ error: 'Valid site content payload is required.' });
    }

    const db = await readDb();
    const current = mergeSiteContent(DEFAULT_SITE_CONTENT, db.siteContent);
    const merged = mergeSiteContent(current, patch);
    db.siteContent = merged;
    await writeDb(db);

    logAdminActivity({
      actorUserId: req.adminUser.id,
      actorEmail: req.adminUser.email,
      action: 'site_content.updated',
      module: 'content',
      targetType: 'site_content',
      targetId: 'global',
      metadata: { updatedSections: Object.keys(patch) },
      req,
    });

    return res.json({ content: merged });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to update site content.' });
  }
});

router.post('/site-content/reset', requirePermission('content.update'), async (req, res) => {
  try {
    const pageKey = typeof req.body?.pageKey === 'string' ? req.body.pageKey.trim() : '';
    const db = await readDb();
    const current = mergeSiteContent(DEFAULT_SITE_CONTENT, db.siteContent);

    if (pageKey && Object.prototype.hasOwnProperty.call(DEFAULT_SITE_CONTENT, pageKey)) {
      current[pageKey] = structuredClone(DEFAULT_SITE_CONTENT[pageKey]);
      db.siteContent = current;
    } else {
      db.siteContent = structuredClone(DEFAULT_SITE_CONTENT);
    }

    await writeDb(db);
    return res.json({ content: db.siteContent });
  } catch {
    return res.status(500).json({ error: 'Failed to reset site content.' });
  }
});

export default router;
