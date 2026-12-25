import { Router } from 'express';
import { DEFAULT_SITE_CONTENT } from '../data/siteContentSeed.js';
import { readCollections } from '../store/jsonStore.js';
import { mergeSiteContent } from '../utils/cmsLogic.js';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    const db = await readCollections('siteContent');
    const content = mergeSiteContent(DEFAULT_SITE_CONTENT, db.siteContent);
    res.json({ content });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to load site content' });
  }
});

export default router;
