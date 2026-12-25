import { Router } from 'express';
import { generateReference, readDb, writeDb } from '../store/jsonStore.js';
import { createSlidingWindowRateLimiter, getClientIp } from '../utils/rateLimiter.js';
import { asyncRoute, cleanText } from '../utils/requestHelpers.js';

const router = Router();

// Generous, because many mobile users share one IP address
const inquiryLimiter = createSlidingWindowRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 30,
});

router.post('/', asyncRoute(async (req, res) => {
  const body = req.body || {};
  const name = cleanText(body.name, 120);
  const phone = cleanText(body.phone, 40);
  const message = cleanText(body.message, 3000);
  if (!name || !phone || !message) {
    return res.status(400).json({ error: 'Name, phone, and message are required.' });
  }
  if (!inquiryLimiter.consume(getClientIp(req)).allowed) {
    return res.status(429).json({ error: 'Too many messages. Please try again later or call the hospital.' });
  }

  const db = await readDb();
  const inquiry = {
    reference: generateReference('INQ'),
    name,
    phone,
    topic: cleanText(body.topic, 80) || 'General inquiry',
    message,
    createdAt: new Date().toISOString(),
  };

  db.inquiries.push(inquiry);
  await writeDb(db);

  return res.status(201).json(inquiry);
}));

export default router;
