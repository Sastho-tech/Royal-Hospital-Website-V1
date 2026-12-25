import { Router } from 'express';
import { readCollections } from '../store/jsonStore.js';
import { computePostLifecycle, filterAndSortBlogPosts } from '../utils/cmsLogic.js';

const router = Router();

router.get('/', async (req, res) => {
  try {
    const { category = '', search = '' } = req.query;
    const db = await readCollections('blogPosts');
    const articles = filterAndSortBlogPosts(db.blogPosts, {
      category: String(category),
      search: String(search),
      includeExpired: false,
      includeDrafts: false,
    });
    res.json({ total: articles.length, articles });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to load blog posts' });
  }
});

router.get('/:slug', async (req, res) => {
  try {
    const db = await readCollections('blogPosts');
    const found = db.blogPosts.find((a) => a.slug === req.params.slug);
    if (!found) {
      return res.status(404).json({ error: 'Article not found' });
    }
    const lifecycle = computePostLifecycle(found);
    if (!lifecycle.isVisibleOnPublicFeed) {
      return res.status(404).json({ error: 'Article is no longer published' });
    }
    return res.json({ ...found, ...lifecycle });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load article' });
  }
});

export default router;
