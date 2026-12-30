import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { sasthoApi } from '../../sasthoApi.js';
import { findSasthoDoctor } from '../../utils/sastho.js';
import AdminImageField from './AdminImageField.jsx';

const WEEK_DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const STATUS_OPTIONS = ['Active', 'On Leave', 'Visiting Soon'];

function hydrateDoctorForm(doc) {
  if (!doc) return null;
  return {
    ...doc,
    role: doc.role || 'Visiting Specialist',
    bio: doc.bio || '',
    portrait: doc.portrait || '',
    filterTagsText: Array.isArray(doc.filterTags) ? doc.filterTags.join(', ') : '',
    chamberDays: Array.isArray(doc.chamberDays) ? [...doc.chamberDays] : [],
    availableDates: Array.isArray(doc.availableDates) ? [...doc.availableDates] : [],
    closedDates: Array.isArray(doc.closedDates) ? [...doc.closedDates] : [],
    nameBn: doc.nameBn || '',
    roleBn: doc.roleBn || '',
    specialtyBn: doc.specialtyBn || '',
    qualificationsBn: doc.qualificationsBn || '',
    bioBn: doc.bioBn || '',
    scheduleNoticeBn: doc.scheduleNoticeBn || '',
    sasthoDoctorId: doc.sasthoDoctorId || '',
  };
}

function describeTimes(times) {
  if (!times) return '';
  if (times.length === 0) return 'No chamber in the next 7 days';
  return times.map(({ days, hours }) => `${days.join(', ')} · ${hours || 'time not clear in Sastho'}`).join(' | ');
}

const sasthoLabel = (doctor) => [doctor.name.trim(), doctor.designation].filter(Boolean).join(' · ');

/** Chooses which doctor in Sastho this profile belongs to. */
function SasthoLinkField({ doctor, times, onChange, onUpdate, updating }) {
  const [list, setList] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    sasthoApi
      .getDoctors()
      .then((doctors) => setList([...doctors].sort((a, b) => a.name.trim().localeCompare(b.name.trim()))))
      .catch(() => setFailed(true));
  }, []);

  const bookable = (list || []).filter((item) => item.chamber);
  const others = (list || []).filter((item) => !item.chamber);
  const automatic = list && findSasthoDoctor(bookable, { ...doctor, sasthoDoctorId: '' });
  const linked = list && ((!doctor.sasthoDoctorId && automatic) || findSasthoDoctor(list, doctor));

  let note = 'Loading doctors from Sastho...';
  if (failed) note = 'Sastho did not answer. The current link stays as it is. Reload the page to try again.';
  else if (list && !linked) {
    note = doctor.sasthoDoctorId
      ? 'The chosen doctor is no longer in Sastho. Choose again.'
      : 'Not linked: no doctor in Sastho has this name. Choose one from the list, or add the doctor to Sastho first.';
  } else if (linked && !linked.chamber) {
    note = `Linked to ${linked.name.trim()}, but this doctor has no chamber in Sastho. Online booking starts when a chamber is added there.`;
  } else if (linked) {
    note = `Linked to ${linked.name.trim()}. Online booking always follows Sastho at once. The times on the doctor card follow within a few minutes, or right away with Save or the button below.`;
  }

  return (
    <div className="admin-field">
      <label htmlFor="sastho-link">Doctor in Sastho</label>
      <select
        id="sastho-link"
        className="input"
        value={doctor.sasthoDoctorId || ''}
        disabled={!list}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">
          {automatic ? `Automatic: ${automatic.name.trim()}` : 'Automatic: by name'}
        </option>
        {doctor.sasthoDoctorId && !list?.some((item) => item.doctorId === doctor.sasthoDoctorId) && (
          <option value={doctor.sasthoDoctorId}>Current link</option>
        )}
        <optgroup label="With a chamber">
          {bookable.map((item) => (
            <option key={item.doctorId} value={item.doctorId}>
              {sasthoLabel(item)}
            </option>
          ))}
        </optgroup>
        <optgroup label="Without a chamber (no online booking)">
          {others.map((item) => (
            <option key={item.doctorId} value={item.doctorId}>
              {sasthoLabel(item)}
            </option>
          ))}
        </optgroup>
      </select>
      <small role="status">{note}</small>
      {times && <small>On the website now: {describeTimes(times)}</small>}
      {onUpdate && linked?.chamber && (
        <button
          type="button"
          className="btn btn-outline admin-btn-sm"
          style={{ alignSelf: 'flex-start' }}
          disabled={updating}
          onClick={onUpdate}
        >
          {updating ? 'Reading from Sastho...' : 'Update times from Sastho now'}
        </button>
      )}
    </div>
  );
}

export default function AdminDoctorsPanel({ doctors = [], onRefresh, onNotify }) {
  const [selectedId, setSelectedId] = useState(doctors[0]?.id || '');
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [updatingTimes, setUpdatingTimes] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [creatingNew, setCreatingNew] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newDateInput, setNewDateInput] = useState('');
  const [closedDateInput, setClosedDateInput] = useState('');

  const activeDoc = doctors.find((d) => d.id === selectedId) || doctors[0] || null;
  const [form, setForm] = useState(() => hydrateDoctorForm(activeDoc));

  useEffect(() => {
    if (creatingNew) return;
    const found = doctors.find((d) => d.id === selectedId) || doctors[0] || null;
    if (found) {
      if (found.id !== selectedId) setSelectedId(found.id);
      setForm(hydrateDoctorForm(found));
    } else {
      setForm(null);
    }
  }, [doctors, selectedId, creatingNew]);

  const selectDoctor = (doc) => {
    setCreatingNew(false);
    setConfirmDelete(false);
    setSelectedId(doc.id);
    setForm(hydrateDoctorForm(doc));
  };

  const startNewDoctor = () => {
    setCreatingNew(true);
    setConfirmDelete(false);
    setSelectedId('');
    setForm({
      name: '',
      role: 'Visiting Specialist',
      specialty: '',
      qualifications: '',
      filterTagsText: '',
      chamberDays: ['Sat', 'Mon', 'Wed'],
      chamberHours: '3:00 PM – 8:00 PM',
      availableDates: [],
      closedDates: [],
      dailySlotLimit: 25,
      roomNumber: 'Chamber 111',
      status: 'Active',
      featured: false,
      scheduleNotice: 'Call +880 1780-800071 to confirm before travel',
      bio: '',
      portrait: '',
      nameBn: '',
      roleBn: '',
      specialtyBn: '',
      qualificationsBn: '',
      bioBn: '',
      scheduleNoticeBn: '',
    });
  };

  const currentForm = form || hydrateDoctorForm(activeDoc);

  const toggleDay = (day) => {
    if (!currentForm) return;
    const exists = (currentForm.chamberDays || []).includes(day);
    const nextDays = exists
      ? currentForm.chamberDays.filter((d) => d !== day)
      : [...(currentForm.chamberDays || []), day];
    setForm({ ...currentForm, chamberDays: nextDays });
  };

  const addAvailableDate = () => {
    if (!newDateInput || !currentForm) return;
    const next = [...new Set([...(currentForm.availableDates || []), newDateInput])].sort();
    setForm({ ...currentForm, availableDates: next });
    setNewDateInput('');
  };

  const removeAvailableDate = (dateStr) => {
    if (!currentForm) return;
    setForm({
      ...currentForm,
      availableDates: (currentForm.availableDates || []).filter((d) => d !== dateStr),
    });
  };

  const addClosedDate = () => {
    if (!closedDateInput || !currentForm) return;
    const next = [...new Set([...(currentForm.closedDates || []), closedDateInput])].sort();
    setForm({ ...currentForm, closedDates: next });
    setClosedDateInput('');
  };

  const removeClosedDate = (dateStr) => {
    if (!currentForm) return;
    setForm({
      ...currentForm,
      closedDates: (currentForm.closedDates || []).filter((d) => d !== dateStr),
    });
  };

  const moveDoctor = async (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= doctors.length) return;
    const orderedIds = doctors.map((d) => d.id);
    const [moved] = orderedIds.splice(index, 1);
    orderedIds.splice(targetIndex, 0, moved);
    setReordering(true);
    try {
      await api.reorderAdminDoctors(orderedIds);
      await onRefresh();
      onNotify('Doctor display order updated.');
    } catch (err) {
      onNotify(err.message || 'Failed to reorder doctors.', 'error');
    } finally {
      setReordering(false);
    }
  };

  /** Returns what to tell the user after the profile itself was saved. */
  const readSasthoTimes = async (id) => {
    try {
      const { linked } = await api.readAdminDoctorSasthoTimes(id);
      return linked ? ' Chamber times were read from Sastho.' : '';
    } catch {
      return ' Sastho did not answer, so the chamber times follow at the next check.';
    }
  };

  const updateTimes = async () => {
    setUpdatingTimes(true);
    try {
      await api.readAdminDoctorSasthoTimes(currentForm.id);
      await onRefresh();
      onNotify(`Chamber times of ${currentForm.name} are up to date with Sastho.`);
    } catch (err) {
      onNotify(err.message || 'Sastho did not answer.', 'error');
    } finally {
      setUpdatingTimes(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!currentForm) return;
    setSaving(true);
    try {
      const filterTags = String(currentForm.filterTagsText || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const payload = {
        ...currentForm,
        filterTags,
      };
      delete payload.filterTagsText;
      delete payload.sasthoTimes;

      if (creatingNew) {
        const created = await api.createAdminDoctor(payload);
        const times = await readSasthoTimes(created.id);
        await onRefresh();
        setCreatingNew(false);
        setSelectedId(created.id);
        setForm(hydrateDoctorForm(created));
        onNotify(`Added ${created.name} to the specialist directory.${times}`);
      } else {
        const updated = await api.updateAdminDoctor(currentForm.id, payload);
        const times = await readSasthoTimes(updated.id);
        await onRefresh();
        setForm(hydrateDoctorForm(updated));
        onNotify(`Updated profile & chamber schedule for ${updated.name}.${times}`);
      }
    } catch (err) {
      onNotify(err.message || 'Failed to save doctor settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (creatingNew || !currentForm?.id) return;
    setSaving(true);
    try {
      const removedName = currentForm.name;
      await api.deleteAdminDoctor(currentForm.id);
      setConfirmDelete(false);
      setSelectedId('');
      await onRefresh();
      onNotify(`Removed ${removedName} from the specialist directory.`);
    } catch (err) {
      onNotify(err.message || 'Failed to remove doctor.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const filteredDoctors = doctors.filter((doc) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      doc.name.toLowerCase().includes(q) ||
      doc.specialty.toLowerCase().includes(q) ||
      (doc.roomNumber || '').toLowerCase().includes(q)
    );
  });

  const canReorder = !search.trim() && !reordering;

  return (
    <div className="admin-split-grid">
      {/* Left Column: Doctor Directory List */}
      <div className="admin-panel-card">
        <div className="admin-panel-head">
          <div>
            <h3>Specialists ({doctors.length})</h3>
            <p>Select a doctor to edit profile, portrait, chamber schedule, or use ↑/↓ to reorder</p>
          </div>
          <button type="button" className="btn btn-primary admin-btn-sm" onClick={startNewDoctor}>
            + Add Doctor
          </button>
        </div>

        <input
          type="search"
          className="input"
          placeholder="Search doctor or specialty..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <div className="admin-list-scroll">
          {filteredDoctors.map((doc, idx) => {
            const isSelected = !creatingNew && currentForm?.id === doc.id;
            return (
              <div
                key={doc.id}
                className={`admin-list-item ${isSelected ? 'active' : ''}`}
                style={{ cursor: 'default', gap: 10 }}
              >
                <button
                  type="button"
                  onClick={() => selectDoctor(doc)}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    textAlign: 'left',
                    background: 'transparent',
                    border: 0,
                    padding: 0,
                    cursor: 'pointer',
                    color: 'inherit',
                    font: 'inherit',
                  }}
                >
                  <div className="admin-list-item-main">
                    <strong>{doc.name}</strong>
                    <span>{doc.specialty}</span>
                    <span className="admin-list-item-sub tabular-nums">
                      {describeTimes(doc.sasthoTimes) ||
                        `${(doc.chamberDays || []).join(', ') || 'By appointment'} · ${doc.chamberHours}`}
                    </span>
                  </div>
                </button>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flexShrink: 0 }}>
                  <span className={`admin-status-text status-${(doc.status || 'Active').toLowerCase().replace(/\s+/g, '-')}`}>
                    {doc.status || 'Active'}
                  </span>
                  {!search.trim() && (
                    <div className="admin-row-actions">
                      <button
                        type="button"
                        className="admin-icon-btn"
                        disabled={!canReorder || idx === 0}
                        onClick={() => moveDoctor(idx, -1)}
                        aria-label={`Move ${doc.name} up`}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="admin-icon-btn"
                        disabled={!canReorder || idx === doctors.length - 1}
                        onClick={() => moveDoctor(idx, 1)}
                        aria-label={`Move ${doc.name} down`}
                      >
                        ↓
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right Column: Full Profile, Portrait, Schedule & Date Editor */}
      {currentForm && (
        <form className="admin-panel-card" onSubmit={handleSave}>
          <div className="admin-panel-head">
            <div>
              <h3>{creatingNew ? 'Add New Visiting Specialist' : currentForm.name}</h3>
              <p>
                {creatingNew
                  ? 'Create a new doctor profile with portrait and weekly chamber schedule'
                  : 'Updates go live immediately on Home, Find a Doctor, and booking pages'}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              {!creatingNew && !confirmDelete && (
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
              {!creatingNew && confirmDelete && (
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
                {saving ? 'Saving...' : creatingNew ? 'Create Doctor' : 'Save Profile & Schedule'}
              </button>
            </div>
          </div>

          <SasthoLinkField
            doctor={currentForm}
            times={creatingNew ? null : activeDoc?.sasthoTimes}
            updating={updatingTimes || saving}
            onUpdate={
              !creatingNew && (activeDoc?.sasthoDoctorId || '') === (currentForm.sasthoDoctorId || '')
                ? updateTimes
                : undefined
            }
            onChange={(sasthoDoctorId) => setForm({ ...currentForm, sasthoDoctorId })}
          />

          <div className="admin-form-grid-2">
            <label className="admin-field">
              <span>Doctor Full Name *</span>
              <input
                type="text"
                className="input"
                required
                value={currentForm.name || ''}
                onChange={(e) => setForm({ ...currentForm, name: e.target.value })}
              />
            </label>

            <label className="admin-field">
              <span>Specialty *</span>
              <input
                type="text"
                className="input"
                required
                value={currentForm.specialty || ''}
                onChange={(e) => setForm({ ...currentForm, specialty: e.target.value })}
              />
            </label>

            <label className="admin-field">
              <span>Role / Designation</span>
              <input
                type="text"
                className="input"
                value={currentForm.role || ''}
                onChange={(e) => setForm({ ...currentForm, role: e.target.value })}
                placeholder="e.g. Senior Consultant, Visiting Specialist"
              />
            </label>

            <label className="admin-field">
              <span>Qualifications</span>
              <input
                type="text"
                className="input"
                value={currentForm.qualifications || ''}
                onChange={(e) => setForm({ ...currentForm, qualifications: e.target.value })}
                placeholder="e.g. MBBS, BCS (Health), FCPS"
              />
            </label>

            <label className="admin-field">
              <span>Chamber Hours</span>
              <input
                type="text"
                className="input"
                value={currentForm.chamberHours || ''}
                onChange={(e) => setForm({ ...currentForm, chamberHours: e.target.value })}
                placeholder="e.g. 3:00 PM – 8:00 PM"
              />
            </label>

            <label className="admin-field">
              <span>Department Filter Tags (comma-separated)</span>
              <input
                type="text"
                className="input"
                value={currentForm.filterTagsText || ''}
                onChange={(e) => setForm({ ...currentForm, filterTagsText: e.target.value })}
                placeholder="e.g. Medicine, Cardiology, Diabetes"
              />
            </label>
          </div>

          <label className="admin-field">
            <span>Doctor Biography &amp; Clinical Focus</span>
            <textarea
              className="textarea"
              rows={3}
              value={currentForm.bio || ''}
              onChange={(e) => setForm({ ...currentForm, bio: e.target.value })}
              placeholder="Clinical experience, sub-specialties, and hospital affiliation..."
            />
          </label>

          {/* Doctor Portrait Photo */}
          <div>
            <AdminImageField
              label="Doctor Portrait Photograph"
              value={currentForm.portrait || ''}
              onChange={(url) => setForm((prev) => ({ ...prev, portrait: url }))}
              onNotify={onNotify}
            />
            {currentForm.portrait && (
              <div style={{ marginTop: 6 }}>
                <button
                  type="button"
                  className="admin-text-btn"
                  onClick={() => setForm((prev) => ({ ...prev, portrait: '' }))}
                >
                  Clear Portrait (Use Initials Monogram)
                </button>
              </div>
            )}
          </div>

          {/* Weekly Chamber Days */}
          <div className="admin-field">
            <span>Weekly Chamber Days (Sat – Fri)</span>
            <small>
              Doctors who are linked to Sastho show their chamber days and hours from Sastho on the website. What you enter here
              is shown only for doctors without a chamber in Sastho.
            </small>
            <div className="admin-day-toggle-row">
              {WEEK_DAYS.map((day) => {
                const active = (currentForm.chamberDays || []).includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    className={`admin-day-btn ${active ? 'active' : ''}`}
                    onClick={() => toggleDay(day)}
                    aria-pressed={active}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Specific Upcoming Dates & Closed Holiday Dates */}
          <div className="admin-form-grid-2">
            <div className="admin-field">
              <span>Special / Confirmed Upcoming Dates</span>
              <div className="admin-inline-add">
                <input
                  type="date"
                  className="input"
                  value={newDateInput}
                  onChange={(e) => setNewDateInput(e.target.value)}
                />
                <button type="button" className="btn btn-outline admin-btn-sm" onClick={addAvailableDate}>
                  Add
                </button>
              </div>
              <div className="admin-date-list">
                {(currentForm.availableDates || []).length === 0 ? (
                  <span className="admin-hint">No special override dates set</span>
                ) : (
                  currentForm.availableDates.map((d) => (
                    <span key={d} className="admin-date-chip tabular-nums">
                      {d}
                      <button type="button" onClick={() => removeAvailableDate(d)} aria-label={`Remove ${d}`}>
                        ×
                      </button>
                    </span>
                  ))
                )}
              </div>
            </div>

            <div className="admin-field">
              <span>Unavailable / Leave Dates</span>
              <span className="admin-hint">Patients cannot book these dates online.</span>
              <div className="admin-inline-add">
                <input
                  type="date"
                  className="input"
                  value={closedDateInput}
                  onChange={(e) => setClosedDateInput(e.target.value)}
                />
                <button type="button" className="btn btn-outline admin-btn-sm" onClick={addClosedDate}>
                  Add
                </button>
              </div>
              <div className="admin-date-list">
                {(currentForm.closedDates || []).length === 0 ? (
                  <span className="admin-hint">No leave dates scheduled</span>
                ) : (
                  currentForm.closedDates.map((d) => (
                    <span key={d} className="admin-date-chip admin-date-chip-off tabular-nums">
                      {d}
                      <button type="button" onClick={() => removeClosedDate(d)} aria-label={`Remove ${d}`}>
                        ×
                      </button>
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="admin-form-grid-3">
            <label className="admin-field">
              <span>Chamber Room</span>
              <input
                type="text"
                className="input"
                value={currentForm.roomNumber || ''}
                onChange={(e) => setForm({ ...currentForm, roomNumber: e.target.value })}
              />
            </label>

            <label className="admin-field">
              <span>Daily Serial Limit</span>
              <input
                type="number"
                min={1}
                max={200}
                className="input tabular-nums"
                value={currentForm.dailySlotLimit ?? 25}
                onChange={(e) => setForm({ ...currentForm, dailySlotLimit: Number(e.target.value) })}
              />
            </label>

            <label className="admin-field">
              <span>Availability Status</span>
              <select
                className="select"
                value={currentForm.status || 'Active'}
                onChange={(e) => setForm({ ...currentForm, status: e.target.value })}
              >
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <span className="admin-hint">“On Leave” stops online booking until you change it back.</span>
            </label>
          </div>

          <label className="admin-field">
            <span>Schedule Notice Line</span>
            <input
              type="text"
              className="input"
              value={currentForm.scheduleNotice || ''}
              onChange={(e) => setForm({ ...currentForm, scheduleNotice: e.target.value })}
            />
          </label>

          <label className="admin-checkbox-row">
            <input
              type="checkbox"
              checked={Boolean(currentForm.featured)}
              onChange={(e) => setForm({ ...currentForm, featured: e.target.checked })}
            />
            <span>Feature this specialist on Home Page</span>
          </label>

          {/* Optional Bangla Overrides */}
          <div className="admin-section-block" style={{ marginTop: 4 }}>
            <h4>Optional Bangla Translation Overrides (বাংলা — ঐচ্ছিক)</h4>
            <div className="admin-form-grid-2">
              <label className="admin-field">
                <span>Doctor Name (বাংলা)</span>
                <input
                  type="text"
                  className="input"
                  value={currentForm.nameBn || ''}
                  onChange={(e) => setForm({ ...currentForm, nameBn: e.target.value })}
                  placeholder="ঐচ্ছিক — ফাঁকা রাখলে ইংরেজি নাম দেখাবে"
                />
              </label>
              <label className="admin-field">
                <span>Specialty (বাংলা)</span>
                <input
                  type="text"
                  className="input"
                  value={currentForm.specialtyBn || ''}
                  onChange={(e) => setForm({ ...currentForm, specialtyBn: e.target.value })}
                  placeholder="যেমন: হৃদরোগ ও মেডিসিন বিশেষজ্ঞ"
                />
              </label>
              <label className="admin-field">
                <span>Role / Designation (বাংলা)</span>
                <input
                  type="text"
                  className="input"
                  value={currentForm.roleBn || ''}
                  onChange={(e) => setForm({ ...currentForm, roleBn: e.target.value })}
                  placeholder="যেমন: বিশেষজ্ঞ চিকিৎসক"
                />
              </label>
              <label className="admin-field">
                <span>Qualifications (বাংলা)</span>
                <input
                  type="text"
                  className="input"
                  value={currentForm.qualificationsBn || ''}
                  onChange={(e) => setForm({ ...currentForm, qualificationsBn: e.target.value })}
                  placeholder="ডিগ্রি ও যোগ্যতা (বাংলায়)"
                />
              </label>
            </div>
            <label className="admin-field">
              <span>Doctor Biography (বাংলা)</span>
              <textarea
                className="textarea"
                rows={2}
                value={currentForm.bioBn || ''}
                onChange={(e) => setForm({ ...currentForm, bioBn: e.target.value })}
                placeholder="ডাক্তারের পরিচিতি ও অভিজ্ঞতা (বাংলায়)"
              />
            </label>
            <label className="admin-field">
              <span>Schedule Notice Line (বাংলা)</span>
              <input
                type="text"
                className="input"
                value={currentForm.scheduleNoticeBn || ''}
                onChange={(e) => setForm({ ...currentForm, scheduleNoticeBn: e.target.value })}
                placeholder="রওনা দেওয়ার আগে সিরিয়াল নিশ্চিত করতে কল করুন"
              />
            </label>
          </div>
        </form>
      )}
    </div>
  );
}
