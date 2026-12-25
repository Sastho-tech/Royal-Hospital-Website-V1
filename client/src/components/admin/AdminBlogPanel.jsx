import { useState } from 'react';
import { api } from '../../api.js';
import { hospitalDateOf, hospitalToday, publishTimestamp } from '../../utils/hospitalDate.js';
import { prepareImageUpload } from '../../utils/imageUpload.js';
import Img from '../Img.jsx';

const BLOG_CATEGORIES = [
  'New Doctor Joining',
  'Hospital News',
  'Announcements',
  'Health Articles',
];

const DURATION_PRESETS = [
  { days: 7, label: '7 days' },
  { days: 15, label: '15 days' },
  { days: 30, label: '30 days' },
  { days: 60, label: '60 days' },
  { days: 90, label: '90 days' },
  { days: 0, label: 'Evergreen' },
];

const COVER_PRESETS = [
  { label: 'Pathology Lab', url: '/assets/gallery/pathology-lab.jpg' },
  { label: 'Ultrasound Suite', url: '/assets/gallery/ultrasound-chamber.jpg' },
  { label: 'Emergency & Triage', url: '/assets/gallery/emergency-triage.jpg' },
  { label: '24-Hour Pharmacy', url: '/assets/gallery/pharmacy-counter.jpg' },
  { label: 'Diabetes Care', url: '/assets/journal-diabetes.png' },
  { label: 'Family Wellbeing', url: '/assets/journal-wellbeing.png' },
  { label: 'Healthy Life', url: '/assets/journal-healthy-life.png' },
];



function makeEmptyPost(nextOrder = 1) {
  return {
    id: '',
    title: '',
    category: 'Hospital News',
    author: 'Royal Hospital Desk',
    image: '/assets/gallery/pathology-lab.jpg',
    excerpt: '',
    content: '',
    displayOrder: nextOrder,
    pinned: false,
    status: 'published',
    publishedAt: hospitalToday(),
    publishDurationDays: 30,
    relatedDoctorSlug: '',
  };
}

export default function AdminBlogPanel({ posts, doctors, onRefresh, onNotify }) {
  const [editingId, setEditingId] = useState('');
  const [form, setForm] = useState(() => makeEmptyPost(posts.length + 1));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const startNew = () => {
    setEditingId('');
    setForm(makeEmptyPost(posts.length + 1));
  };

  const startEdit = (post) => {
    setEditingId(post.id);
    setForm({
      id: post.id,
      title: post.title || '',
      category: post.category || 'Hospital News',
      author: post.author || 'Royal Hospital Desk',
      image: post.image || '/assets/gallery/pathology-lab.jpg',
      excerpt: post.excerpt || '',
      content: Array.isArray(post.paragraphs) ? post.paragraphs.join('\n\n') : '',
      displayOrder: post.displayOrder || 1,
      pinned: Boolean(post.pinned),
      status: post.status || 'published',
      publishedAt: post.publishedAt ? hospitalDateOf(post.publishedAt) : hospitalToday(),
      publishDurationDays: Number.isFinite(Number(post.publishDurationDays))
        ? Number(post.publishDurationDays)
        : 0,
      relatedDoctorSlug: post.relatedDoctorSlug || '',
    });
  };

  const handleUploadCover = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await api.uploadAdminImage(await prepareImageUpload(file));
      setForm((prev) => ({ ...prev, image: uploaded.url }));
      onNotify('Blog cover image uploaded.');
    } catch (err) {
      onNotify(err.message || 'Cover image upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleMove = async (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= posts.length) return;
    const nextList = [...posts];
    const [moved] = nextList.splice(index, 1);
    nextList.splice(target, 0, moved);
    try {
      await api.reorderAdminBlog(nextList.map((p) => p.id));
      await onRefresh();
      onNotify('Blog display order updated.');
    } catch (err) {
      onNotify(err.message || 'Unable to reorder posts.', 'error');
    }
  };

  const handleDelete = async (post) => {
    if (!window.confirm(`Delete "${post.title}"? This cannot be undone.`)) return;
    try {
      await api.deleteAdminBlogPost(post.id);
      if (editingId === post.id) startNew();
      await onRefresh();
      onNotify(`Deleted "${post.title}".`);
    } catch (err) {
      onNotify(err.message || 'Delete failed.', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        publishedAt: publishTimestamp(
          form.publishedAt,
          posts.find((post) => post.id === editingId)?.publishedAt
        ),
        publishDurationDays: Number(form.publishDurationDays) || 0,
        displayOrder: Number(form.displayOrder) || 1,
      };
      if (editingId) {
        await api.updateAdminBlogPost(editingId, payload);
        onNotify('Blog post updated.');
      } else {
        await api.createAdminBlogPost(payload);
        onNotify('Published new Blog & News post.');
        startNew();
      }
      await onRefresh();
    } catch (err) {
      onNotify(err.message || 'Failed to save blog post.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const renderLifecycleLabel = (post) => {
    if (post.lifecycleState === 'draft') return 'Draft';
    if (post.lifecycleState === 'expired') return 'Expired';
    if (post.lifecycleState === 'scheduled') return 'Scheduled';
    if (post.lifecycleState === 'evergreen') return 'Live · Evergreen';
    return `Live · ${post.daysRemaining}d left`;
  };

  return (
    <div className="admin-split-grid">
      {/* Left: Posts List with Ordering & Expiry Status */}
      <div className="admin-panel-card">
        <div className="admin-panel-head">
          <div>
            <h3>Blog &amp; News Posts ({posts.length})</h3>
            <p>Manage display order, pinned status, and active publish window</p>
          </div>
          <button type="button" className="btn btn-primary admin-btn-sm" onClick={startNew}>
            + Write Post
          </button>
        </div>

        <div className="admin-list-scroll">
          {posts.map((post, idx) => (
            <div
              key={post.id}
              className={`admin-media-row ${editingId === post.id ? 'active' : ''}`}
            >
              <Img
                sizes="160px"
                src={post.image}
                alt={post.title}
                className="admin-media-thumb"
              />
              <div className="admin-media-info">
                <strong>
                  <span className="tabular-nums">#{post.displayOrder}</span>
                  {post.pinned ? ' ★' : ''} · {post.title}
                </strong>
                <span>
                  {post.category} · {renderLifecycleLabel(post)}
                </span>
              </div>
              <div className="admin-row-actions">
                <button
                  type="button"
                  className="admin-icon-btn"
                  disabled={idx === 0}
                  onClick={() => handleMove(idx, -1)}
                  aria-label="Move post up"
                  title="Move up"
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="admin-icon-btn"
                  disabled={idx === posts.length - 1}
                  onClick={() => handleMove(idx, 1)}
                  aria-label="Move post down"
                  title="Move down"
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="admin-text-btn"
                  onClick={() => startEdit(post)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="admin-text-btn danger"
                  onClick={() => handleDelete(post)}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Right: Full Blog Post Composer & Publish Duration Settings */}
      <form className="admin-panel-card" onSubmit={handleSubmit}>
        <div className="admin-panel-head">
          <div>
            <h3>{editingId ? 'Edit Post & Publish Settings' : 'Write New Blog / News Update'}</h3>
            <p>Configure content, cover image, display order, and how many days it stays live</p>
          </div>
          <button type="submit" className="btn btn-primary admin-btn-sm" disabled={saving || uploading}>
            {saving ? 'Saving...' : editingId ? 'Save Post' : 'Publish Post'}
          </button>
        </div>

        <label className="admin-field">
          <span>Headline / Title *</span>
          <input
            type="text"
            className="input"
            required
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="e.g. New Orthopaedic Specialist Joining Weekly Chambers"
          />
        </label>

        <div className="admin-form-grid-3">
          <label className="admin-field">
            <span>Category</span>
            <select
              className="select"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              {BLOG_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </label>

          <label className="admin-field">
            <span>Author / Desk</span>
            <input
              type="text"
              className="input"
              value={form.author}
              onChange={(e) => setForm({ ...form, author: e.target.value })}
            />
          </label>

          <label className="admin-field">
            <span>Status</span>
            <select
              className="select"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              <option value="published">Published</option>
              <option value="draft">Draft (Hidden)</option>
            </select>
          </label>
        </div>

        {/* Cover Image Upload */}
        <div className="admin-upload-box">
          {form.image && (
            <Img
              sizes="160px"
              src={form.image}
              alt="Post cover preview"
              className="admin-upload-preview"
            />
          )}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label className="admin-field">
              <span>Upload Cover Photo (PNG, JPG, WEBP)</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleUploadCover}
                disabled={uploading}
              />
            </label>
            <label className="admin-field">
              <span>Or choose from Hospital Cover Library</span>
              <select
                className="select"
                value={COVER_PRESETS.some((p) => p.url === form.image) ? form.image : ''}
                onChange={(e) => e.target.value && setForm({ ...form, image: e.target.value })}
              >
                <option value="">Select cover photo...</option>
                {COVER_PRESETS.map((p) => (
                  <option key={p.url} value={p.url}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <label className="admin-field">
          <span>Short Summary / Excerpt</span>
          <textarea
            className="textarea"
            rows={2}
            value={form.excerpt}
            onChange={(e) => setForm({ ...form, excerpt: e.target.value })}
            placeholder="Brief preview shown in the Blog & News feed..."
          />
        </label>

        <label className="admin-field">
          <span>Full Article Body (separate paragraphs with a blank line) *</span>
          <textarea
            className="textarea"
            rows={5}
            required
            value={form.content}
            onChange={(e) => setForm({ ...form, content: e.target.value })}
            placeholder="Write the full announcement, doctor introduction, or health article..."
          />
        </label>

        {/* Advanced Publishing & Duration Controls */}
        <div className="admin-publish-settings">
          <div className="admin-form-grid-3">
            <label className="admin-field">
              <span>Publish Date</span>
              <input
                type="date"
                className="input tabular-nums"
                value={form.publishedAt}
                onChange={(e) => setForm({ ...form, publishedAt: e.target.value })}
              />
            </label>

            <label className="admin-field">
              <span>Publish Duration (Days · 0 = Evergreen)</span>
              <input
                type="number"
                min={0}
                max={3650}
                className="input tabular-nums"
                value={form.publishDurationDays}
                onChange={(e) => setForm({ ...form, publishDurationDays: Number(e.target.value) })}
              />
            </label>

            <label className="admin-field">
              <span>Display Order</span>
              <input
                type="number"
                min={1}
                className="input tabular-nums"
                value={form.displayOrder}
                onChange={(e) => setForm({ ...form, displayOrder: Number(e.target.value) })}
              />
            </label>
          </div>

          <div className="admin-duration-presets">
            <span className="admin-hint">Quick duration:</span>
            {DURATION_PRESETS.map((preset) => (
              <button
                key={preset.days}
                type="button"
                className={`admin-preset-btn ${Number(form.publishDurationDays) === preset.days ? 'active' : ''}`}
                onClick={() => setForm({ ...form, publishDurationDays: preset.days })}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="admin-form-grid-2" style={{ alignItems: 'center' }}>
            <label className="admin-field">
              <span>Link Specialist Booking Card (Optional)</span>
              <select
                className="select"
                value={form.relatedDoctorSlug || ''}
                onChange={(e) => setForm({ ...form, relatedDoctorSlug: e.target.value })}
              >
                <option value="">No linked doctor</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.slug}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="admin-checkbox-row">
              <input
                type="checkbox"
                checked={Boolean(form.pinned)}
                onChange={(e) => setForm({ ...form, pinned: e.target.checked })}
              />
              <span>Pin as Featured Lead Story at top of Blog &amp; News</span>
            </label>
          </div>
        </div>
      </form>
    </div>
  );
}
