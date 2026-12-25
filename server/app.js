import cors from 'cors';
import express from 'express';
import { registerStaticRoutes } from '#platform';
import { getDb } from './db/database.js';
import { HOSPITAL_INFO } from './data/seed.js';
import { isAllowedAdminOrigin } from './middleware/adminSecurity.js';
import adminRouter from './routes/admin.js';
import { createAdminAuthRouter } from './routes/adminAuth.js';
import adminStaffRouter from './routes/adminStaff.js';
import analyticsRouter from './routes/analytics.js';
import appointmentsRouter from './routes/appointments.js';
import doctorsRouter from './routes/doctors.js';
import galleryRouter from './routes/gallery.js';
import inquiriesRouter from './routes/inquiries.js';
import journalRouter from './routes/journal.js';
import patientAuthRouter from './routes/patientAuth.js';
import servicesRouter from './routes/services.js';
import siteContentRouter from './routes/siteContent.js';

export function createApp({ adminAuthRouter = createAdminAuthRouter() } = {}) {
  // Ensure SQLite database migrations & RBAC roles are ready at startup
  getDb();

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Baseline security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.use(express.json({ limit: '8mb' }));

  // Public read-only endpoints use standard CORS; authenticated admin & patient endpoints use strict origin allowlist + credentials
  const publicCors = cors({
    methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
  });

  const authenticatedCors = cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      return callback(null, isAllowedAdminOrigin(origin));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'X-Requested-With'],
  });

  // Public Hospital Website APIs (Read-only & public intake)
  app.get('/api/health', publicCors, (_req, res) => {
    res.json({ status: 'ok', service: 'royal-hospital-api' });
  });

  app.get('/api/hospital', publicCors, (_req, res) => {
    res.json(HOSPITAL_INFO);
  });

  app.use('/api/doctors', publicCors, doctorsRouter);
  app.use('/api/services', publicCors, servicesRouter);
  app.use('/api/appointments', authenticatedCors, appointmentsRouter);
  app.use('/api/inquiries', publicCors, inquiriesRouter);
  app.use('/api/journal', publicCors, journalRouter);
  app.use('/api/blog', publicCors, journalRouter);
  app.use('/api/gallery', publicCors, galleryRouter);
  app.use('/api/site-content', publicCors, siteContentRouter);
  app.use('/api/analytics', authenticatedCors, analyticsRouter);

  // Isolated Patient Authentication Domain (Separate from Staff/Admin Auth)
  app.use('/api/patient/auth', authenticatedCors, patientAuthRouter);

  // Isolated Hospital Admin Portal APIs (HttpOnly Session + CSRF + Backend RBAC)
  app.use('/api/admin', authenticatedCors, adminAuthRouter);
  app.use('/api/admin', authenticatedCors, adminStaffRouter);
  app.use('/api/admin', authenticatedCors, adminRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  registerStaticRoutes(app);

  // Four parameters mark this as Express's error handler. Never expose stack traces.
  app.use((err, _req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status >= 400 && err.status < 500 ? err.status : 500;
    if (status === 500) console.error(err);
    return res.status(status).json({
      error:
        status === 413
          ? 'The request is too large.'
          : status < 500
            ? 'Invalid request.'
            : 'Something went wrong. Please try again.',
    });
  });

  return app;
}
