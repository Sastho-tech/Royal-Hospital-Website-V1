import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import AdminImageField from './AdminImageField.jsx';
import Img from '../Img.jsx';

const EMPTY_FORM = {
  kind: 'service',
  slug: '',
  name: '',
  nameBn: '',
  category: 'Diagnostics',
  categoryBn: '',
  filterTag: 'Medicine',
  filterTagBn: '',
  summary: '',
  summaryBn: '',
  image: '/assets/gallery/pathology-lab.jpg',
  imageAlt: '',
  pointsText: '',
};

export default function AdminServicesPanel({ services = [], specialties = [], onRefresh, onNotify }) {
  const [kindFilter, setKindFilter] = useState('service');
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState('edit'); // 'edit' | 'create'
  const [selectedSlug, setSelectedSlug] = useState(services[0]?.slug || '');
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const activeList = kindFilter === 'specialty' ? specialties : services;
  const filteredList = activeList.filter((item) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (item.name || '').toLowerCase().includes(q) ||
      (item.category || item.filterTag || '').toLowerCase().includes(q) ||
      (item.summary || '').toLowerCase().includes(q)
    );
  });

  const hydrateItem = (item, kind) => {
    if (!item) return;
    const bullets = kind === 'specialty' ? item.highlights || [] : item.details || [];
    setMode('edit');
    setConfirmDelete(false);
    setSelectedSlug(item.slug);
    setForm({
      kind,
      slug: item.slug,
      name: item.name || '',
      nameBn: item.nameBn || '',
      category: item.category || 'Hospital Care',
      categoryBn: item.categoryBn || '',
      filterTag: item.filterTag || 'Medicine',
      filterTagBn: item.filterTagBn || '',
      summary: item.summary || '',
      summaryBn: item.summaryBn || '',
      image: item.image || '/assets/diagnostics-photo.png',
      imageAlt: item.imageAlt || item.name || '',
      pointsText: bullets.join('\n'),
    });
  };

  useEffect(() => {
    if (mode === 'create') return;
    const list = kindFilter === 'specialty' ? specialties : services;
    const found = list.find((item) => item.slug === selectedSlug) || list[0];
    if (found) {
      hydrateItem(found, kindFilter);
    }
  }, [kindFilter, services, specialties, selectedSlug, mode]);

  const startCreate = () => {
    setMode('create');
    setConfirmDelete(false);
    setSelectedSlug('');
    setForm({
      ...EMPTY_FORM,
      kind: kindFilter,
      image:
        kindFilter === 'specialty'
          ? '/assets/services/cardiology.jpg'
          : '/assets/gallery/ultrasound-chamber.jpg',
    });
  };

  const moveItem = async (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= activeList.length) return;
    const orderedSlugs = activeList.map((item) => item.slug);
    const [moved] = orderedSlugs.splice(index, 1);
    orderedSlugs.splice(targetIndex, 0, moved);
    setReordering(true);
    try {
      await api.reorderAdminServices(kindFilter, orderedSlugs);
      await onRefresh();
      onNotify(
        kindFilter === 'specialty'
          ? 'Medical specialties display order updated.'
          : 'Hospital services display order updated.'
      );
    } catch (err) {
      onNotify(err.message || 'Failed to reorder items.', 'error');
    } finally {
      setReordering(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      onNotify('Card title is required.', 'error');
      return;
    }

    setSaving(true);
    try {
      const points = form.pointsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      const payload = {
        kind: form.kind,
        name: form.name.trim(),
        nameBn: form.nameBn.trim(),
        summary: form.summary.trim(),
        summaryBn: form.summaryBn.trim(),
        image: form.image.trim(),
        imageAlt: form.imageAlt.trim() || form.name.trim(),
        ...(form.kind === 'specialty'
          ? {
              filterTag: form.filterTag.trim() || form.name.trim(),
              filterTagBn: form.filterTagBn.trim(),
              highlights: points,
            }
          : {
              category: form.category.trim() || 'Hospital Care',
              categoryBn: form.categoryBn.trim(),
              details: points,
            }),
      };

      if (mode === 'create') {
        const created = await api.createAdminService(payload);
        setKindFilter(created.kind);
        setMode('edit');
        setSelectedSlug(created.item.slug);
        onNotify(`Added "${created.item.name}" to Care & Services.`);
      } else {
        await api.updateAdminService(form.kind, form.slug, payload);
        onNotify(`Updated "${form.name.trim()}" live on Care & Services.`);
      }
      await onRefresh();
    } catch (err) {
      onNotify(err.message || 'Failed to save service card.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (mode !== 'edit' || !form.slug) return;
    setSaving(true);
    try {
      await api.deleteAdminService(form.kind, form.slug);
      onNotify(`Removed "${form.name}" from Care & Services.`);
      setConfirmDelete(false);
      setSelectedSlug('');
      await onRefresh();
    } catch (err) {
      onNotify(err.message || 'Failed to delete item.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const canReorder = !search.trim() && !reordering;

  return (
    <div className="admin-split-grid">
      {/* Left List */}
      <div className="admin-panel-card">
        <div className="admin-panel-head">
          <div>
            <h3>Care &amp; Services Cards ({services.length + specialties.length})</h3>
            <p>Change any service or specialty card image, title, Bangla text, and display order</p>
          </div>
          <button type="button" className="btn btn-primary admin-btn-sm" onClick={startCreate}>
            + Add Card
          </button>
        </div>

        <div className="admin-subtab-row" role="tablist" aria-label="Service card groups">
          <button
            type="button"
            role="tab"
            aria-selected={kindFilter === 'service'}
            className={`admin-subtab-btn ${kindFilter === 'service' ? 'active' : ''}`}
            onClick={() => {
              setKindFilter('service');
              setMode('edit');
              setConfirmDelete(false);
              setSelectedSlug('');
            }}
          >
            Hospital Services ({services.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={kindFilter === 'specialty'}
            className={`admin-subtab-btn ${kindFilter === 'specialty' ? 'active' : ''}`}
            onClick={() => {
              setKindFilter('specialty');
              setMode('edit');
              setConfirmDelete(false);
              setSelectedSlug('');
            }}
          >
            Medical Specialties ({specialties.length})
          </button>
        </div>

        <input
          type="search"
          className="input"
          placeholder="Search service or specialty..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <div className="admin-list-scroll">
          {filteredList.map((item, idx) => {
            const active = mode === 'edit' && selectedSlug === item.slug;
            return (
              <div
                key={item.slug}
                className={`admin-media-row ${active ? 'active' : ''}`}
              >
                <button
                  type="button"
                  onClick={() => hydrateItem(item, kindFilter)}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    textAlign: 'left',
                    background: 'transparent',
                    border: 0,
                    padding: 0,
                    cursor: 'pointer',
                    color: 'inherit',
                    font: 'inherit',
                  }}
                >
                  <Img
                    sizes="160px"
                    src={item.image || '/assets/diagnostics-photo.png'}
                    alt={item.name}
                    className="admin-media-thumb"
                  />
                  <div className="admin-media-info">
                    <strong>{item.name}</strong>
                    <span>{item.category || item.filterTag}</span>
                  </div>
                </button>
                <div className="admin-row-actions">
                  {!search.trim() && (
                    <>
                      <button
                        type="button"
                        className="admin-icon-btn"
                        disabled={!canReorder || idx === 0}
                        onClick={() => moveItem(idx, -1)}
                        aria-label={`Move ${item.name} up`}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="admin-icon-btn"
                        disabled={!canReorder || idx === activeList.length - 1}
                        onClick={() => moveItem(idx, 1)}
                        aria-label={`Move ${item.name} down`}
                      >
                        ↓
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="admin-text-btn"
                    onClick={() => hydrateItem(item, kindFilter)}
                  >
                    Edit
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right Editor */}
      <form className="admin-panel-card" onSubmit={handleSave}>
        <div className="admin-panel-head">
          <div>
            <h3>
              {mode === 'create'
                ? `Add New ${form.kind === 'specialty' ? 'Medical Specialty' : 'Hospital Service'}`
                : form.name}
            </h3>
            <p>Updates go live immediately on Care &amp; Services and detail pages</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {mode === 'edit' && !confirmDelete && (
              <button
                type="button"
                className="btn btn-outline admin-btn-sm"
                style={{ color: '#dc2626', borderColor: 'rgba(220,38,38,0.28)' }}
                onClick={() => setConfirmDelete(true)}
                disabled={saving}
              >
                Delete
              </button>
            )}
            {mode === 'edit' && confirmDelete && (
              <>
                <button
                  type="button"
                  className="btn btn-outline admin-btn-sm"
                  onClick={() => setConfirmDelete(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-outline admin-btn-sm"
                  style={{ background: '#dc2626', color: '#fff', borderColor: '#dc2626' }}
                  onClick={handleDelete}
                  disabled={saving}
                >
                  Confirm Delete
                </button>
              </>
            )}
            <button type="submit" className="btn btn-primary admin-btn-sm" disabled={saving}>
              {saving ? 'Saving...' : mode === 'create' ? 'Create Card' : 'Save Changes'}
            </button>
          </div>
        </div>

        {mode === 'create' && (
          <label className="admin-field">
            <span>Card Section</span>
            <select
              className="select"
              value={form.kind}
              onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value }))}
            >
              <option value="service">Hospital &amp; Diagnostic Service</option>
              <option value="specialty">Medical Specialty</option>
            </select>
          </label>
        )}

        <div className="admin-form-grid-2">
          <label className="admin-field">
            <span>Card Title (EN) *</span>
            <input
              type="text"
              className="input"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Pathology or Orthopaedics"
            />
          </label>

          {form.kind === 'specialty' ? (
            <label className="admin-field">
              <span>Specialty Kicker / Filter Tag (EN)</span>
              <input
                type="text"
                className="input"
                value={form.filterTag}
                onChange={(e) => setForm((f) => ({ ...f, filterTag: e.target.value }))}
                placeholder="e.g. Heart care, Child health"
              />
            </label>
          ) : (
            <label className="admin-field">
              <span>Service Category Label (EN)</span>
              <input
                type="text"
                className="input"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                placeholder="e.g. Diagnostics, Hospital Support"
              />
            </label>
          )}
        </div>

        <label className="admin-field">
          <span>Card Description / Summary (EN)</span>
          <textarea
            className="textarea"
            rows={3}
            value={form.summary}
            onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
            placeholder="Concise description shown on the Care & Services card and detail header..."
          />
        </label>

        <AdminImageField
          label="Card Photograph"
          value={form.image}
          onChange={(url) => setForm((f) => ({ ...f, image: url }))}
          onNotify={onNotify}
        />

        <label className="admin-field">
          <span>Image Alt Text (Accessibility)</span>
          <input
            type="text"
            className="input"
            value={form.imageAlt}
            onChange={(e) => setForm((f) => ({ ...f, imageAlt: e.target.value }))}
            placeholder="Short description of the photograph"
          />
        </label>

        <label className="admin-field">
          <span>
            {form.kind === 'specialty'
              ? 'Specialty Highlights (one bullet per line)'
              : 'Service Details / Highlights (one bullet per line)'}
          </span>
          <textarea
            className="textarea"
            rows={4}
            value={form.pointsText}
            onChange={(e) => setForm((f) => ({ ...f, pointsText: e.target.value }))}
            placeholder="One key offering per line..."
          />
        </label>

        <div className="admin-section-block" style={{ marginTop: 4 }}>
          <h4>Optional Bangla Overrides (বাংলা — ঐচ্ছিক)</h4>
          <div className="admin-form-grid-2">
            <label className="admin-field">
              <span>Card Title (বাংলা)</span>
              <input
                type="text"
                className="input"
                value={form.nameBn}
                onChange={(e) => setForm((f) => ({ ...f, nameBn: e.target.value }))}
                placeholder="যেমন: প্যাথলজি ও Laboratory"
              />
            </label>
            {form.kind === 'specialty' ? (
              <label className="admin-field">
                <span>Specialty Kicker (বাংলা)</span>
                <input
                  type="text"
                  className="input"
                  value={form.filterTagBn}
                  onChange={(e) => setForm((f) => ({ ...f, filterTagBn: e.target.value }))}
                  placeholder="যেমন: হৃদরোগ ডিপার্টমেন্ট"
                />
              </label>
            ) : (
              <label className="admin-field">
                <span>Service Category (বাংলা)</span>
                <input
                  type="text"
                  className="input"
                  value={form.categoryBn}
                  onChange={(e) => setForm((f) => ({ ...f, categoryBn: e.target.value }))}
                  placeholder="যেমন: রোগ নির্ণয় সেবা"
                />
              </label>
            )}
          </div>
          <label className="admin-field">
            <span>Card Description / Summary (বাংলা)</span>
            <textarea
              className="textarea"
              rows={2}
              value={form.summaryBn}
              onChange={(e) => setForm((f) => ({ ...f, summaryBn: e.target.value }))}
              placeholder="ঐচ্ছিক বাংলা বিবরণ..."
            />
          </label>
        </div>
      </form>
    </div>
  );
}
