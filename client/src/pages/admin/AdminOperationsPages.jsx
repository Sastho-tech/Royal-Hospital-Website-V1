import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api.js';
import { useAdminAuth } from '../../context/AdminAuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { localizeAppointmentStatus, localizeSpecialtyName } from '../../utils/i18n.js';
import { describeSasthoStatus } from '../../utils/sastho.js';
import AdminBlogPanel from '../../components/admin/AdminBlogPanel.jsx';
import AdminDoctorsPanel from '../../components/admin/AdminDoctorsPanel.jsx';
import AdminGalleryPanel from '../../components/admin/AdminGalleryPanel.jsx';
import AdminServicesPanel from '../../components/admin/AdminServicesPanel.jsx';
import AdminSiteContentPanel from '../../components/admin/AdminSiteContentPanel.jsx';

const APPOINTMENT_STATUSES = [
  'Pending confirmation',
  'Confirmed',
  'Completed',
  'Change requested',
  'Cancellation requested',
  'Cancelled',
];

function useModuleNotice() {
  const [notice, setNotice] = useState(null);
  const showNotice = useCallback((message, tone = 'success') => {
    setNotice({ message, tone });
    window.clearTimeout(window.__royalAdminModNotice);
    window.__royalAdminModNotice = window.setTimeout(() => setNotice(null), 4200);
  }, []);
  return { notice, showNotice };
}

function NoticeBar({ notice }) {
  if (!notice) return null;
  return (
    <div
      className={`admin-toast ${notice.tone === 'error' ? 'error' : 'success'}`}
      style={{ margin: '0 0 16px' }}
      role="status"
    >
      {notice.message}
    </div>
  );
}

/* =========================================================
   Doctors & Schedules Route Views
   ========================================================= */

export function AdminDoctorsRoutePage() {
  const { L } = useLanguage();
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const { notice, showNotice } = useModuleNotice();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAdminDoctors();
      setDoctors(res.doctors || []);
    } catch (err) {
      showNotice(err.message || L('Failed to load doctors.', 'ডাক্তারদের তালিকা লোড করা যায়নি।'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showNotice, L]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <NoticeBar notice={notice} />
      {loading && doctors.length === 0 ? (
        <div className="admin-panel-card">
          {L('Loading doctors & chamber schedules...', 'ডাক্তার ও চেম্বারের সময় লোড হচ্ছে...')}
        </div>
      ) : (
        <AdminDoctorsPanel doctors={doctors} onRefresh={load} onNotify={showNotice} />
      )}
    </div>
  );
}

/* =========================================================
   Appointments List Route View (All / Pending / Confirmed)
   ========================================================= */

function isPendingAppointment(status) {
  return ['Pending confirmation', 'Change requested', 'Cancellation requested'].includes(status);
}

function getAppointmentStatusTone(status) {
  if (status === 'Confirmed') return 'is-confirmed';
  if (status === 'Completed') return 'is-completed';
  if (status === 'Cancelled') return 'is-cancelled';
  return 'is-pending';
}

export function AdminAppointmentsRoutePage() {
  const { can } = useAdminAuth();
  const { lang, L } = useLanguage();
  const [appointments, setAppointments] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const { notice, showNotice } = useModuleNotice();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const apptRes = await api.getAdminAppointments();
      setAppointments(apptRes.appointments || []);
    } catch (err) {
      showNotice(err.message || L('Failed to load appointments.', 'অ্যাপয়েন্টমেন্ট তালিকা লোড করা যায়নি।'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showNotice, L]);

  useEffect(() => {
    load();
  }, [load]);

  const handleUpdate = async (reference, updates) => {
    try {
      await api.updateAdminAppointment(reference, updates);
      showNotice(L(`Updated appointment ${reference}.`, `অ্যাপয়েন্টমেন্ট ${reference} আপডেট করা হয়েছে।`));
      await load();
    } catch (err) {
      showNotice(err.message || L('Unable to update appointment.', 'অ্যাপয়েন্টমেন্ট আপডেট করা যায়নি।'), 'error');
    }
  };

  const pendingCount = appointments.filter((a) => isPendingAppointment(a.status)).length;
  const confirmedCount = appointments.filter((a) => a.status === 'Confirmed').length;

  const query = search.trim().toLowerCase();
  const filteredAppointments = appointments.filter((appt) => {
    if (statusFilter === 'pending' && !isPendingAppointment(appt.status)) return false;
    if (statusFilter === 'confirmed' && appt.status !== 'Confirmed') return false;
    if (!query) return true;
    const haystack = [
      appt.reference,
      appt.patientName,
      appt.patientPhone,
      appt.doctorName,
      appt.specialty,
      appt.preferredDate,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <NoticeBar notice={notice} />

      <div className="admin-panel-card">
        <div className="admin-panel-head">
          <div>
            <h3>
              {L('Appointments List', 'অ্যাপয়েন্টমেন্ট তালিকা')} ({filteredAppointments.length})
            </h3>
            <p>
              {L(
                'Review online website appointment requests and confirm or update schedules',
                'ওয়েবসাইটের মাধ্যমে আসা অ্যাপয়েন্টমেন্ট তালিকা দেখুন এবং কনফার্ম বা আপডেট করুন'
              )}
            </p>
          </div>
          <button type="button" className="btn btn-outline admin-btn-sm" onClick={load} disabled={loading}>
            {loading ? L('Refreshing...', 'রিফ্রেশ হচ্ছে...') : L('Refresh', 'রিফ্রেশ')}
          </button>
        </div>

        <div className="admin-filter-bar">
          <div
            className="admin-filter-tabs"
            role="tablist"
            aria-label={L('Filter appointments by status', 'অবস্থা অনুযায়ী অ্যাপয়েন্টমেন্ট ফিল্টার করুন')}
          >
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === 'all'}
              className={`admin-filter-tab ${statusFilter === 'all' ? 'active' : ''}`}
              onClick={() => setStatusFilter('all')}
            >
              <span>{L('All', 'সব')}</span>
              <span className="admin-filter-count tabular-nums">{appointments.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === 'pending'}
              className={`admin-filter-tab tone-pending ${statusFilter === 'pending' ? 'active' : ''}`}
              onClick={() => setStatusFilter('pending')}
            >
              <span>{L('Pending', 'পেন্ডিং')}</span>
              <span className="admin-filter-count tabular-nums">{pendingCount}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === 'confirmed'}
              className={`admin-filter-tab tone-confirmed ${statusFilter === 'confirmed' ? 'active' : ''}`}
              onClick={() => setStatusFilter('confirmed')}
            >
              <span>{L('Confirmed', 'কনফার্মড')}</span>
              <span className="admin-filter-count tabular-nums">{confirmedCount}</span>
            </button>
          </div>

          <input
            type="search"
            aria-label={L('Search appointments', 'অ্যাপয়েন্টমেন্ট খুঁজুন')}
            className="input-control"
            style={{ maxWidth: 280, height: 36 }}
            placeholder={L('Search patient, phone, doctor, ref...', 'রোগী, মোবাইল, ডাক্তার বা রেফারেন্স...')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {loading && appointments.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--slate-muted)' }}>
            {L('Loading appointments...', 'অ্যাপয়েন্টমেন্ট তালিকা লোড হচ্ছে...')}
          </p>
        ) : filteredAppointments.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--slate-muted)' }}>
            {statusFilter === 'pending'
              ? L('No pending appointments right now.', 'বর্তমানে কোনো পেন্ডিং অ্যাপয়েন্টমেন্ট নেই।')
              : statusFilter === 'confirmed'
                ? L('No confirmed appointments found.', 'কোনো কনফার্মড অ্যাপয়েন্টমেন্ট পাওয়া যায়নি।')
                : L('No appointment requests found.', 'কোনো অ্যাপয়েন্টমেন্ট অনুরোধ পাওয়া যায়নি।')}
          </p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{L('Reference', 'রেফারেন্স')}</th>
                  <th>{L('Patient', 'রোগী')}</th>
                  <th>{L('Doctor / Department', 'ডাক্তার / ডিপার্টমেন্ট')}</th>
                  <th>{L('Preferred Date & Slot', 'তারিখ ও চেম্বারের সময়')}</th>
                  <th>{L('Status', 'অবস্থা')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredAppointments.map((appt) => (
                  <tr key={appt.reference}>
                    <td className="tabular-nums">
                      <strong>{appt.reference}</strong>
                      {appt.source === 'sastho' && <div className="admin-table-sub">Sastho</div>}
                    </td>
                    <td>
                      <div>{appt.patientName || '—'}</div>
                      <div className="admin-table-sub tabular-nums">{appt.patientPhone}</div>
                    </td>
                    <td>
                      <div>{appt.doctorName || L('General Desk', 'জেনারেল ডেস্ক')}</div>
                      <div className="admin-table-sub">
                        {localizeSpecialtyName(appt.specialty, lang) || appt.careMode}
                      </div>
                    </td>
                    <td className="tabular-nums">
                      <input
                        type="date"
                        aria-label={`Date for ${appt.reference}`}
                        className="admin-inline-date"
                        defaultValue={appt.preferredDate}
                        disabled={
                          appt.source === 'sastho' || (!can('appointments.update') && !can('appointments.update_own'))
                        }
                        onBlur={(e) => {
                          if (e.target.value && e.target.value !== appt.preferredDate) {
                            handleUpdate(appt.reference, { preferredDate: e.target.value });
                          }
                        }}
                      />
                      <div className="admin-table-sub">
                        {appt.preferredTime}
                        {appt.serialNo && ` · ${L('Serial', 'সিরিয়াল')} ${appt.serialNo}`}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span className={`admin-status-label ${getAppointmentStatusTone(appt.status)}`}>
                          {localizeAppointmentStatus(appt.status, lang)}
                        </span>
                        {appt.source === 'sastho' ? (
                          <div className="admin-table-sub">
                            {appt.statusReason || describeSasthoStatus(appt.sasthoStatus, L)}
                            <br />
                            {L('Change it in Sastho', 'পরিবর্তন করতে হবে Sastho-তে')}
                          </div>
                        ) : (
                          <select
                            aria-label={`Status for ${appt.reference}`}
                            className="select-control admin-status-select"
                            value={appt.status}
                            disabled={
                              !can('appointments.update') &&
                              !can('appointments.update_own') &&
                              !can('appointments.cancel')
                            }
                            onChange={(e) => handleUpdate(appt.reference, { status: e.target.value })}
                          >
                            {APPOINTMENT_STATUSES.map((st) => (
                              <option
                                key={st}
                                value={st}
                                disabled={st === 'Cancelled' && !can('appointments.cancel')}
                              >
                                {localizeAppointmentStatus(st, lang)}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* =========================================================
   Patients Directory Route View (Online Registered Only)
   ========================================================= */

function formatShortDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function AdminPatientsRoutePage() {
  const { L } = useLanguage();
  const [patients, setPatients] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const { notice, showNotice } = useModuleNotice();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAdminPatients(search.trim());
      setPatients(res.patients || []);
    } catch (err) {
      showNotice(err.message || L('Failed to load patients.', 'রোগীর তালিকা লোড করা যায়নি।'), 'error');
    } finally {
      setLoading(false);
    }
  }, [search, showNotice, L]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <NoticeBar notice={notice} />

      <div className="admin-panel-card">
        <div className="admin-panel-head">
          <div>
            <h3>
              {L('Online Registered Patients', 'অনলাইনে নিবন্ধিত রোগী তালিকা')} ({patients.length})
            </h3>
            <p>
              {L(
                'Patients who registered online through the hospital website',
                'হাসপাতালের ওয়েবসাইটের মাধ্যমে অনলাইনে নিবন্ধিত রোগীদের তালিকা'
              )}
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input
              type="search"
              aria-label={L('Search patients', 'রোগী খুঁজুন')}
              className="input-control"
              style={{ width: 240, height: 36 }}
              placeholder={L('Search name or phone...', 'নাম বা মোবাইল নম্বর লিখুন...')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button type="button" className="btn btn-outline admin-btn-sm" onClick={load} disabled={loading}>
              {L('Refresh', 'রিফ্রেশ')}
            </button>
          </div>
        </div>

        {loading ? (
          <p style={{ margin: 0, color: 'var(--slate-muted)' }}>
            {L('Loading patients...', 'রোগীর তালিকা লোড হচ্ছে...')}
          </p>
        ) : patients.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--slate-muted)' }}>
            {L(
              'No online registered patients found yet.',
              'এখনো কোনো অনলাইন নিবন্ধিত রোগী পাওয়া যায়নি।'
            )}
          </p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{L('Patient', 'রোগী')}</th>
                  <th>{L('Phone', 'মোবাইল')}</th>
                  <th>{L('Age / Gender', 'বয়স / লিঙ্গ')}</th>
                  <th>{L('Address', 'ঠিকানা')}</th>
                  <th>{L('Registered Online', 'নিবন্ধনের তারিখ')}</th>
                </tr>
              </thead>
              <tbody>
                {patients.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.fullName}</strong>
                    </td>
                    <td className="tabular-nums">{p.phone}</td>
                    <td className="tabular-nums">
                      {p.age ?? '—'} ·{' '}
                      {p.gender === 'Female'
                        ? L('Female', 'মহিলা')
                        : p.gender === 'Other'
                          ? L('Other', 'অন্যান্য')
                          : L('Male', 'পুরুষ')}
                    </td>
                    <td>{p.address || '—'}</td>
                    <td className="tabular-nums">{formatShortDate(p.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* =========================================================
   Existing CMS Modules (Services, Departments, Gallery, Blog, Site Content)
   ========================================================= */

export function AdminServicesRoutePage() {
  const [services, setServices] = useState([]);
  const [specialties, setSpecialties] = useState([]);
  const { notice, showNotice } = useModuleNotice();

  const load = useCallback(async () => {
    try {
      const res = await api.getAdminServices();
      setServices(res.services || []);
      setSpecialties(res.specialties || []);
    } catch (err) {
      showNotice(err.message || 'Failed to load services.', 'error');
    }
  }, [showNotice]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <NoticeBar notice={notice} />
      <AdminServicesPanel
        services={services}
        specialties={specialties}
        onRefresh={load}
        onNotify={showNotice}
      />
    </div>
  );
}

export function AdminGalleryRoutePage() {
  const [items, setItems] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const { notice, showNotice } = useModuleNotice();

  const load = useCallback(async () => {
    try {
      const [galRes, docRes] = await Promise.all([
        api.getAdminGallery(),
        api.getDoctors().catch(() => ({ doctors: [] })),
      ]);
      setItems(galRes.items || []);
      setDoctors(docRes.doctors || []);
    } catch (err) {
      showNotice(err.message || 'Failed to load gallery.', 'error');
    }
  }, [showNotice]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <NoticeBar notice={notice} />
      <AdminGalleryPanel items={items} doctors={doctors} onRefresh={load} onNotify={showNotice} />
    </div>
  );
}

export function AdminBlogRoutePage() {
  const [posts, setPosts] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const { notice, showNotice } = useModuleNotice();

  const load = useCallback(async () => {
    try {
      const [blogRes, docRes] = await Promise.all([
        api.getAdminBlogPosts(),
        api.getDoctors().catch(() => ({ doctors: [] })),
      ]);
      setPosts(blogRes.posts || []);
      setDoctors(docRes.doctors || []);
    } catch (err) {
      showNotice(err.message || 'Failed to load blog posts.', 'error');
    }
  }, [showNotice]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <NoticeBar notice={notice} />
      <AdminBlogPanel posts={posts} doctors={doctors} onRefresh={load} onNotify={showNotice} />
    </div>
  );
}

export function AdminSiteContentRoutePage() {
  const [siteContent, setSiteContent] = useState(null);
  const { notice, showNotice } = useModuleNotice();

  const load = useCallback(async () => {
    try {
      const res = await api.getAdminSiteContent();
      setSiteContent(res.content || null);
    } catch (err) {
      showNotice(err.message || 'Failed to load site content.', 'error');
    }
  }, [showNotice]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <NoticeBar notice={notice} />
      <AdminSiteContentPanel siteContent={siteContent} onRefresh={load} onNotify={showNotice} />
    </div>
  );
}

/* =========================================================
   Operational Reports Route View
   ========================================================= */

export function AdminReportsRoutePage() {
  const { lang, L } = useLanguage();
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getAdminReports()
      .then((data) => setReport(data))
      .catch((err) => setError(err.message || L('Failed to load reports.', 'রিপোর্ট লোড করা যায়নি।')));
  }, [L]);

  if (error) return <p className="admin-error-banner">{error}</p>;
  if (!report) {
    return (
      <div className="admin-panel-card">
        {L('Loading operational report...', 'রিপোর্ট লোড হচ্ছে...')}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="admin-kpi-grid">
        <div className="admin-kpi-card">
          <span className="admin-kpi-label">{L('Report Scope', 'রিপোর্ট স্কোপ')}</span>
          <strong style={{ fontSize: 18, color: 'var(--navy-deep)' }}>{report.scope}</strong>
          <span className="admin-kpi-sub">{L('RBAC-scoped live totals', 'অনুমোদিত স্কোপের লাইভ হিসাব')}</span>
        </div>
        <div className="admin-kpi-card">
          <span className="admin-kpi-label">{L('Doctors', 'ডাক্তার')}</span>
          <strong className="admin-kpi-value tabular-nums">{report.totals.doctors}</strong>
          <span className="admin-kpi-sub">
            {report.totals.activeDoctors} {L('active', 'অ্যাভেলেবেল')}
          </span>
        </div>
        <div className="admin-kpi-card">
          <span className="admin-kpi-label">{L('Appointments', 'অ্যাপয়েন্টমেন্ট')}</span>
          <strong className="admin-kpi-value tabular-nums">{report.totals.appointments}</strong>
          <span className="admin-kpi-sub">{L('Tracked requests', 'মোট বুকিং অনুরোধ')}</span>
        </div>
        <div className="admin-kpi-card">
          <span className="admin-kpi-label">{L('Departments & Services', 'ডিপার্টমেন্ট ও রোগ নির্ণয় সেবা')}</span>
          <strong className="admin-kpi-value tabular-nums">
            {report.totals.departments} / {report.totals.services}
          </strong>
          <span className="admin-kpi-sub">{L('Clinical units & diagnostics', 'ডিপার্টমেন্ট ও ডায়াগনস্টিক ইউনিট')}</span>
        </div>
      </div>

      <div className="admin-split-grid">
        <div className="admin-panel-card">
          <div className="admin-panel-head">
            <div>
              <h3>{L('Appointments by Status', 'অবস্থা অনুযায়ী অ্যাপয়েন্টমেন্ট')}</h3>
              <p>{L('Live distribution of booking statuses', 'বর্তমান বুকিং অবস্থার বিভাজন')}</p>
            </div>
          </div>
          {Object.keys(report.appointmentsByStatus).length === 0 ? (
            <p style={{ margin: 0, color: 'var(--slate-muted)' }}>
              {L('No appointments recorded yet.', 'এখনো কোনো অ্যাপয়েন্টমেন্ট রেকর্ড হয়নি।')}
            </p>
          ) : (
            <div className="admin-kv-list">
              {Object.entries(report.appointmentsByStatus).map(([status, count]) => (
                <div key={status}>
                  <span>{localizeAppointmentStatus(status, lang)}</span>
                  <strong className="tabular-nums">{count}</strong>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="admin-panel-card">
          <div className="admin-panel-head">
            <div>
              <h3>{L('Specialists by Department', 'ডিপার্টমেন্ট অনুযায়ী বিশেষজ্ঞ চিকিৎসক')}</h3>
              <p>{L('Active consultant coverage per specialty', 'প্রতিটি ডিপার্টমেন্টে অ্যাভেলেবেল ডাক্তারের সংখ্যা')}</p>
            </div>
          </div>
          <div className="admin-kv-list">
            {Object.entries(report.doctorsBySpecialty).map(([spec, count]) => (
              <div key={spec}>
                <span>{localizeSpecialtyName(spec, lang)}</span>
                <strong className="tabular-nums">{count}</strong>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
