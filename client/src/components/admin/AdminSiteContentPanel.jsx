import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { FALLBACK_SITE_CONTENT, useSiteContent } from '../../context/SiteContentContext.jsx';
import AdminImageField from './AdminImageField.jsx';

const PAGE_TABS = [
  { id: 'home', label: 'Home Page', resetKey: 'home' },
  { id: 'servicesPage', label: 'Care & Services', resetKey: 'servicesPage' },
  { id: 'doctorsPage', label: 'Find a Doctor', resetKey: 'doctorsPage' },
  { id: 'aboutAndGuide', label: 'About & Guide', resetKey: '' },
  { id: 'galleryAndBlog', label: 'Gallery & Blog', resetKey: '' },
  { id: 'contactAndFooter', label: 'Contact & Footer', resetKey: '' },
];

function hydrateDraft(siteContent) {
  const base = structuredClone(FALLBACK_SITE_CONTENT);
  if (!siteContent || typeof siteContent !== 'object') return base;
  const mergeObj = (target, patch) => {
    if (!patch || typeof patch !== 'object') return target;
    const out = Array.isArray(target) ? [...target] : { ...target };
    for (const key of Object.keys(target)) {
      if (!(key in patch)) continue;
      if (Array.isArray(target[key])) {
        if (Array.isArray(patch[key]) && patch[key].length > 0) {
          out[key] = patch[key].map((item, idx) => {
            const template = target[key][idx] || target[key][0] || {};
            return typeof template === 'object' && template !== null && typeof item === 'object' && item !== null
              ? { ...template, ...item }
              : item;
          });
        }
      } else if (target[key] && typeof target[key] === 'object') {
        out[key] = mergeObj(target[key], patch[key]);
      } else if (patch[key] !== undefined && patch[key] !== null) {
        out[key] = patch[key];
      }
    }
    return out;
  };
  return mergeObj(base, siteContent);
}

export default function AdminSiteContentPanel({ siteContent, onRefresh, onNotify }) {
  const { refreshSiteContent } = useSiteContent();
  const [pageTab, setPageTab] = useState('home');
  const [editLang, setEditLang] = useState('en');
  const [draft, setDraft] = useState(() => hydrateDraft(siteContent));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (siteContent) {
      setDraft(hydrateDraft(siteContent));
    }
  }, [siteContent]);

  const lKey = (baseKey) => (editLang === 'bn' ? `${baseKey}Bn` : baseKey);
  const langTag = editLang === 'bn' ? ' (বাংলা)' : ' (EN)';

  const setField = (path, value) => {
    setDraft((prev) => {
      const next = structuredClone(prev);
      let cursor = next;
      for (let i = 0; i < path.length - 1; i += 1) {
        if (cursor[path[i]] === undefined || cursor[path[i]] === null) {
          cursor[path[i]] = {};
        }
        cursor = cursor[path[i]];
      }
      cursor[path[path.length - 1]] = value;
      return next;
    });
  };

  const setLangField = (parentPath, baseKey, value) => {
    setField([...parentPath, lKey(baseKey)], value);
  };

  const getLangVal = (obj, baseKey) => {
    if (!obj) return '';
    return obj[lKey(baseKey)] ?? '';
  };

  const moveArrayItem = (arrayPath, index, direction) => {
    setDraft((prev) => {
      const next = structuredClone(prev);
      let cursor = next;
      for (let i = 0; i < arrayPath.length - 1; i += 1) {
        cursor = cursor[arrayPath[i]];
      }
      const key = arrayPath[arrayPath.length - 1];
      const list = cursor[key];
      if (!Array.isArray(list)) return prev;
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= list.length) return prev;
      const [moved] = list.splice(index, 1);
      list.splice(targetIndex, 0, moved);
      return next;
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateAdminSiteContent(draft);
      await Promise.all([onRefresh(), refreshSiteContent()]);
      onNotify('Website section images, titles, and descriptions updated live.');
    } catch (err) {
      onNotify(err.message || 'Failed to save website content.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async (pageKey) => {
    const scope = pageKey ? 'this page' : 'EVERY page of the website';
    if (!window.confirm(`Replace the texts and images of ${scope} with the original ones? Your changes will be lost.`)) {
      return;
    }
    setSaving(true);
    try {
      const res = await api.resetAdminSiteContent(pageKey);
      if (res.content) setDraft(hydrateDraft(res.content));
      await Promise.all([onRefresh(), refreshSiteContent()]);
      onNotify(pageKey ? 'Section restored to default copy and images.' : 'All website sections restored to defaults.');
    } catch (err) {
      onNotify(err.message || 'Failed to reset section defaults.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const currentTabMeta = PAGE_TABS.find((t) => t.id === pageTab);
  const md = draft.aboutPage.managingDirector;

  return (
    <form className="admin-site-editor" onSubmit={handleSave}>
      <div className="admin-panel-card">
        <div className="admin-panel-head">
          <div>
            <h3>Website Sections, Images &amp; Card Copy</h3>
            <p>
              Edit every page banner, section photo, card title, description, Managing Director message, and display order in both English &amp; Bangla
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div className="admin-subtab-row" role="group" aria-label="Editing language" style={{ margin: 0 }}>
              <button
                type="button"
                className={`admin-subtab-btn ${editLang === 'en' ? 'active' : ''}`}
                aria-pressed={editLang === 'en'}
                onClick={() => setEditLang('en')}
              >
                English
              </button>
              <button
                type="button"
                className={`admin-subtab-btn ${editLang === 'bn' ? 'active' : ''}`}
                aria-pressed={editLang === 'bn'}
                onClick={() => setEditLang('bn')}
              >
                বাংলা
              </button>
            </div>
            <button
              type="button"
              className="btn btn-outline admin-btn-sm"
              onClick={() => handleReset(currentTabMeta?.resetKey || '')}
              disabled={saving}
            >
              {currentTabMeta?.resetKey ? 'Reset Page Defaults' : 'Reset All Defaults'}
            </button>
            <button type="submit" className="btn btn-primary admin-btn-sm" disabled={saving}>
              {saving ? 'Saving...' : 'Save Website Changes'}
            </button>
          </div>
        </div>

        <div className="admin-subtab-row" role="tablist" aria-label="Website page editors">
          {PAGE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={pageTab === tab.id}
              className={`admin-subtab-btn ${pageTab === tab.id ? 'active' : ''}`}
              onClick={() => setPageTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* HOME PAGE */}
        {pageTab === 'home' && (
          <div className="admin-sections-stack">
            <div className="admin-section-block">
              <h4>1. Hero Section &amp; Key Metrics{langTag}</h4>
              <div className="admin-form-grid-3">
                <label className="admin-field">
                  <span>Eyebrow Label{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.hero, 'eyebrow')}
                    onChange={(e) => setLangField(['home', 'hero'], 'eyebrow', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Main Heading (Part 1){langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.hero, 'title')}
                    onChange={(e) => setLangField(['home', 'hero'], 'title', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Highlighted Heading (Part 2){langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.hero, 'titleAccent')}
                    onChange={(e) => setLangField(['home', 'hero'], 'titleAccent', e.target.value)}
                  />
                </label>
              </div>
              <label className="admin-field">
                <span>Hero Description{langTag}</span>
                <textarea
                  className="textarea"
                  rows={2}
                  value={getLangVal(draft.home.hero, 'subtitle')}
                  onChange={(e) => setLangField(['home', 'hero'], 'subtitle', e.target.value)}
                />
              </label>
              <AdminImageField
                label="Hero Photograph"
                value={draft.home.hero.image}
                onChange={(url) => setField(['home', 'hero', 'image'], url)}
                onNotify={onNotify}
              />
              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Hero Photo Overlay Title{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.hero, 'visualTitle')}
                    onChange={(e) => setLangField(['home', 'hero'], 'visualTitle', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Hero Photo Overlay Subtitle{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.hero, 'visualSubtitle')}
                    onChange={(e) => setLangField(['home', 'hero'], 'visualSubtitle', e.target.value)}
                  />
                </label>
              </div>
              <div className="admin-form-grid-3">
                {draft.home.hero.metrics.map((metric, idx) => (
                  <div key={idx} className="admin-mini-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <strong style={{ fontSize: 13 }}>Metric #{idx + 1}</strong>
                      <div className="admin-row-actions">
                        <button
                          type="button"
                          className="admin-icon-btn"
                          disabled={idx === 0}
                          onClick={() => moveArrayItem(['home', 'hero', 'metrics'], idx, -1)}
                          aria-label={`Move Hero Metric ${idx + 1} left`}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="admin-icon-btn"
                          disabled={idx === draft.home.hero.metrics.length - 1}
                          onClick={() => moveArrayItem(['home', 'hero', 'metrics'], idx, 1)}
                          aria-label={`Move Hero Metric ${idx + 1} right`}
                        >
                          ↓
                        </button>
                      </div>
                    </div>
                    <label className="admin-field">
                      <span>Value{langTag}</span>
                      <input
                        className="input"
                        value={getLangVal(metric, 'value')}
                        onChange={(e) => setLangField(['home', 'hero', 'metrics', idx], 'value', e.target.value)}
                      />
                    </label>
                    <label className="admin-field">
                      <span>Label{langTag}</span>
                      <input
                        className="input"
                        value={getLangVal(metric, 'label')}
                        onChange={(e) => setLangField(['home', 'hero', 'metrics', idx], 'label', e.target.value)}
                      />
                    </label>
                  </div>
                ))}
              </div>
            </div>

            <div className="admin-section-block">
              <h4>2. Clinical Specialties Directory Header{langTag}</h4>
              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Eyebrow{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.specialtiesHeader, 'eyebrow')}
                    onChange={(e) => setLangField(['home', 'specialtiesHeader'], 'eyebrow', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Section Title{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.specialtiesHeader, 'title')}
                    onChange={(e) => setLangField(['home', 'specialtiesHeader'], 'title', e.target.value)}
                  />
                </label>
              </div>
              <label className="admin-field">
                <span>Section Description{langTag}</span>
                <input
                  className="input"
                  value={getLangVal(draft.home.specialtiesHeader, 'description')}
                  onChange={(e) => setLangField(['home', 'specialtiesHeader'], 'description', e.target.value)}
                />
              </label>
            </div>

            <div className="admin-section-block">
              <h4>3. Modern Diagnostics Showcase &amp; 4 Capability Cards{langTag}</h4>
              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Eyebrow{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.diagnosticsBand, 'eyebrow')}
                    onChange={(e) => setLangField(['home', 'diagnosticsBand'], 'eyebrow', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Section Title{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.diagnosticsBand, 'title')}
                    onChange={(e) => setLangField(['home', 'diagnosticsBand'], 'title', e.target.value)}
                  />
                </label>
              </div>
              <label className="admin-field">
                <span>Section Description{langTag}</span>
                <textarea
                  className="textarea"
                  rows={2}
                  value={getLangVal(draft.home.diagnosticsBand, 'description')}
                  onChange={(e) => setLangField(['home', 'diagnosticsBand'], 'description', e.target.value)}
                />
              </label>
              <AdminImageField
                label="Diagnostics Showcase Photograph"
                value={draft.home.diagnosticsBand.image}
                onChange={(url) => setField(['home', 'diagnosticsBand', 'image'], url)}
                onNotify={onNotify}
              />
              <div className="admin-form-grid-2">
                {draft.home.diagnosticsBand.cards.map((card, idx) => (
                  <div key={idx} className="admin-mini-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <strong style={{ fontSize: 13 }}>Diagnostic Card #{idx + 1}</strong>
                      <div className="admin-row-actions">
                        <button
                          type="button"
                          className="admin-icon-btn"
                          disabled={idx === 0}
                          onClick={() => moveArrayItem(['home', 'diagnosticsBand', 'cards'], idx, -1)}
                          aria-label={`Move Diagnostic Card ${idx + 1} up`}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="admin-icon-btn"
                          disabled={idx === draft.home.diagnosticsBand.cards.length - 1}
                          onClick={() => moveArrayItem(['home', 'diagnosticsBand', 'cards'], idx, 1)}
                          aria-label={`Move Diagnostic Card ${idx + 1} down`}
                        >
                          ↓
                        </button>
                      </div>
                    </div>
                    <label className="admin-field">
                      <span>Title{langTag}</span>
                      <input
                        className="input"
                        value={getLangVal(card, 'title')}
                        onChange={(e) => setLangField(['home', 'diagnosticsBand', 'cards', idx], 'title', e.target.value)}
                      />
                    </label>
                    <label className="admin-field">
                      <span>Description{langTag}</span>
                      <textarea
                        className="textarea"
                        rows={2}
                        value={getLangVal(card, 'detail')}
                        onChange={(e) => setLangField(['home', 'diagnosticsBand', 'cards', idx], 'detail', e.target.value)}
                      />
                    </label>
                  </div>
                ))}
              </div>
            </div>

            <div className="admin-section-block">
              <h4>4. Featured Specialists &amp; 3 Visit Step Cards{langTag}</h4>
              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Doctors Section Eyebrow{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.doctorsHeader, 'eyebrow')}
                    onChange={(e) => setLangField(['home', 'doctorsHeader'], 'eyebrow', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Doctors Section Title{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.doctorsHeader, 'title')}
                    onChange={(e) => setLangField(['home', 'doctorsHeader'], 'title', e.target.value)}
                  />
                </label>
              </div>
              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Visit Steps Eyebrow{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.visitSteps, 'eyebrow')}
                    onChange={(e) => setLangField(['home', 'visitSteps'], 'eyebrow', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Visit Steps Title{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.visitSteps, 'title')}
                    onChange={(e) => setLangField(['home', 'visitSteps'], 'title', e.target.value)}
                  />
                </label>
              </div>
              <div className="admin-form-grid-3">
                {draft.home.visitSteps.cards.map((card, idx) => (
                  <div key={idx} className="admin-mini-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <strong style={{ fontSize: 13 }}>Visit Step #{idx + 1}</strong>
                      <div className="admin-row-actions">
                        <button
                          type="button"
                          className="admin-icon-btn"
                          disabled={idx === 0}
                          onClick={() => moveArrayItem(['home', 'visitSteps', 'cards'], idx, -1)}
                          aria-label={`Move Visit Step ${idx + 1} left`}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="admin-icon-btn"
                          disabled={idx === draft.home.visitSteps.cards.length - 1}
                          onClick={() => moveArrayItem(['home', 'visitSteps', 'cards'], idx, 1)}
                          aria-label={`Move Visit Step ${idx + 1} right`}
                        >
                          ↓
                        </button>
                      </div>
                    </div>
                    <label className="admin-field">
                      <span>Step Label{langTag}</span>
                      <input
                        className="input"
                        value={getLangVal(card, 'stepLabel')}
                        onChange={(e) => setLangField(['home', 'visitSteps', 'cards', idx], 'stepLabel', e.target.value)}
                      />
                    </label>
                    <label className="admin-field">
                      <span>Card Title{langTag}</span>
                      <input
                        className="input"
                        value={getLangVal(card, 'title')}
                        onChange={(e) => setLangField(['home', 'visitSteps', 'cards', idx], 'title', e.target.value)}
                      />
                    </label>
                    <label className="admin-field">
                      <span>Card Description{langTag}</span>
                      <textarea
                        className="textarea"
                        rows={2}
                        value={getLangVal(card, 'description')}
                        onChange={(e) => setLangField(['home', 'visitSteps', 'cards', idx], 'description', e.target.value)}
                      />
                    </label>
                  </div>
                ))}
              </div>
            </div>

            <div className="admin-section-block">
              <h4>5. Hospital Story, Urgent 24/7 Banner &amp; Hospital Location Card{langTag}</h4>
              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Story Eyebrow{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.storyBand, 'eyebrow')}
                    onChange={(e) => setLangField(['home', 'storyBand'], 'eyebrow', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Story Title{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.storyBand, 'title')}
                    onChange={(e) => setLangField(['home', 'storyBand'], 'title', e.target.value)}
                  />
                </label>
              </div>
              <label className="admin-field">
                <span>Story Description{langTag}</span>
                <textarea
                  className="textarea"
                  rows={2}
                  value={getLangVal(draft.home.storyBand, 'description')}
                  onChange={(e) => setLangField(['home', 'storyBand'], 'description', e.target.value)}
                />
              </label>
              <AdminImageField
                label="Hospital Story Photograph"
                value={draft.home.storyBand.image}
                onChange={(url) => setField(['home', 'storyBand', 'image'], url)}
                onNotify={onNotify}
              />

              <div className="admin-form-grid-3">
                <label className="admin-field">
                  <span>Urgent Banner Highlight{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.urgentBanner, 'badge')}
                    onChange={(e) => setLangField(['home', 'urgentBanner'], 'badge', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Urgent Banner Title{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.urgentBanner, 'title')}
                    onChange={(e) => setLangField(['home', 'urgentBanner'], 'title', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Urgent Phone Number</span>
                  <input
                    className="input"
                    value={draft.home.urgentBanner.phone}
                    onChange={(e) => setField(['home', 'urgentBanner', 'phone'], e.target.value)}
                  />
                </label>
              </div>
              <label className="admin-field">
                <span>Urgent Banner Description{langTag}</span>
                <textarea
                  className="textarea"
                  rows={2}
                  value={getLangVal(draft.home.urgentBanner, 'description')}
                  onChange={(e) => setLangField(['home', 'urgentBanner'], 'description', e.target.value)}
                />
              </label>

              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Blog Section Eyebrow{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.journalHeader, 'eyebrow')}
                    onChange={(e) => setLangField(['home', 'journalHeader'], 'eyebrow', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Blog Section Title{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.journalHeader, 'title')}
                    onChange={(e) => setLangField(['home', 'journalHeader'], 'title', e.target.value)}
                  />
                </label>
              </div>

              <div className="admin-form-grid-3">
                <label className="admin-field">
                  <span>Location Card Eyebrow{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.locationBand, 'eyebrow')}
                    onChange={(e) => setLangField(['home', 'locationBand'], 'eyebrow', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Location Card Hospital Name{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.locationBand, 'hospitalName')}
                    onChange={(e) => setLangField(['home', 'locationBand'], 'hospitalName', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>24-Hour Status Label{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.locationBand, 'hoursStatus')}
                    onChange={(e) => setLangField(['home', 'locationBand'], 'hoursStatus', e.target.value)}
                  />
                </label>
              </div>
              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Map Card Address{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.locationBand, 'mapCardAddress')}
                    onChange={(e) => setLangField(['home', 'locationBand'], 'mapCardAddress', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Google Maps Direction Link (HTTPS)</span>
                  <input
                    type="url"
                    className="input"
                    value={draft.home.locationBand.googleMapsUrl || ''}
                    onChange={(e) => setField(['home', 'locationBand', 'googleMapsUrl'], e.target.value)}
                    placeholder="https://www.google.com/maps/..."
                  />
                </label>
              </div>
              <div className="admin-form-grid-3">
                <label className="admin-field">
                  <span>Map Pin Latitude</span>
                  <input
                    type="number"
                    step="any"
                    className="input tabular-nums"
                    value={draft.home.locationBand.latitude ?? 24.5156353}
                    onChange={(e) => setField(['home', 'locationBand', 'latitude'], Number(e.target.value))}
                  />
                </label>
                <label className="admin-field">
                  <span>Map Pin Longitude</span>
                  <input
                    type="number"
                    step="any"
                    className="input tabular-nums"
                    value={draft.home.locationBand.longitude ?? 88.8475639}
                    onChange={(e) => setField(['home', 'locationBand', 'longitude'], Number(e.target.value))}
                  />
                </label>
                <label className="admin-field">
                  <span>Hours &amp; Desk Line{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.home.locationBand, 'hoursLine')}
                    onChange={(e) => setLangField(['home', 'locationBand'], 'hoursLine', e.target.value)}
                  />
                </label>
              </div>
              <AdminImageField
                label="Location Map Fallback Image"
                value={draft.home.locationBand.image}
                onChange={(url) => setField(['home', 'locationBand', 'image'], url)}
                onNotify={onNotify}
              />
            </div>
          </div>
        )}

        {/* CARE & SERVICES PAGE */}
        {pageTab === 'servicesPage' && (
          <div className="admin-sections-stack">
            <div className="admin-section-block">
              <h4>Care &amp; Services Page Banner{langTag}</h4>
              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Hero Eyebrow{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.servicesPage, 'heroEyebrow')}
                    onChange={(e) => setLangField(['servicesPage'], 'heroEyebrow', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Hero Title{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.servicesPage, 'heroTitle')}
                    onChange={(e) => setLangField(['servicesPage'], 'heroTitle', e.target.value)}
                  />
                </label>
              </div>
              <label className="admin-field">
                <span>Hero Description{langTag}</span>
                <textarea
                  className="textarea"
                  rows={2}
                  value={getLangVal(draft.servicesPage, 'heroDescription')}
                  onChange={(e) => setLangField(['servicesPage'], 'heroDescription', e.target.value)}
                />
              </label>
            </div>

            <div className="admin-section-block">
              <h4>Section Headings (Individual Cards are edited in Services &amp; Specialties Tab){langTag}</h4>
              <div className="admin-form-grid-3">
                <label className="admin-field">
                  <span>Diagnostics Eyebrow{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.servicesPage, 'diagnosticSectionEyebrow')}
                    onChange={(e) => setLangField(['servicesPage'], 'diagnosticSectionEyebrow', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Diagnostics Section Title{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.servicesPage, 'diagnosticSectionTitle')}
                    onChange={(e) => setLangField(['servicesPage'], 'diagnosticSectionTitle', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Right-side Note{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.servicesPage, 'diagnosticSectionNote')}
                    onChange={(e) => setLangField(['servicesPage'], 'diagnosticSectionNote', e.target.value)}
                  />
                </label>
              </div>
              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Specialties Eyebrow{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.servicesPage, 'specialtySectionEyebrow')}
                    onChange={(e) => setLangField(['servicesPage'], 'specialtySectionEyebrow', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Specialties Section Title{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.servicesPage, 'specialtySectionTitle')}
                    onChange={(e) => setLangField(['servicesPage'], 'specialtySectionTitle', e.target.value)}
                  />
                </label>
              </div>
            </div>
          </div>
        )}

        {/* FIND A DOCTOR PAGE */}
        {pageTab === 'doctorsPage' && (
          <div className="admin-sections-stack">
            <div className="admin-section-block">
              <h4>Find a Doctor Page Header &amp; Notices{langTag}</h4>
              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Hero Eyebrow{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.doctorsPage, 'heroEyebrow')}
                    onChange={(e) => setLangField(['doctorsPage'], 'heroEyebrow', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Hero Title{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.doctorsPage, 'heroTitle')}
                    onChange={(e) => setLangField(['doctorsPage'], 'heroTitle', e.target.value)}
                  />
                </label>
              </div>
              <label className="admin-field">
                <span>Hero Description{langTag}</span>
                <textarea
                  className="textarea"
                  rows={2}
                  value={getLangVal(draft.doctorsPage, 'heroDescription')}
                  onChange={(e) => setLangField(['doctorsPage'], 'heroDescription', e.target.value)}
                />
              </label>
              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Travel Notice Title{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.doctorsPage, 'travelNoticeTitle')}
                    onChange={(e) => setLangField(['doctorsPage'], 'travelNoticeTitle', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Bottom CTA Title{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.doctorsPage, 'ctaTitle')}
                    onChange={(e) => setLangField(['doctorsPage'], 'ctaTitle', e.target.value)}
                  />
                </label>
              </div>
              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Travel Notice Description{langTag}</span>
                  <textarea
                    className="textarea"
                    rows={2}
                    value={getLangVal(draft.doctorsPage, 'travelNoticeDescription')}
                    onChange={(e) => setLangField(['doctorsPage'], 'travelNoticeDescription', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Bottom CTA Description{langTag}</span>
                  <textarea
                    className="textarea"
                    rows={2}
                    value={getLangVal(draft.doctorsPage, 'ctaDescription')}
                    onChange={(e) => setLangField(['doctorsPage'], 'ctaDescription', e.target.value)}
                  />
                </label>
              </div>
            </div>
          </div>
        )}

        {/* ABOUT & PATIENT GUIDE */}
        {pageTab === 'aboutAndGuide' && (
          <div className="admin-sections-stack">
            <div className="admin-section-block">
              <h4>About Royal Page{langTag}</h4>
              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Hero Eyebrow{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.aboutPage, 'heroEyebrow')}
                    onChange={(e) => setLangField(['aboutPage'], 'heroEyebrow', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Hero Title{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.aboutPage, 'heroTitle')}
                    onChange={(e) => setLangField(['aboutPage'], 'heroTitle', e.target.value)}
                  />
                </label>
              </div>
              <label className="admin-field">
                <span>Hero Description{langTag}</span>
                <textarea
                  className="textarea"
                  rows={2}
                  value={getLangVal(draft.aboutPage, 'heroDescription')}
                  onChange={(e) => setLangField(['aboutPage'], 'heroDescription', e.target.value)}
                />
              </label>
              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Mission Eyebrow{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.aboutPage, 'missionEyebrow')}
                    onChange={(e) => setLangField(['aboutPage'], 'missionEyebrow', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Mission Title{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.aboutPage, 'missionTitle')}
                    onChange={(e) => setLangField(['aboutPage'], 'missionTitle', e.target.value)}
                  />
                </label>
              </div>
              <label className="admin-field">
                <span>Mission Description{langTag}</span>
                <textarea
                  className="textarea"
                  rows={2}
                  value={getLangVal(draft.aboutPage, 'missionDescription')}
                  onChange={(e) => setLangField(['aboutPage'], 'missionDescription', e.target.value)}
                />
              </label>
              <AdminImageField
                label="About Mission Photograph"
                value={draft.aboutPage.missionImage}
                onChange={(url) => setField(['aboutPage', 'missionImage'], url)}
                onNotify={onNotify}
              />
            </div>

            <div className="admin-section-block">
              <h4>Managing Director Message &amp; Regulatory Licenses{langTag}</h4>
              <AdminImageField
                label="Managing Director Portrait Photograph"
                value={md.portraitImage}
                onChange={(url) => setField(['aboutPage', 'managingDirector', 'portraitImage'], url)}
                onNotify={onNotify}
              />
              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Section Eyebrow{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(md, 'eyebrow')}
                    onChange={(e) => setLangField(['aboutPage', 'managingDirector'], 'eyebrow', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Message Headline{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(md, 'headline')}
                    onChange={(e) => setLangField(['aboutPage', 'managingDirector'], 'headline', e.target.value)}
                  />
                </label>
              </div>
              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Managing Director Name{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(md, 'name')}
                    onChange={(e) => setLangField(['aboutPage', 'managingDirector'], 'name', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Title / Designation{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(md, 'role')}
                    onChange={(e) => setLangField(['aboutPage', 'managingDirector'], 'role', e.target.value)}
                  />
                </label>
              </div>
              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Hospital / Organization Line{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(md, 'organization')}
                    onChange={(e) => setLangField(['aboutPage', 'managingDirector'], 'organization', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Signature Location Line{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(md, 'locationLine')}
                    onChange={(e) => setLangField(['aboutPage', 'managingDirector'], 'locationLine', e.target.value)}
                  />
                </label>
              </div>
              <label className="admin-field">
                <span>Message Paragraph 1{langTag}</span>
                <textarea
                  className="textarea"
                  rows={2}
                  value={getLangVal(md, 'paragraph1')}
                  onChange={(e) => setLangField(['aboutPage', 'managingDirector'], 'paragraph1', e.target.value)}
                />
              </label>
              <label className="admin-field">
                <span>Message Paragraph 2{langTag}</span>
                <textarea
                  className="textarea"
                  rows={2}
                  value={getLangVal(md, 'paragraph2')}
                  onChange={(e) => setLangField(['aboutPage', 'managingDirector'], 'paragraph2', e.target.value)}
                />
              </label>
              <label className="admin-field">
                <span>Message Paragraph 3{langTag}</span>
                <textarea
                  className="textarea"
                  rows={2}
                  value={getLangVal(md, 'paragraph3')}
                  onChange={(e) => setLangField(['aboutPage', 'managingDirector'], 'paragraph3', e.target.value)}
                />
              </label>
              <label className="admin-field">
                <span>Official Licenses Heading{langTag}</span>
                <input
                  className="input"
                  value={getLangVal(md, 'licensesHeading')}
                  onChange={(e) => setLangField(['aboutPage', 'managingDirector'], 'licensesHeading', e.target.value)}
                />
              </label>
              <div className="admin-form-grid-3">
                {(md.licenses || []).map((lic, idx) => (
                  <div key={lic.id || idx} className="admin-mini-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <strong style={{ fontSize: 13 }}>License #{idx + 1}</strong>
                      <div className="admin-row-actions">
                        <button
                          type="button"
                          className="admin-icon-btn"
                          disabled={idx === 0}
                          onClick={() => moveArrayItem(['aboutPage', 'managingDirector', 'licenses'], idx, -1)}
                          aria-label={`Move License ${idx + 1} left`}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="admin-icon-btn"
                          disabled={idx === md.licenses.length - 1}
                          onClick={() => moveArrayItem(['aboutPage', 'managingDirector', 'licenses'], idx, 1)}
                          aria-label={`Move License ${idx + 1} right`}
                        >
                          ↓
                        </button>
                      </div>
                    </div>
                    <label className="admin-field">
                      <span>License Label{langTag}</span>
                      <input
                        className="input"
                        value={getLangVal(lic, 'label')}
                        onChange={(e) =>
                          setLangField(['aboutPage', 'managingDirector', 'licenses', idx], 'label', e.target.value)
                        }
                      />
                    </label>
                    <label className="admin-field">
                      <span>Registration Number</span>
                      <input
                        className="input tabular-nums"
                        value={lic.number || ''}
                        onChange={(e) =>
                          setField(['aboutPage', 'managingDirector', 'licenses', idx, 'number'], e.target.value)
                        }
                      />
                    </label>
                    <label className="admin-field">
                      <span>Approval Badge{langTag}</span>
                      <input
                        className="input"
                        value={getLangVal(lic, 'badge')}
                        onChange={(e) =>
                          setLangField(['aboutPage', 'managingDirector', 'licenses', idx], 'badge', e.target.value)
                        }
                      />
                    </label>
                    <label className="admin-field">
                      <span>Card Accent Style</span>
                      <select
                        className="select"
                        value={lic.variant || 'cerulean'}
                        onChange={(e) =>
                          setField(['aboutPage', 'managingDirector', 'licenses', idx, 'variant'], e.target.value)
                        }
                      >
                        <option value="cerulean">Royal Blue (DGHS)</option>
                        <option value="berry">Royal Berry (BAERA)</option>
                      </select>
                    </label>
                  </div>
                ))}
              </div>
            </div>

            <div className="admin-section-block">
              <h4>Patient Guide Page &amp; 3 Preparation Cards{langTag}</h4>
              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Hero Eyebrow{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.patientGuidePage, 'heroEyebrow')}
                    onChange={(e) => setLangField(['patientGuidePage'], 'heroEyebrow', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Hero Title{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.patientGuidePage, 'heroTitle')}
                    onChange={(e) => setLangField(['patientGuidePage'], 'heroTitle', e.target.value)}
                  />
                </label>
              </div>
              <label className="admin-field">
                <span>Hero Description{langTag}</span>
                <input
                  className="input"
                  value={getLangVal(draft.patientGuidePage, 'heroDescription')}
                  onChange={(e) => setLangField(['patientGuidePage'], 'heroDescription', e.target.value)}
                />
              </label>

              <div className="admin-form-grid-3">
                {draft.patientGuidePage.cards.map((card, idx) => (
                  <div key={idx} className="admin-mini-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <strong style={{ fontSize: 13 }}>Guide Card #{idx + 1}</strong>
                      <div className="admin-row-actions">
                        <button
                          type="button"
                          className="admin-icon-btn"
                          disabled={idx === 0}
                          onClick={() => moveArrayItem(['patientGuidePage', 'cards'], idx, -1)}
                          aria-label={`Move Guide Card ${idx + 1} left`}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="admin-icon-btn"
                          disabled={idx === draft.patientGuidePage.cards.length - 1}
                          onClick={() => moveArrayItem(['patientGuidePage', 'cards'], idx, 1)}
                          aria-label={`Move Guide Card ${idx + 1} right`}
                        >
                          ↓
                        </button>
                      </div>
                    </div>
                    <label className="admin-field">
                      <span>Step Label{langTag}</span>
                      <input
                        className="input"
                        value={getLangVal(card, 'stepLabel')}
                        onChange={(e) => setLangField(['patientGuidePage', 'cards', idx], 'stepLabel', e.target.value)}
                      />
                    </label>
                    <label className="admin-field">
                      <span>Card Title{langTag}</span>
                      <input
                        className="input"
                        value={getLangVal(card, 'title')}
                        onChange={(e) => setLangField(['patientGuidePage', 'cards', idx], 'title', e.target.value)}
                      />
                    </label>
                    <label className="admin-field">
                      <span>Card Description{langTag}</span>
                      <textarea
                        className="textarea"
                        rows={2}
                        value={getLangVal(card, 'description')}
                        onChange={(e) => setLangField(['patientGuidePage', 'cards', idx], 'description', e.target.value)}
                      />
                    </label>
                  </div>
                ))}
              </div>

              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Privacy Section Title{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.patientGuidePage, 'privacyTitle')}
                    onChange={(e) => setLangField(['patientGuidePage'], 'privacyTitle', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Privacy Section Eyebrow{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.patientGuidePage, 'privacyEyebrow')}
                    onChange={(e) => setLangField(['patientGuidePage'], 'privacyEyebrow', e.target.value)}
                  />
                </label>
              </div>
              <label className="admin-field">
                <span>Privacy Description{langTag}</span>
                <textarea
                  className="textarea"
                  rows={2}
                  value={getLangVal(draft.patientGuidePage, 'privacyDescription')}
                  onChange={(e) => setLangField(['patientGuidePage'], 'privacyDescription', e.target.value)}
                />
              </label>
            </div>
          </div>
        )}

        {/* GALLERY & BLOG HEADERS */}
        {pageTab === 'galleryAndBlog' && (
          <div className="admin-sections-stack">
            <div className="admin-section-block">
              <h4>Gallery Page Banner{langTag}</h4>
              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Hero Eyebrow{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.galleryPage, 'heroEyebrow')}
                    onChange={(e) => setLangField(['galleryPage'], 'heroEyebrow', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Hero Title{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.galleryPage, 'heroTitle')}
                    onChange={(e) => setLangField(['galleryPage'], 'heroTitle', e.target.value)}
                  />
                </label>
              </div>
              <label className="admin-field">
                <span>Hero Description{langTag}</span>
                <textarea
                  className="textarea"
                  rows={2}
                  value={getLangVal(draft.galleryPage, 'heroDescription')}
                  onChange={(e) => setLangField(['galleryPage'], 'heroDescription', e.target.value)}
                />
              </label>
            </div>

            <div className="admin-section-block">
              <h4>Blog &amp; News Page Banner{langTag}</h4>
              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Hero Eyebrow{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.blogPage, 'heroEyebrow')}
                    onChange={(e) => setLangField(['blogPage'], 'heroEyebrow', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Hero Title{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.blogPage, 'heroTitle')}
                    onChange={(e) => setLangField(['blogPage'], 'heroTitle', e.target.value)}
                  />
                </label>
              </div>
              <label className="admin-field">
                <span>Hero Description{langTag}</span>
                <textarea
                  className="textarea"
                  rows={2}
                  value={getLangVal(draft.blogPage, 'heroDescription')}
                  onChange={(e) => setLangField(['blogPage'], 'heroDescription', e.target.value)}
                />
              </label>
            </div>
          </div>
        )}

        {/* CONTACT & FOOTER */}
        {pageTab === 'contactAndFooter' && (
          <div className="admin-sections-stack">
            <div className="admin-section-block">
              <h4>Top Navigation Utility Bar{langTag}</h4>
              <label className="admin-field">
                <span>Top Bar Status / Emergency Notice{langTag}</span>
                <input
                  className="input"
                  value={getLangVal(draft.header, 'utilityNotice')}
                  onChange={(e) => setLangField(['header'], 'utilityNotice', e.target.value)}
                />
              </label>
            </div>

            <div className="admin-section-block">
              <h4>Contact &amp; Visit Page{langTag}</h4>
              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Hero Eyebrow{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.contactPage, 'heroEyebrow')}
                    onChange={(e) => setLangField(['contactPage'], 'heroEyebrow', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Hero Title{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.contactPage, 'heroTitle')}
                    onChange={(e) => setLangField(['contactPage'], 'heroTitle', e.target.value)}
                  />
                </label>
              </div>
              <label className="admin-field">
                <span>Hero Address / Description{langTag}</span>
                <input
                  className="input"
                  value={getLangVal(draft.contactPage, 'heroDescription')}
                  onChange={(e) => setLangField(['contactPage'], 'heroDescription', e.target.value)}
                />
              </label>
              <div className="admin-form-grid-3">
                <label className="admin-field">
                  <span>Appointments Phone</span>
                  <input
                    className="input"
                    value={draft.contactPage.phoneAppointments}
                    onChange={(e) => setField(['contactPage', 'phoneAppointments'], e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Information Desk Phone</span>
                  <input
                    className="input"
                    value={draft.contactPage.phoneInfo}
                    onChange={(e) => setField(['contactPage', 'phoneInfo'], e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Email</span>
                  <input
                    className="input"
                    value={draft.contactPage.email}
                    onChange={(e) => setField(['contactPage', 'email'], e.target.value)}
                  />
                </label>
              </div>
              <div className="admin-form-grid-3">
                <label className="admin-field">
                  <span>Phone Card Title{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.contactPage, 'phoneCardTitle')}
                    onChange={(e) => setLangField(['contactPage'], 'phoneCardTitle', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Hours Notice{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.contactPage, 'hoursText')}
                    onChange={(e) => setLangField(['contactPage'], 'hoursText', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Inquiry Form Card Title{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.contactPage, 'formCardTitle')}
                    onChange={(e) => setLangField(['contactPage'], 'formCardTitle', e.target.value)}
                  />
                </label>
              </div>
              <AdminImageField
                label="Contact Page Location Map Image"
                value={draft.contactPage.mapImage}
                onChange={(url) => setField(['contactPage', 'mapImage'], url)}
                onNotify={onNotify}
              />
            </div>

            <div className="admin-section-block">
              <h4>Site Footer Copy{langTag}</h4>
              <label className="admin-field">
                <span>Hospital Summary{langTag}</span>
                <textarea
                  className="textarea"
                  rows={2}
                  value={getLangVal(draft.footer, 'description')}
                  onChange={(e) => setLangField(['footer'], 'description', e.target.value)}
                />
              </label>
              <label className="admin-field">
                <span>Footer Address{langTag}</span>
                <input
                  className="input"
                  value={getLangVal(draft.footer, 'address')}
                  onChange={(e) => setLangField(['footer'], 'address', e.target.value)}
                />
              </label>
              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Bangla Motto Line</span>
                  <input
                    className="input"
                    value={draft.footer.taglineBn}
                    onChange={(e) => setField(['footer', 'taglineBn'], e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Copyright Line{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.footer, 'copyright')}
                    onChange={(e) => setLangField(['footer'], 'copyright', e.target.value)}
                  />
                </label>
              </div>
              <div className="admin-form-grid-2">
                <label className="admin-field">
                  <span>Footer Location Tag{langTag}</span>
                  <input
                    className="input"
                    value={getLangVal(draft.footer, 'locationTag')}
                    onChange={(e) => setLangField(['footer'], 'locationTag', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Facebook Page URL (HTTPS)</span>
                  <input
                    type="url"
                    className="input"
                    value={draft.footer.facebookUrl || ''}
                    onChange={(e) => setField(['footer', 'facebookUrl'], e.target.value)}
                    placeholder="https://www.facebook.com/..."
                  />
                </label>
              </div>
            </div>
          </div>
        )}
      </div>
    </form>
  );
}
