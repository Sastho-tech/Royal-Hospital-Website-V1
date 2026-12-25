import { useState } from 'react';
import { api } from '../../api.js';
import { prepareImageUpload } from '../../utils/imageUpload.js';
import Img from '../Img.jsx';

const GALLERY_CATEGORIES = [
  'Hospital & Facilities',
  'Diagnostics & Lab',
  'Patient Care',
  'New Doctor Posters',
];

const ORIENTATIONS = [
  { value: 'wide', label: 'Wide Feature (2 Columns · 16:9)' },
  { value: 'portrait', label: 'Tall Portrait (2 Rows · 3:4)' },
  { value: 'landscape', label: 'Standard Landscape (4:3)' },
  { value: 'square', label: 'Square Tile (1:1)' },
  { value: 'poster', label: 'Vertical Doctor Poster (2 Rows)' },
];

const HOSPITAL_ASSET_PRESETS = [
  { label: 'Pathology Laboratory', url: '/assets/gallery/pathology-lab.jpg' },
  { label: 'Ultrasound Chamber', url: '/assets/gallery/ultrasound-chamber.jpg' },
  { label: '24/7 Emergency & Triage', url: '/assets/gallery/emergency-triage.jpg' },
  { label: '24-Hour Pharmacy', url: '/assets/gallery/pharmacy-counter.jpg' },
  { label: 'Patient Consultation', url: '/assets/hero-photo.png' },
  { label: 'Bedside Nursing Care', url: '/assets/story-photo.png' },
  { label: 'Diagnostic Imaging Unit', url: '/assets/diagnostics-photo.png' },
];

const EMPTY_GALLERY_FORM = {
  id: '',
  type: 'photo',
  title: '',
  caption: '',
  category: 'Hospital & Facilities',
  image: '/assets/gallery/pathology-lab.jpg',
  orientation: 'landscape',
  displayOrder: 1,
  visible: true,
  posterMeta: {
    badge: 'New Visiting Specialist',
    doctorName: '',
    qualifications: '',
    specialty: '',
    schedule: '',
    doctorSlug: '',
    accent: 'sapphire',
  },
};

export default function AdminGalleryPanel({ items, doctors, onRefresh, onNotify }) {
  const [form, setForm] = useState({ ...EMPTY_GALLERY_FORM, displayOrder: items.length + 1 });
  const [editingId, setEditingId] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const startNew = (type = 'photo') => {
    setEditingId('');
    setForm({
      ...EMPTY_GALLERY_FORM,
      type,
      category: type === 'poster' ? 'New Doctor Posters' : 'Hospital & Facilities',
      orientation: type === 'poster' ? 'poster' : 'landscape',
      displayOrder: items.length + 1,
    });
  };

  const startEdit = (item) => {
    setEditingId(item.id);
    setForm({
      ...EMPTY_GALLERY_FORM,
      ...item,
      posterMeta: {
        ...EMPTY_GALLERY_FORM.posterMeta,
        ...(item.posterMeta || {}),
      },
    });
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await api.uploadAdminImage(await prepareImageUpload(file));
      setForm((prev) => ({ ...prev, image: uploaded.url }));
      onNotify('Gallery image uploaded successfully.');
    } catch (err) {
      onNotify(err.message || 'Image upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const fillFromDoctor = (slug) => {
    const doc = doctors.find((d) => d.slug === slug);
    if (!doc) return;
    setForm((prev) => ({
      ...prev,
      title: prev.title || `New Specialist: ${doc.name}`,
      image: doc.portrait || prev.image,
      posterMeta: {
        ...prev.posterMeta,
        doctorSlug: doc.slug,
        doctorName: doc.name,
        qualifications: doc.qualifications || '',
        specialty: doc.specialty || '',
        schedule: `${(doc.chamberDays || []).join(', ')} · ${doc.chamberHours || ''}`,
      },
    }));
  };

  const handleMove = async (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const reordered = [...items];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    try {
      await api.reorderAdminGallery(reordered.map((i) => i.id));
      await onRefresh();
      onNotify('Gallery display order updated.');
    } catch (err) {
      onNotify(err.message || 'Unable to reorder gallery.', 'error');
    }
  };

  const handleToggleVisible = async (item) => {
    try {
      await api.updateAdminGalleryItem(item.id, { visible: !item.visible });
      await onRefresh();
      onNotify(item.visible ? 'Hidden from public gallery.' : 'Published to public gallery.');
    } catch (err) {
      onNotify(err.message || 'Update failed.', 'error');
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete "${item.title}"? This cannot be undone.`)) return;
    try {
      await api.deleteAdminGalleryItem(item.id);
      if (editingId === item.id) startNew('photo');
      await onRefresh();
      onNotify(`Removed "${item.title}" from gallery.`);
    } catch (err) {
      onNotify(err.message || 'Delete failed.', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await api.updateAdminGalleryItem(editingId, form);
        onNotify('Gallery item updated.');
      } else {
        await api.createAdminGalleryItem(form);
        onNotify('Added new item to Gallery.');
        startNew('photo');
      }
      await onRefresh();
    } catch (err) {
      onNotify(err.message || 'Failed to save gallery item.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-split-grid">
      {/* Left: Ordered Gallery Items List */}
      <div className="admin-panel-card">
        <div className="admin-panel-head">
          <div>
            <h3>Gallery Order &amp; Visibility ({items.length})</h3>
            <p>Move items up or down to arrange your dynamic masonry grid</p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-outline admin-btn-sm" onClick={() => startNew('poster')}>
              + New Poster
            </button>
            <button type="button" className="btn btn-primary admin-btn-sm" onClick={() => startNew('photo')}>
              + Add Photo
            </button>
          </div>
        </div>

        <div className="admin-list-scroll">
          {items.map((item, idx) => (
            <div
              key={item.id}
              className={`admin-media-row ${editingId === item.id ? 'active' : ''}`}
            >
              <Img
                sizes="160px"
                src={item.image}
                alt={item.title}
                className="admin-media-thumb"
              />
              <div className="admin-media-info">
                <strong>
                  <span className="tabular-nums">#{item.displayOrder}</span> · {item.title}
                </strong>
                <span>
                  {item.category} · {item.type === 'poster' ? 'Doctor Poster' : item.orientation} ·{' '}
                  {item.visible !== false ? 'Visible' : 'Hidden'}
                </span>
              </div>
              <div className="admin-row-actions">
                <button
                  type="button"
                  className="admin-icon-btn"
                  disabled={idx === 0}
                  onClick={() => handleMove(idx, -1)}
                  aria-label="Move up"
                  title="Move up"
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="admin-icon-btn"
                  disabled={idx === items.length - 1}
                  onClick={() => handleMove(idx, 1)}
                  aria-label="Move down"
                  title="Move down"
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="admin-text-btn"
                  onClick={() => startEdit(item)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="admin-text-btn"
                  onClick={() => handleToggleVisible(item)}
                >
                  {item.visible !== false ? 'Hide' : 'Show'}
                </button>
                <button
                  type="button"
                  className="admin-text-btn danger"
                  onClick={() => handleDelete(item)}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Right: Upload / Edit Form */}
      <form className="admin-panel-card" onSubmit={handleSubmit}>
        <div className="admin-panel-head">
          <div>
            <h3>{editingId ? 'Edit Gallery Item' : 'Upload Photo or Create Poster'}</h3>
            <p>Configure orientation, masonry span, display position, and visibility</p>
          </div>
          <button type="submit" className="btn btn-primary admin-btn-sm" disabled={saving || uploading}>
            {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Publish to Gallery'}
          </button>
        </div>

        <div className="admin-form-grid-2">
          <label className="admin-field">
            <span>Item Type</span>
            <select
              className="select"
              value={form.type}
              onChange={(e) => {
                const nextType = e.target.value;
                setForm({
                  ...form,
                  type: nextType,
                  orientation: nextType === 'poster' ? 'poster' : 'landscape',
                  category: nextType === 'poster' ? 'New Doctor Posters' : form.category,
                });
              }}
            >
              <option value="photo">Hospital Photograph</option>
              <option value="poster">New Doctor Promotional Poster</option>
            </select>
          </label>

          <label className="admin-field">
            <span>Masonry Orientation &amp; Size</span>
            <select
              className="select"
              value={form.orientation}
              onChange={(e) => setForm({ ...form, orientation: e.target.value })}
            >
              {ORIENTATIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="admin-field">
          <span>Title *</span>
          <input
            type="text"
            className="input"
            required
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="e.g. Modern Ultrasound Chamber"
          />
        </label>

        <label className="admin-field">
          <span>Caption / Description</span>
          <textarea
            className="textarea"
            rows={2}
            value={form.caption}
            onChange={(e) => setForm({ ...form, caption: e.target.value })}
            placeholder="Brief description shown on hover and lightbox..."
          />
        </label>

        <div className="admin-form-grid-2">
          <label className="admin-field">
            <span>Gallery Category</span>
            <select
              className="select"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              {GALLERY_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label className="admin-field">
            <span>Display Position Order</span>
            <input
              type="number"
              min={1}
              className="input tabular-nums"
              value={form.displayOrder}
              onChange={(e) => setForm({ ...form, displayOrder: Number(e.target.value) })}
            />
          </label>
        </div>

        {/* Image Upload & Preview */}
        <div className="admin-upload-box">
          {form.image && (
            <Img
              sizes="160px"
              src={form.image}
              alt="Preview"
              className="admin-upload-preview"
            />
          )}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label className="admin-field">
              <span>Upload Image from Device (PNG, JPG, WEBP · Max 5MB)</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileUpload}
                disabled={uploading}
              />
            </label>
            <label className="admin-field">
              <span>Or choose from Hospital Media Library</span>
              <select
                className="select"
                value={HOSPITAL_ASSET_PRESETS.some((p) => p.url === form.image) ? form.image : ''}
                onChange={(e) => e.target.value && setForm({ ...form, image: e.target.value })}
              >
                <option value="">Select preset photo...</option>
                {HOSPITAL_ASSET_PRESETS.map((p) => (
                  <option key={p.url} value={p.url}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {/* Poster-specific fields */}
        {form.type === 'poster' && (
          <div className="admin-poster-fields">
            <label className="admin-field">
              <span>Auto-fill from Existing Doctor</span>
              <select
                className="select"
                value={form.posterMeta?.doctorSlug || ''}
                onChange={(e) => fillFromDoctor(e.target.value)}
              >
                <option value="">Choose a doctor to populate poster...</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.slug}>
                    {d.name} ({d.specialty})
                  </option>
                ))}
              </select>
            </label>

            <div className="admin-form-grid-2">
              <label className="admin-field">
                <span>Poster Header Label</span>
                <input
                  type="text"
                  className="input"
                  value={form.posterMeta?.badge || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      posterMeta: { ...form.posterMeta, badge: e.target.value },
                    })
                  }
                />
              </label>
              <label className="admin-field">
                <span>Poster Theme Accent</span>
                <select
                  className="select"
                  value={form.posterMeta?.accent || 'sapphire'}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      posterMeta: { ...form.posterMeta, accent: e.target.value },
                    })
                  }
                >
                  <option value="sapphire">Midnight Sapphire</option>
                  <option value="berry">Royal Berry</option>
                </select>
              </label>
              <label className="admin-field">
                <span>Doctor Name on Poster</span>
                <input
                  type="text"
                  className="input"
                  value={form.posterMeta?.doctorName || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      posterMeta: { ...form.posterMeta, doctorName: e.target.value },
                    })
                  }
                />
              </label>
              <label className="admin-field">
                <span>Specialty Line</span>
                <input
                  type="text"
                  className="input"
                  value={form.posterMeta?.specialty || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      posterMeta: { ...form.posterMeta, specialty: e.target.value },
                    })
                  }
                />
              </label>
            </div>

            <label className="admin-field">
              <span>Chamber Schedule Line</span>
              <input
                type="text"
                className="input"
                value={form.posterMeta?.schedule || ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    posterMeta: { ...form.posterMeta, schedule: e.target.value },
                  })
                }
                placeholder="e.g. Sat, Sun, Tue & Fri · 3:00 PM – 8:00 PM"
              />
            </label>
          </div>
        )}

        <label className="admin-checkbox-row">
          <input
            type="checkbox"
            checked={form.visible !== false}
            onChange={(e) => setForm({ ...form, visible: e.target.checked })}
          />
          <span>Visible on public Gallery page</span>
        </label>
      </form>
    </div>
  );
}
