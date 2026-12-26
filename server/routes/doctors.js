import { Router } from 'express';
import { applySasthoSchedule } from '../services/sasthoSchedule.js';
import { readCollections, readSasthoSchedule } from '../store/jsonStore.js';
import { sortOrderedItems } from '../utils/cmsLogic.js';

const router = Router();

router.get('/', async (req, res) => {
  try {
    const { search = '', specialty = '', day = '', featured } = req.query;
    const db = await readCollections('doctors');
    let results = applySasthoSchedule(sortOrderedItems(db.doctors), await readSasthoSchedule());

    if (featured === 'true') {
      results = results.filter((doc) => doc.featured);
    }

    if (specialty && specialty !== 'All doctors') {
      const target = String(specialty).toLowerCase();
      results = results.filter(
        (doc) =>
          (Array.isArray(doc.filterTags) &&
            doc.filterTags.some((tag) => tag.toLowerCase() === target)) ||
          (doc.specialty && doc.specialty.toLowerCase().includes(target))
      );
    }

    if (day && day !== 'All') {
      const targetDay = String(day).trim().toLowerCase();
      results = results.filter(
        (doc) =>
          Array.isArray(doc.chamberDays) &&
          doc.chamberDays.some((d) => d.toLowerCase() === targetDay)
      );
    }

    if (String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      results = results.filter(
        (doc) =>
          (doc.name && doc.name.toLowerCase().includes(q)) ||
          (doc.specialty && doc.specialty.toLowerCase().includes(q)) ||
          (doc.qualifications && doc.qualifications.toLowerCase().includes(q)) ||
          (Array.isArray(doc.filterTags) &&
            doc.filterTags.some((tag) => tag.toLowerCase().includes(q)))
      );
    }

    res.json({
      total: results.length,
      doctors: results,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to load doctors' });
  }
});

router.get('/:slug', async (req, res) => {
  try {
    const db = await readCollections('doctors');
    const doctor = db.doctors.find((doc) => doc.slug === req.params.slug);
    if (!doctor) {
      return res.status(404).json({ error: 'Doctor not found' });
    }
    return res.json(applySasthoSchedule([doctor], await readSasthoSchedule())[0]);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load doctor' });
  }
});

export default router;
