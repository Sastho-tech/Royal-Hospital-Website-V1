import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../context/LanguageContext.jsx';
import { FALLBACK_SITE_CONTENT, pickSiteText, useSiteContent } from '../context/SiteContentContext.jsx';

const DEFAULT_COORDS = [24.5969, 88.8311]; // Taherpur Municipality, Bagmara, Rajshahi
const DEFAULT_ZOOM = 15;

const DEFAULT_GOOGLE_MAPS_URL =
  'https://www.google.com/maps/search/?api=1&query=Royal+Ultrasound+%26+Hospital+Taherpur+Bagmara+Rajshahi+Bangladesh';

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSafeExternalUrl(url, fallback) {
  if (typeof url !== 'string') return fallback;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' ? parsed.toString() : fallback;
  } catch {
    return fallback;
  }
}

function buildHospitalMarkerHtml(label) {
  const safeLabel = escapeHtml(label);
  return `
    <div class="royal-map-marker">
      <div class="royal-map-pill">
        <span class="royal-map-pill-icon" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <rect x="4" y="4" width="16" height="16" rx="2.5" fill="#0079b8" />
            <rect x="9" y="15" width="6" height="5" rx="0.8" fill="#ffffff" />
            <rect x="10.8" y="6.2" width="2.4" height="6.2" rx="0.6" fill="#d81b60" />
            <rect x="8.9" y="8.1" width="6.2" height="2.4" rx="0.6" fill="#d81b60" />
            <rect x="6.2" y="11.8" width="2.2" height="2.2" rx="0.4" fill="#d7eaf6" />
            <rect x="15.6" y="11.8" width="2.2" height="2.2" rx="0.4" fill="#d7eaf6" />
          </svg>
        </span>
        <span class="royal-map-pill-text">${safeLabel}</span>
        <span class="royal-map-pill-diamond" aria-hidden="true"></span>
      </div>
      <div class="royal-map-pin" aria-hidden="true">
        <svg width="36" height="44" viewBox="0 0 36 44" fill="none">
          <path d="M18 2C9.716 2 3 8.716 3 17C3 27.6 18 42 18 42C18 42 33 27.6 33 17C33 8.716 26.284 2 18 2Z" fill="#0079b8" stroke="#ffffff" stroke-width="2.6"/>
          <circle cx="18" cy="16.5" r="7.5" fill="#9e1b63" stroke="#ffffff" stroke-width="2.2"/>
          <circle cx="18" cy="16.5" r="2.6" fill="#ffffff"/>
        </svg>
        <span class="royal-map-pin-pulse"></span>
      </div>
    </div>
  `;
}

export default function HospitalLocationCard({ className = '' }) {
  const { lang, L: t } = useLanguage();
  const { content } = useSiteContent();
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);
  const leafletRef = useRef(null);
  const [mapReady, setMapReady] = useState(false);

  const fallbackLoc = FALLBACK_SITE_CONTENT.home.locationBand;
  const loc = content?.home?.locationBand || fallbackLoc;

  const lat = Number.isFinite(Number(loc.latitude)) ? Number(loc.latitude) : DEFAULT_COORDS[0];
  const lng = Number.isFinite(Number(loc.longitude)) ? Number(loc.longitude) : DEFAULT_COORDS[1];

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

  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return undefined;
    let removed = false;

    const createMap = async () => {
      const { default: L } = await import('../utils/hospitalMap.js');
      if (removed || mapInstanceRef.current) return;
      leafletRef.current = L;
      const map = L.map(container, {
        center: [lat, lng],
        zoom: DEFAULT_ZOOM,
        zoomControl: false,
        scrollWheelZoom: false,
        attributionControl: true,
      });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: 'Map data © OpenStreetMap',
      }).addTo(map);
      mapInstanceRef.current = map;
      setMapReady(true);
    };

    // The map is far down most pages: download it only when a visitor gets close
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        createMap().catch(() => {}); // The address and the Google Maps link still work
      },
      { rootMargin: '400px' }
    );
    observer.observe(container);

    return () => {
      removed = true;
      observer.disconnect();
      mapInstanceRef.current?.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
      setMapReady(false);
    };
  }, []);

  // Keep the marker's label and position in step with website edits and the language
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapInstanceRef.current;
    if (!mapReady || !map) return;
    if (!markerRef.current) markerRef.current = L.marker([lat, lng], { interactive: true });
    markerRef.current.setLatLng([lat, lng]).setIcon(
      L.divIcon({
        className: 'royal-map-divicon',
        html: buildHospitalMarkerHtml(hospitalTitle),
        iconSize: [270, 108],
        iconAnchor: [135, 102],
      })
    );
    markerRef.current.addTo(map);
    map.setView([lat, lng], DEFAULT_ZOOM, { animate: false });
  }, [mapReady, hospitalTitle, lat, lng]);

  const handleZoomIn = () => {
    mapInstanceRef.current?.zoomIn();
  };

  const handleZoomOut = () => {
    mapInstanceRef.current?.zoomOut();
  };

  const handleRecenter = () => {
    mapInstanceRef.current?.setView([lat, lng], DEFAULT_ZOOM, { animate: true });
  };

  return (
    <div className={`hospital-location-card ${className}`.trim()}>
      {/* Left Interactive Leaflet Map Pane */}
      <div className="hospital-location-map-pane">
        <div
          ref={mapContainerRef}
          className="hospital-location-leaflet"
          role="region"
          aria-label={t(
            'Interactive map showing Royal Ultrasound & Hospital in Taherpur, Bagmara, Rajshahi',
            'রয়্যাল আল্ট্রাসাউন্ড এন্ড হসপিটাল, তাহেরপুর, বাগমারা, রাজশাহী-র ম্যাপ'
          )}
        />

        {/* Bottom-left Floating Zoom & Recenter Pill Controls */}
        <div
          className="hospital-map-controls"
          role="group"
          aria-label={t('Map zoom and recenter controls', 'ম্যাপ জুম ও রিসেন্টার কন্ট্রোল')}
        >
          <button
            type="button"
            className="hospital-map-ctrl-btn"
            onClick={handleZoomIn}
            aria-label={t('Zoom in', 'জুম ইন')}
            title={t('Zoom in', 'জুম ইন')}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </button>
          <span className="hospital-map-ctrl-sep" aria-hidden="true" />
          <button
            type="button"
            className="hospital-map-ctrl-btn"
            onClick={handleZoomOut}
            aria-label={t('Zoom out', 'জুম আউট')}
            title={t('Zoom out', 'জুম আউট')}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round">
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </button>
          <span className="hospital-map-ctrl-sep" aria-hidden="true" />
          <button
            type="button"
            className="hospital-map-ctrl-btn"
            onClick={handleRecenter}
            aria-label={t('Center map on hospital', 'হাসপাতালের অবস্থানে ম্যাপ রিসেন্টার করুন')}
            title={t('Center map on hospital', 'হাসপাতালের অবস্থানে ম্যাপ রিসেন্টার করুন')}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3.2" />
              <line x1="12" y1="2.5" x2="12" y2="6" />
              <line x1="12" y1="18" x2="12" y2="21.5" />
              <line x1="2.5" y1="12" x2="6" y2="12" />
              <line x1="18" y1="12" x2="21.5" y2="12" />
            </svg>
          </button>
        </div>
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
