import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useAdminAuth } from '../../context/AdminAuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { localizeAppointmentStatus, localizeRoleName } from '../../utils/i18n.js';
import { ADMIN_BASE_PATH } from '../../utils/adminRedirect.js';
import Img from '../../components/Img.jsx';

function formatDuration(seconds, lang) {
  const safe = Math.max(0, Math.round(Number(seconds) || 0));
  if (safe < 60) {
    return lang === 'bn' ? `${safe} সে.` : `${safe}s`;
  }
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return lang === 'bn' ? `${hours} ঘ. ${mins} মি.` : `${hours}h ${mins}m`;
  }
  return lang === 'bn' ? `${mins} মি. ${secs} সে.` : `${mins}m ${secs}s`;
}

function getStatusClass(status) {
  if (status === 'Confirmed') return 'is-confirmed';
  if (status === 'Completed') return 'is-completed';
  if (status === 'Cancelled') return 'is-cancelled';
  return 'is-pending';
}

export default function AdminDashboardPage() {
  const { user, can, canAny } = useAdminAuth();
  const { lang, L } = useLanguage();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getAdminOverview();
      setOverview(data);
    } catch (err) {
      setError(
        err.message || L('Unable to load dashboard overview.', 'ড্যাশবোর্ডের তথ্য লোড করা যায়নি।')
      );
    } finally {
      setLoading(false);
    }
  }, [L]);

  useEffect(() => {
    load();
  }, [load]);

  const stats = overview?.stats || {};
  const analytics = overview?.analytics || {};
  const trafficSources = analytics.trafficSources || [];
  const topLocations = analytics.topLocations || [];
  const recentVisits = analytics.recentVisits || [];
  const recentBlogPosts = overview?.recentBlogPosts || [];
  const recentGalleryItems = overview?.recentGalleryItems || [];
  const recentAppointments = overview?.recentAppointments || [];

  const canSeeAppointments = canAny([
    'appointments.view',
    'appointments.view_own',
    'appointments.view_department',
  ]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      {/* Royal Hospital Gradient Hero Banner */}
      <section className="admin-hero-banner" aria-label={L('Admin dashboard summary', 'অ্যাডমিন ড্যাশবোর্ড সারাংশ')}>
        <div className="admin-hero-copy">
          <p className="admin-hero-kicker">
            {L('Royal Ultrasound & Hospital', 'রয়্যাল আল্ট্রাসাউন্ড এন্ড হসপিটাল')} ·{' '}
            {localizeRoleName(user?.roleName, lang)}
          </p>
          <h1 className="admin-hero-title">
            {L(`Welcome back, ${user?.fullName}`, `স্বাগতম, ${user?.fullName}`)}
          </h1>
          <p className="admin-hero-sub">
            {L(
              'Live website visitor intelligence, online appointment conversions, and hospital content overview.',
              'ওয়েবসাইট ভিজিটর পরিসংখ্যান, অনলাইন অ্যাপয়েন্টমেন্ট বুকিং এবং হাসপাতালের কনটেন্ট সারাংশ।'
            )}
          </p>
        </div>

        <div className="admin-hero-actions">
          {analytics.todayDate && (
            <span className="admin-hero-date tabular-nums">
              {L('Today', 'আজ')}: {analytics.todayDate}
            </span>
          )}
          <button
            type="button"
            className="admin-hero-btn"
            onClick={load}
            disabled={loading}
          >
            {loading ? L('Refreshing...', 'রিফ্রেশ হচ্ছে...') : L('Refresh Dashboard', 'রিফ্রেশ করুন')}
          </button>
        </div>
      </section>

      {error && (
        <p className="admin-error-banner" role="alert">
          {error}
        </p>
      )}

      {/* PRIORITY 1: Website Visitor Analytics & Online Bookings */}
      <div className="admin-section-header">
        <div>
          <p className="admin-section-kicker">
            {L('Top Priority · Website Analytics', 'সর্বোচ্চ অগ্রাধিকার · ওয়েবসাইট পরিসংখ্যান')}
          </p>
          <h2 className="admin-section-title">
            {L('Visitor Traffic, Time Spent & Online Bookings', 'ওয়েবসাইট ভিজিটর, অবস্থানের সময় ও অনলাইন বুকিং')}
          </h2>
        </div>
      </div>

      <div className="admin-kpi-grid">
        <div className="admin-kpi-card tone-blue">
          <span className="admin-kpi-label">{L("Today's Website Visitors", 'আজকের ওয়েবসাইট ভিজিটর')}</span>
          <strong className="admin-kpi-value tabular-nums">{analytics.todayVisitors ?? 0}</strong>
          <span className="admin-kpi-sub tabular-nums">
            {lang === 'bn'
              ? `আজ মোট ${analytics.todayVisits ?? 0} টি ভিজিট · সর্বমোট ${analytics.totalUniqueVisitors ?? 0} জন`
              : `${analytics.todayVisits ?? 0} ${(analytics.todayVisits ?? 0) === 1 ? 'session' : 'sessions'} today · ${analytics.totalUniqueVisitors ?? 0} total ${(analytics.totalUniqueVisitors ?? 0) === 1 ? 'visitor' : 'visitors'}`}
          </span>
        </div>

        <div className="admin-kpi-card tone-teal">
          <span className="admin-kpi-label">{L('Visit Duration (Avg & Max)', 'ভিজিটের সময়কাল (গড় ও সর্বোচ্চ)')}</span>
          <strong className="admin-kpi-value tabular-nums">
            {formatDuration(analytics.avgDurationSeconds, lang)}
          </strong>
          <div className="admin-kpi-split">
            <div className="admin-kpi-split-item">
              <span>{L('Max Duration', 'সর্বোচ্চ সময়')}</span>
              <strong className="tabular-nums">
                {formatDuration(analytics.maxDurationSeconds, lang)}
              </strong>
            </div>
            <div className="admin-kpi-split-item">
              <span>{L('Overall Time', 'মোট সময়')}</span>
              <strong className="tabular-nums">
                {formatDuration(analytics.totalDurationSeconds, lang)}
              </strong>
            </div>
          </div>
        </div>

        <div className="admin-kpi-card tone-indigo">
          <span className="admin-kpi-label">
            {L('Patient vs Visitor Time', 'রোগী বনাম সাধারণ ভিজিটর সময়')}
          </span>
          <strong className="admin-kpi-value tabular-nums">
            {formatDuration(
              (analytics.patientVisits ?? 0) > 0
                ? analytics.patientAvgDurationSeconds
                : analytics.guestAvgDurationSeconds,
              lang
            )}
          </strong>
          <div className="admin-kpi-split">
            <div className="admin-kpi-split-item">
              <span>
                {L('Patients', 'নিবন্ধিত রোগী')} ({analytics.patientVisits ?? 0})
              </span>
              <strong className="tabular-nums">
                {formatDuration(analytics.patientAvgDurationSeconds, lang)}
              </strong>
            </div>
            <div className="admin-kpi-split-item">
              <span>
                {L('Other Visitors', 'অন্যান্য ভিজিটর')} ({analytics.guestVisits ?? 0})
              </span>
              <strong className="tabular-nums">
                {formatDuration(analytics.guestAvgDurationSeconds, lang)}
              </strong>
            </div>
          </div>
        </div>

        <div className="admin-kpi-card tone-berry">
          <span className="admin-kpi-label">
            {L('Website Appointments Booked', 'ওয়েবসাইট থেকে অ্যাপয়েন্টমেন্ট')}
          </span>
          <strong className="admin-kpi-value tabular-nums">
            {analytics.websiteAppointmentsTotal ?? 0}
          </strong>
          <div className="admin-kpi-split">
            <div className="admin-kpi-split-item">
              <span>{L('Today / Pending', 'আজ / পেন্ডিং')}</span>
              <strong className="tabular-nums">
                +{analytics.websiteAppointmentsToday ?? 0} / {analytics.websiteAppointmentsPending ?? 0}
              </strong>
            </div>
            <div className="admin-kpi-split-item">
              <span>{L('Confirmed', 'কনফার্মড')}</span>
              <strong className="tabular-nums">
                {analytics.websiteAppointmentsConfirmed ?? 0}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* Traffic Sources + Visitor Locations + Recent Visitor Sessions */}
      <div className="admin-analytics-grid">
        <div className="admin-panel-card">
          <div className="admin-panel-head">
            <div>
              <h3>{L('Where Visitors Came From', 'ভিজিটররা কোথা থেকে এসেছেন')}</h3>
              <p>
                {L(
                  'Traffic sources, referral channels, and visitor regions',
                  'ভিজিটরের উৎস, রেফারেল মাধ্যম এবং অবস্থানভিত্তিক তথ্য'
                )}
              </p>
            </div>
          </div>

          {trafficSources.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--slate-muted)', fontSize: 14 }}>
              {L(
                'No website visits recorded yet. Public visits will appear here automatically.',
                'এখনো কোনো ওয়েবসাইট ভিজিট রেকর্ড হয়নি। সাধারণ ভিজিটররা ওয়েবসাইট দেখলে এখানে স্বয়ংক্রিয়ভাবে দেখা যাবে।'
              )}
            </p>
          ) : (
            <div className="admin-source-list">
              {trafficSources.map((src) => (
                <div key={src.source} className="admin-source-item">
                  <div className="admin-source-row">
                    <span className="admin-source-name">{src.source}</span>
                    <span className="admin-source-meta tabular-nums">
                      {src.visits} {lang === 'bn' ? 'ভিজিট' : src.visits === 1 ? 'visit' : 'visits'} · {src.sharePct}% ·{' '}
                      {L('avg', 'গড়')} {formatDuration(src.avgDurationSeconds, lang)}
                    </span>
                  </div>
                  <div className="admin-source-bar-track">
                    <div
                      className="admin-source-bar-fill"
                      style={{ width: `${Math.max(6, src.sharePct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {topLocations.length > 0 && (
            <>
              <h4 className="admin-subsection-title">
                {L('Visitor Regions & Locations', 'ভিজিটরের অঞ্চল ও অবস্থান')}
              </h4>
              <div className="admin-source-list">
                {topLocations.map((loc) => (
                  <div key={loc.location} className="admin-source-item">
                    <div className="admin-source-row">
                      <span className="admin-source-name">{loc.location}</span>
                      <span className="admin-source-meta tabular-nums">
                        {loc.visits} {lang === 'bn' ? 'ভিজিট' : loc.visits === 1 ? 'visit' : 'visits'} · {loc.sharePct}% ·{' '}
                        {formatDuration(loc.avgDurationSeconds, lang)}
                      </span>
                    </div>
                    <div className="admin-source-bar-track">
                      <div
                        className="admin-source-bar-fill is-location"
                        style={{ width: `${Math.max(6, loc.sharePct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="admin-panel-card">
          <div className="admin-panel-head">
            <div>
              <h3>{L('Recent Visitor Activity', 'সাম্প্রতিক ভিজিটর কার্যক্রম')}</h3>
              <p>
                {L(
                  'Live breakdown of patient and guest sessions with time spent',
                  'নিবন্ধিত রোগী ও সাধারণ ভিজিটরদের সাম্প্রতিক ভিজিট ও অবস্থানের সময়'
                )}
              </p>
            </div>
          </div>

          {recentVisits.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--slate-muted)', fontSize: 14 }}>
              {L(
                'Waiting for website visitor sessions to be recorded.',
                'ওয়েবসাইট ভিজিটর সেশন এখনো রেকর্ড হয়নি।'
              )}
            </p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{L('Visitor', 'ভিজিটর')}</th>
                    <th>{L('Source & Location', 'উৎস ও অবস্থান')}</th>
                    <th>{L('Pages', 'পেজ')}</th>
                    <th>{L('Time Spent', 'সময়কাল')}</th>
                    <th>{L('Booking', 'বুকিং')}</th>
                  </tr>
                </thead>
                <tbody>
                  {recentVisits.map((visit) => (
                    <tr key={visit.id}>
                      <td>
                        <span
                          className={`admin-status-label ${
                            visit.visitorType === 'patient' ? 'is-patient' : 'is-visitor'
                          }`}
                        >
                          {visit.visitorType === 'patient'
                            ? visit.patientName || L('Registered Patient', 'নিবন্ধিত রোগী')
                            : L('Website Visitor', 'সাধারণ ভিজিটর')}
                        </span>
                        <div className="admin-table-sub">{visit.deviceType}</div>
                      </td>
                      <td>
                        <div>{visit.sourceLabel}</div>
                        <div className="admin-table-sub">{visit.locationHint}</div>
                      </td>
                      <td className="tabular-nums">
                        <div>{visit.pagesViewed}</div>
                        <div className="admin-table-sub">{visit.lastPath}</div>
                      </td>
                      <td className="tabular-nums">
                        <strong>{formatDuration(visit.durationSeconds, lang)}</strong>
                      </td>
                      <td>
                        <span
                          className={`admin-status-label ${
                            visit.bookedAppointment ? 'is-booked' : 'is-browsing'
                          }`}
                        >
                          {visit.bookedAppointment
                            ? L('Booked', 'বুক করেছেন')
                            : L('Browsing', 'ভিজিট')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* PRIORITY 2: Hospital Operations & Live Website Content */}
      <div className="admin-section-header" style={{ marginTop: 8 }}>
        <div>
          <p className="admin-section-kicker is-secondary">
            {L('Hospital Operations & Live Content', 'হাসপাতাল পরিচালনা ও প্রকাশিত কনটেন্ট')}
          </p>
          <h2 className="admin-section-title">
            {L('Doctor Chambers, Live Blogs & Recent Gallery', 'অ্যাক্টিভ ডাক্তার চেম্বার, লাইভ ব্লগ ও সাম্প্রতিক গ্যালারি')}
          </h2>
        </div>
      </div>

      <div className="admin-kpi-grid">
        {can('doctors.view') && (
          <Link to={`${ADMIN_BASE_PATH}/doctors`} className="admin-kpi-card tone-emerald">
            <span className="admin-kpi-label">{L('Active Doctor Chambers', 'অ্যাক্টিভ ডাক্তার চেম্বার')}</span>
            <strong className="admin-kpi-value tabular-nums">{stats.activeDoctors ?? 0}</strong>
            <span className="admin-kpi-sub tabular-nums">
              {lang === 'bn'
                ? `মোট ${stats.totalDoctors ?? 0} জন বিশেষজ্ঞ ডাক্তার`
                : `of ${stats.totalDoctors ?? 0} total specialists`}
            </span>
          </Link>
        )}

        {can('content.view') && (
          <Link to={`${ADMIN_BASE_PATH}/posts`} className="admin-kpi-card tone-blue">
            <span className="admin-kpi-label">{L('Live Blog & News', 'প্রকাশিত ব্লগ ও সংবাদ')}</span>
            <strong className="admin-kpi-value tabular-nums">{stats.liveBlogPosts ?? 0}</strong>
            <span className="admin-kpi-sub tabular-nums">
              {lang === 'bn'
                ? `মোট ${stats.totalBlogPosts ?? 0} টি আর্টিকেল`
                : `of ${stats.totalBlogPosts ?? 0} total articles`}
            </span>
          </Link>
        )}

        {canAny(['media.manage', 'content.view']) && (
          <Link to={`${ADMIN_BASE_PATH}/gallery`} className="admin-kpi-card tone-berry">
            <span className="admin-kpi-label">{L('Gallery & Posters', 'গ্যালারি ও পোস্টার')}</span>
            <strong className="admin-kpi-value tabular-nums">{stats.visibleGallery ?? 0}</strong>
            <span className="admin-kpi-sub tabular-nums">
              {lang === 'bn'
                ? `মোট ${stats.totalGallery ?? 0} টি মিডিয়া আইটেম`
                : `of ${stats.totalGallery ?? 0} visible media items`}
            </span>
          </Link>
        )}

        {can('patients.view') && (
          <Link to={`${ADMIN_BASE_PATH}/patients`} className="admin-kpi-card tone-amber">
            <span className="admin-kpi-label">{L('Online Registered Patients', 'অনলাইনে নিবন্ধিত রোগী')}</span>
            <strong className="admin-kpi-value tabular-nums">{stats.totalPatients ?? 0}</strong>
            <span className="admin-kpi-sub">
              {L('Registered via public website', 'ওয়েবসাইটের মাধ্যমে নিবন্ধিত')}
            </span>
          </Link>
        )}
      </div>

      {/* Live Blogs & Recently Added Gallery Preview */}
      {(can('content.view') || canAny(['media.manage', 'content.view'])) && (
        <div className="admin-content-grid">
          {can('content.view') && (
            <div className="admin-panel-card">
              <div className="admin-panel-head">
                <div>
                  <h3>{L('Recent Live Blogs', 'সাম্প্রতিক প্রকাশিত ব্লগ')}</h3>
                  <p>{L('Articles currently live on the public hospital website', 'ওয়েবসাইটে বর্তমানে প্রকাশিত সর্বশেষ ব্লগ পোস্ট')}</p>
                </div>
                <Link to={`${ADMIN_BASE_PATH}/posts`} className="btn btn-outline admin-btn-sm">
                  {L('Manage Blogs ↗', 'ব্লগ ম্যানেজ করুন ↗')}
                </Link>
              </div>

              {recentBlogPosts.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--slate-muted)', fontSize: 14 }}>
                  {L('No live blog posts published yet.', 'এখনো কোনো ব্লগ প্রকাশিত হয়নি।')}
                </p>
              ) : (
                <div className="admin-content-preview-list">
                  {recentBlogPosts.map((post) => (
                    <div key={post.id} className="admin-content-preview-row">
                      {post.image && (
                        <Img
                          sizes="160px"
                          src={post.image}
                          alt={post.title}
                          className="admin-content-thumb"
                        />
                      )}
                      <div className="admin-content-copy">
                        <strong>{post.title}</strong>
                        <span>
                          {post.category} · {post.date}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {canAny(['media.manage', 'content.view']) && (
            <div className="admin-panel-card">
              <div className="admin-panel-head">
                <div>
                  <h3>{L('Recently Added Gallery Posts', 'গ্যালারিতে নতুন যুক্ত পোস্ট')}</h3>
                  <p>{L('Latest visible photos and specialist posters on the site', 'ওয়েবসাইটের গ্যালারিতে প্রকাশিত সর্বশেষ ছবি ও পোস্টার')}</p>
                </div>
                <Link to={`${ADMIN_BASE_PATH}/gallery`} className="btn btn-outline admin-btn-sm">
                  {L('Manage Gallery ↗', 'গ্যালারি ম্যানেজ করুন ↗')}
                </Link>
              </div>

              {recentGalleryItems.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--slate-muted)', fontSize: 14 }}>
                  {L('No gallery items published yet.', 'এখনো কোনো গ্যালারি আইটেম যুক্ত করা হয়নি।')}
                </p>
              ) : (
                <div className="admin-content-preview-list">
                  {recentGalleryItems.map((item) => (
                    <div key={item.id} className="admin-content-preview-row">
                      {item.image && (
                        <Img
                          sizes="160px"
                          src={item.image}
                          alt={item.title}
                          className="admin-content-thumb"
                        />
                      )}
                      <div className="admin-content-copy">
                        <strong>{item.title}</strong>
                        <span>
                          {item.category} · {item.type === 'poster' ? L('Poster', 'পোস্টার') : L('Photo', 'ছবি')}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Recent Website Appointments */}
      {canSeeAppointments && (
        <div className="admin-panel-card">
          <div className="admin-panel-head">
            <div>
              <h3>{L('Recent Appointment Requests', 'সাম্প্রতিক অ্যাপয়েন্টমেন্ট তালিকা')}</h3>
              <p>
                {L(
                  'Latest patient bookings submitted through the website',
                  'ওয়েবসাইটের মাধ্যমে আসা সর্বশেষ অ্যাপয়েন্টমেন্ট অনুরোধসমূহ'
                )}
              </p>
            </div>
            <Link to={`${ADMIN_BASE_PATH}/appointments`} className="btn btn-outline admin-btn-sm">
              {L('Open Appointments List ↗', 'সম্পূর্ণ তালিকা দেখুন ↗')}
            </Link>
          </div>

          {recentAppointments.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--slate-muted)', fontSize: 14 }}>
              {L('No appointment requests recorded yet.', 'এখনো কোনো অ্যাপয়েন্টমেন্ট অনুরোধ জমা পড়েনি।')}
            </p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{L('Reference', 'রেফারেন্স')}</th>
                    <th>{L('Patient', 'রোগী')}</th>
                    <th>{L('Doctor / Department', 'ডাক্তার / ডিপার্টমেন্ট')}</th>
                    <th>{L('Preferred Date', 'পছন্দের তারিখ')}</th>
                    <th>{L('Status', 'অবস্থা')}</th>
                  </tr>
                </thead>
                <tbody>
                  {recentAppointments.map((appt) => (
                    <tr key={appt.reference}>
                      <td className="tabular-nums">
                        <strong>{appt.reference}</strong>
                      </td>
                      <td>
                        <div>{appt.patientName || '—'}</div>
                        <div className="admin-table-sub tabular-nums">{appt.patientPhone}</div>
                      </td>
                      <td>
                        <div>{appt.doctorName || L('General Desk', 'জেনারেল ডেস্ক')}</div>
                        <div className="admin-table-sub">{appt.specialty || appt.careMode}</div>
                      </td>
                      <td className="tabular-nums">
                        {appt.preferredDate} · {appt.preferredTime}
                      </td>
                      <td>
                        <span className={`admin-status-label ${getStatusClass(appt.status)}`}>
                          {localizeAppointmentStatus(appt.status, lang)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
