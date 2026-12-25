import { Router } from 'express';
import { readCollections } from '../store/jsonStore.js';
import { sortOrderedItems } from '../utils/cmsLogic.js';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    const db = await readCollections('services', 'specialties');
    res.json({
      specialties: sortOrderedItems(db.specialties),
      services: sortOrderedItems(db.services),
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to load services' });
  }
});

router.get('/:slug', async (req, res) => {
  try {
    const db = await readCollections('services', 'specialties');
    const item =
      db.specialties.find((s) => s.slug === req.params.slug) ||
      db.services.find((s) => s.slug === req.params.slug);

    if (!item) {
      return res.status(404).json({ error: 'Service or specialty not found' });
    }
    return res.json(item);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load service details' });
  }
});

export default router;
