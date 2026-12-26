import { useLanguage } from '../context/LanguageContext.jsx';
import { FALLBACK_SITE_CONTENT, pickSiteText, useSiteContent } from '../context/SiteContentContext.jsx';
import { buildMapEmbedUrl } from '../utils/hospitalMap.js';

const DEFAULT_GOOGLE_MAPS_URL =
  'https://www.google.com/maps/search/?api=1&query=Royal+Ultrasound+%26+Hospital+Taherpur+Bagmara+Rajshahi+Bangladesh';

function getSafeExternalUrl(url, fallback) {
  if (typeof url !== 'string') return fallback;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' ? parsed.toString() : fallback;
  } catch {
    return fallback;
  }
}

export default function HospitalLocationCard({ className = '' }) {
  const { lang, L: t } = useLanguage();
  const { content } = useSiteContent();

  const fallbackLoc = FALLBACK_SITE_CONTENT.home.locationBand;
  const loc = content?.home?.locationBand || fallbackLoc;

  const phoneAppointments = content?.contactPage?.phoneAppointments || '+880 1780-800071';
  const telHref = `tel:${String(phoneAppointments).replace(/[^+\d]/g, '')}`;
  const eyebrowText = pickSiteText(lang, loc.eyebrow, loc.eyebrowBn, fallbackLoc.eyebrow);
  const hospitalTitle = pickSiteText(
    lang,
    loc.hospitalName,
    loc.hospitalNameBn,
    fallbackLoc.hospitalName
  );
  const addressText = pickSiteText(
    lang,
    loc.mapCardAddress || loc.description,
    loc.mapCardAddressBn || loc.descriptionBn,
    fallbackLoc.mapCardAddress
  );
  const hoursStatus = pickSiteText(
    lang,
    loc.hoursStatus,
    loc.hoursStatusBn,
    fallbackLoc.hoursStatus
  );
  const googleMapsUrl = getSafeExternalUrl(loc.googleMapsUrl, DEFAULT_GOOGLE_MAPS_URL);

  return (
    <div className={`hospital-location-card ${className}`.trim()}>
      {/* Left: the hospital's own listing on Google Maps */}
      <div className="hospital-location-map-pane">
        <iframe
          className="hospital-location-map"
          src={buildMapEmbedUrl(loc, lang)}
          title={t('Royal Ultrasound & Hospital on Google Maps', 'Google Map-এ রয়্যাল আল্ট্রাসাউন্ড এন্ড হসপিটাল')}
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>

      {/* Right Brand Location Info Pane */}
      <div className="hospital-location-info-pane">
        <div className="hospital-location-eyebrow">
          <span className="hospital-location-eyebrow-rule" aria-hidden="true" />
          <span>{eyebrowText}</span>
        </div>

        <h2 className="hospital-location-title">{hospitalTitle}</h2>

        <p className="hospital-location-address">{addressText}</p>

        <div className="hospital-location-meta">
          <div className="hospital-location-status">
            <span className="hospital-location-live-dot" aria-hidden="true" />
            <span>{hoursStatus}</span>
          </div>

          <div className="hospital-location-phone-row">
            <span className="hospital-location-phone-label">
              {t('Appointments', 'অ্যাপয়েন্টমেন্ট')}
            </span>{' '}
            <a href={telHref} className="hospital-location-phone-link tabular-nums">
              {phoneAppointments}
            </a>
          </div>
        </div>

        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="hospital-location-gmap-btn"
        >
          <span className="hospital-location-gmap-badge" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M12 2C8.13 2 5 5.13 5 9c0 2.13.95 4.04 2.45 5.33L12 21.5l4.55-7.17A6.98 6.98 0 0 0 19 9c0-3.87-3.13-7-7-7z" fill="#EA4335" />
              <path d="M12 2v7l4.55 5.33A6.98 6.98 0 0 0 19 9c0-3.87-3.13-7-7-7z" fill="#4285F4" />
              <path d="M7.45 14.33L12 21.5l4.55-7.17L12 9l-4.55 5.33z" fill="#34A853" />
              <path d="M5 9c0 2.13.95 4.04 2.45 5.33L12 9H5z" fill="#FBBC05" />
              <circle cx="12" cy="9" r="2.7" fill="#ffffff" />
            </svg>
          </span>
          <span className="hospital-location-gmap-label">
            {t('View on Google Map', 'Google Map-এ দেখুন')}
          </span>
          <span className="hospital-location-gmap-arrow" aria-hidden="true">↗</span>
          <span className="hospital-location-gmap-corner" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
