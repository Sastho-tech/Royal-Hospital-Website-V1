import { Link } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext.jsx';
import { getDoctorInitials, isOnLeave, normalizeChamberDays } from '../utils/doctorSchedule.js';
import { formatChamberHours, formatChamberSummaryLocalized, localizeDoctorStatus, localizeSpecialtyName } from '../utils/i18n.js';
import Img from './Img.jsx';

export default function DoctorCard({ doctor }) {
  const { lang, L } = useLanguage();
  const activeDays = normalizeChamberDays(doctor.chamberDays);
  const chamberSummary = formatChamberSummaryLocalized(activeDays, lang);
  const chamberHours = formatChamberHours(doctor, lang);
  const initials = getDoctorInitials(doctor.name);
  const displayName =
    lang === 'bn' && typeof doctor.nameBn === 'string' && doctor.nameBn.trim()
      ? doctor.nameBn.trim()
      : doctor.name;
  const specialtyLabel =
    lang === 'bn' && typeof doctor.specialtyBn === 'string' && doctor.specialtyBn.trim()
      ? doctor.specialtyBn.trim()
      : localizeSpecialtyName(doctor.specialty, lang);

  return (
    <article className="doctor-card">
      {/* Top Studio Portrait Showcase */}
      <div className="doctor-card-stage">
        <Link
          to={`/doctors/${doctor.slug}`}
          className="doctor-portrait"
          aria-label={L(`View profile of ${displayName}`, `${displayName}-এর বিস্তারিত দেখুন`)}
        >
          {doctor.portrait ? (
            <Img src={doctor.portrait} alt={displayName} />
          ) : (
            <div className="doctor-monogram" aria-hidden="true">
              <span className="doctor-monogram-initials">{initials}</span>
              <span className="doctor-monogram-tag">
                {L('Royal Specialist', 'বিশেষজ্ঞ চিকিৎসক')}
              </span>
            </div>
          )}
        </Link>
      </div>

      {/* Card Body: Identity, Split Chamber Schedule & Actions */}
      <div className="doctor-card-body">
        <div className="doctor-identity">
          <h3 className="doctor-name">
            <Link to={`/doctors/${doctor.slug}`}>{displayName}</Link>
          </h3>
          <span className="doctor-specialty-tag">
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3" />
              <path d="M8 15v1a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6v-4" />
              <circle cx="20" cy="10" r="2" />
            </svg>
            <span>{specialtyLabel}</span>
          </span>
        </div>

        {/* Middle Row: Split Chamber Schedule Strip */}
        <div
          className="doctor-schedule-panel"
          aria-label={`${L("Doctor's Chamber Time", 'ডাক্তারের চেম্বারের সময়')}: ${chamberSummary}${chamberHours ? `, ${chamberHours}` : ''}`}
        >
          <div className="doctor-schedule-label">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            <span>{L('Chamber Time', 'চেম্বারের সময়')}</span>
          </div>

          <div className="doctor-schedule-details">
            <div className="doctor-schedule-row">
              <svg
                width="13.5"
                height="13.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
              <span>{chamberSummary}</span>
            </div>
            <div className="doctor-schedule-row">
              <svg
                width="13.5"
                height="13.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
              <span className="tabular-nums">
                {chamberHours || L('Call to confirm the time', 'সময় জানতে কল করুন')}
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Row: Side-by-Side View Details & Book Appointment Buttons */}
        <div className="doctor-card-actions">
          <Link to={`/doctors/${doctor.slug}`} className="doctor-btn-details">
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
            <span>{L('View Details', 'বিস্তারিত দেখুন')}</span>
          </Link>

          {isOnLeave(doctor) ? (
            <span className="doctor-btn-leave">{localizeDoctorStatus('On Leave', lang)}</span>
          ) : (
            <Link
              to={`/appointments?doctor=${encodeURIComponent(doctor.slug)}`}
              className="doctor-btn-book"
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
              <span>{L('Book an Appointment', 'অ্যাপয়েন্টমেন্ট নিন')}</span>
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
