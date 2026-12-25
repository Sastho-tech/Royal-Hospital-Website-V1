import { Router } from 'express';
import { readCollections } from '../store/jsonStore.js';
import { sortGalleryItems } from '../utils/cmsLogic.js';

const router = Router();

router.get('/', async (req, res) => {
  try {
    const { category = '' } = req.query;
    const db = await readCollections('gallery');
    const items = sortGalleryItems(db.gallery, {
      category: String(category),
      includeHidden: false,
    });
    res.json({ total: items.length, items });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to load gallery' });
  }
});

export default router;
