import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import {
  WEEK_DAYS,
  DAY_FULL_NAMES,
  normalizeChamberDays,
  getDoctorInitials, isOnLeave } from '../utils/doctorSchedule.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import { useSiteContent, pickSiteText } from '../context/SiteContentContext.jsx';
import {
  formatChamberHours,
  formatChamberSummaryLocalized,
  localizeDay,
  localizeSpecialtyName,
} from '../utils/i18n.js';
import LeaveNotice from '../components/LeaveNotice.jsx';
import Img from '../components/Img.jsx';

export default function DoctorProfilePage() {
  const { slug } = useParams();
  const { lang, L } = useLanguage();
  const { content } = useSiteContent();
  const [doctor, setDoctor] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setDoctor(null);
    setError('');
    api
      .getDoctor(slug)
      .then((data) => active && setDoctor(data))
      .catch((err) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [slug]);

  if (error) {
    return (
      <section className="section-pad">
        <div className="container card">
          <h2>{L('Doctor not found', 'ডাক্তারের তথ্য পাওয়া যায়নি')}</h2>
          <Link to="/doctors" className="btn btn-outline" style={{ width: 'fit-content' }}>
            {L('Back to Find a Doctor', 'ডাক্তার খুঁজুন পেজে ফিরে যান')}
          </Link>
        </div>
      </section>
    );
  }

  if (!doctor) {
    return (
      <section className="section-pad page-loading">
        <div className="container">{L('Loading doctor profile...', 'ডাক্তারের প্রোফাইল লোড হচ্ছে...')}</div>
      </section>
    );
  }

  const activeDays = normalizeChamberDays(doctor.chamberDays);
  const activeSet = new Set(activeDays);
  const chamberSummary = formatChamberSummaryLocalized(activeDays, lang);
  const chamberHours = formatChamberHours(doctor, lang);
  const initials = getDoctorInitials(doctor.name);
  const phone = content.contactPage?.phoneAppointments || '+880 1780-800071';
  const telHref = `tel:${phone.replace(/[^+\d]/g, '') || '+8801780800071'}`;
  const displayName = lang === 'bn' && doctor.nameBn ? doctor.nameBn : doctor.name;
  const displayRole = lang === 'bn' && doctor.roleBn ? doctor.roleBn : L(doctor.role, 'বিশেষজ্ঞ চিকিৎসক');
  const displaySpecialty =
    lang === 'bn' && doctor.specialtyBn
      ? doctor.specialtyBn
      : localizeSpecialtyName(doctor.specialty, lang);
  const displayQualifications =
    lang === 'bn' && doctor.qualificationsBn ? doctor.qualificationsBn : doctor.qualifications;
  const displayBio = lang === 'bn' && doctor.bioBn ? doctor.bioBn : doctor.bio;
  const displayNotice = pickSiteText(
    lang,
    doctor.scheduleNotice,
    doctor.scheduleNoticeBn,
    lang === 'bn'
      ? `রওনা দেওয়ার আগে সিরিয়াল ও চেম্বারের সময় নিশ্চিত করতে ${phone} নম্বরে কল করুন।`
      : `Call ${phone} to confirm serial time before travel.`
  );

  return (
    <section className="section-pad-tight">
      <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
        <Link to="/doctors" className="text-action-link" style={{ fontSize: 14.5, color: 'var(--slate-muted)', width: 'fit-content' }}>
          {L('← Back to all doctors', '← সব ডাক্তারের তালিকায় ফিরুন')}
        </Link>

        <div
          className="card doctor-profile-grid"
          style={{ padding: 28 }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="doctor-portrait" style={{ width: 188, height: 226 }}>
              {doctor.portrait ? (
                <Img priority src={doctor.portrait} alt={displayName} />
              ) : (
                <div className="doctor-monogram" aria-hidden="true">
                  <span className="doctor-monogram-initials" style={{ fontSize: 32 }}>{initials}</span>
                  <span className="doctor-monogram-tag">{L('Royal Specialist', 'বিশেষজ্ঞ চিকিৎসক')}</span>
                </div>
              )}
            </div>
            <p className="eyebrow">{displayRole}</p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h1 style={{ margin: 0, fontSize: 'clamp(1.75rem, 2.8vw, 2.35rem)', lineHeight: 1.16 }}>
              {displayName}
            </h1>
            <p style={{ margin: 0, fontSize: 17.5, color: 'var(--berry)', fontWeight: 600 }}>
              {displaySpecialty}
            </p>
            <p style={{ margin: 0, fontSize: 15, color: 'var(--navy)' }}>
              <strong>{L('Qualifications:', 'ডিগ্রি ও যোগ্যতা:')}</strong> {displayQualifications}
            </p>
            <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.65, color: 'var(--slate-muted)' }}>
              {displayBio}
            </p>

            <div className="doctor-chamber-box" style={{ maxWidth: 480, marginTop: 4 }}>
              <div className="doctor-chamber-head">
                <span className="doctor-chamber-label">
                  <span>
                    {L("Doctor's Chamber Time", 'ডাক্তারের চেম্বারের সময়')}: {chamberSummary}
                  </span>
                </span>
                {chamberHours && (
                  <span className="doctor-chamber-hours tabular-nums" style={{ whiteSpace: 'pre-line' }}>{chamberHours}</span>
                )}
              </div>
              <div className="doctor-week-grid" role="list" aria-label={L('Weekly chamber schedule', 'সাপ্তাহিক চেম্বারের সময়সূচি')}>
                {WEEK_DAYS.map((day) => {
                  const isOpen = activeSet.has(day);
                  return (
                    <span
                      key={day}
                      role="listitem"
                      aria-label={`${DAY_FULL_NAMES[day]}: ${isOpen ? L('Available', 'অ্যাভেলেবেল') : L('No chamber', 'চেম্বার বন্ধ')}`}
                      className={`doctor-day-cell ${isOpen ? 'is-open' : 'is-off'}`}
                    >
                      {localizeDay(day, lang)}
                    </span>
                  );
                })}
              </div>
              <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--slate-muted)' }}>
                {displayNotice}
              </p>
            </div>

            <LeaveNotice doctor={doctor} />

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 6 }}>
              {!isOnLeave(doctor) && (
                <Link
                  to={`/appointments?doctor=${encodeURIComponent(doctor.slug)}`}
                  className="btn btn-primary"
                >
                  <span>{L('Book an Appointment', 'অ্যাপয়েন্টমেন্ট নিন')}</span>
                  <span className="btn-arrow" aria-hidden="true">↗</span>
                </Link>
              )}
              <a href={telHref} className="btn btn-outline tabular-nums">
                <span>{L(`Call ${phone}`, `কল করুন ${phone}`)}</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
