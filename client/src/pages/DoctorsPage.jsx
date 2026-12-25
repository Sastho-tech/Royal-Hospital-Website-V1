import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import DoctorCard from '../components/DoctorCard.jsx';
import Reveal from '../components/Reveal.jsx';
import { useDebounced } from '../hooks/useDebounced.js';
import { WEEK_DAYS, DAY_FULL_NAMES } from '../utils/doctorSchedule.js';
import { pickSiteText, useSiteContent } from '../context/SiteContentContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { localizeDay } from '../utils/i18n.js';

const FILTER_CHIPS = [
  { key: 'All doctors', bn: 'সব ডাক্তার' },
  { key: 'Women’s health', bn: 'গাইনি ও নারী স্বাস্থ্য' },
  { key: 'Child health', bn: 'শিশু স্বাস্থ্য' },
  { key: 'Medicine', bn: 'মেডিসিন' },
  { key: 'ENT', bn: 'নাক, কান ও গলা (ENT)' },
  { key: 'Surgery', bn: 'সার্জারি' },
  { key: 'Skin & VD', bn: 'চর্ম ও যৌন রোগ' },
  { key: 'Orthopaedics', bn: 'অর্থোপেডিকস' },
  { key: 'Neuromedicine', bn: 'নিউরোমেডিসিন' },
  { key: 'Heart care', bn: 'হৃদরোগ' },
  { key: 'Diabetes', bn: 'ডায়াবেটিস' },
];

const DAY_FULL_BN = {
  Sat: 'শনিবার',
  Sun: 'রবিবার',
  Mon: 'সোমবার',
  Tue: 'মঙ্গলবার',
  Wed: 'বুধবার',
  Thu: 'বৃহস্পতিবার',
  Fri: 'শুক্রবার',
};

export default function DoctorsPage() {
  const { content } = useSiteContent();
  const { lang, L } = useLanguage();
  const doctorsCopy = content.doctorsPage;
  const phoneAppointments = content?.contactPage?.phoneAppointments || '+880 1780-800071';
  const telHref = `tel:${String(phoneAppointments).replace(/[^+\d]/g, '')}`;
  const [searchParams, setSearchParams] = useSearchParams();
  // The address holds the filters, so links and the Back button always match the list
  const selectedChip = searchParams.get('specialty') || 'All doctors';
  const selectedDay = searchParams.get('day') || 'All';
  const [search, setSearch] = useState('');
  const searchQuery = useDebounced(search.trim());
  const [sortBy, setSortBy] = useState('directory');
  const [results, setResults] = useState([]);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = {};
    if (searchQuery) params.search = searchQuery;
    if (selectedChip !== 'All doctors') params.specialty = selectedChip;
    if (selectedDay !== 'All') params.day = selectedDay;

    api
      .getDoctors(params)
      .then((data) => {
        if (!active) return;
        setResults(data.doctors);
        setFailed(false);
      })
      .catch(() => active && setFailed(true))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [searchQuery, selectedChip, selectedDay]);

  const doctors =
    sortBy === 'name' ? [...results].sort((a, b) => a.name.localeCompare(b.name)) : results;

  const handleChipClick = (chipKey) => {
    const next = new URLSearchParams(searchParams);
    if (chipKey === 'All doctors') {
      next.delete('specialty');
    } else {
      next.set('specialty', chipKey);
    }
    setSearchParams(next, { replace: true });
  };

  const handleDayClick = (day) => {
    const next = new URLSearchParams(searchParams);
    if (day === 'All') {
      next.delete('day');
    } else {
      next.set('day', day);
    }
    setSearchParams(next, { replace: true });
  };

  const hasActiveFilters =
    search.trim() !== '' || selectedChip !== 'All doctors' || selectedDay !== 'All';

  const handleResetFilters = () => {
    setSearch('');
    setSortBy('directory');
    setSearchParams({}, { replace: true });
  };

  const selectedChipObj = FILTER_CHIPS.find((c) => c.key === selectedChip);
  const selectedChipLabel = selectedChipObj ? L(selectedChipObj.key, selectedChipObj.bn) : selectedChip;

  return (
    <div>
      {/* Compact Architectural Header */}
      <section className="page-hero doctors-hero">
        <div className="ambient-mesh" aria-hidden="true">
          <div className="ambient-orb ambient-orb-1" />
          <div className="ambient-orb ambient-orb-2" />
        </div>
        <div className="container doctors-hero-inner">
          <div className="doctors-hero-copy">
            <div className="eyebrow-row">
              <span className="eyebrow-rule" />
              <p className="eyebrow">
                {pickSiteText(lang, doctorsCopy.heroEyebrow, doctorsCopy.heroEyebrowBn)}
              </p>
            </div>
            <h1 className="page-hero-title doctors-hero-title">
              {pickSiteText(lang, doctorsCopy.heroTitle, doctorsCopy.heroTitleBn)}
            </h1>
            <p className="section-lead doctors-hero-lead">
              {pickSiteText(lang, doctorsCopy.heroDescription, doctorsCopy.heroDescriptionBn)}
            </p>
          </div>

          <div className="doctors-hero-aside">
            <div className="doctors-hero-stats">
              <div className="doctors-stat">
                <strong className="tabular-nums">{L('15', '১৫+')}</strong>
                <span>{L('Specialists', 'বিশেষজ্ঞ চিকিৎসক')}</span>
              </div>
              <span className="doctors-stat-divider" aria-hidden="true" />
              <div className="doctors-stat">
                <strong className="tabular-nums">{L('10', '১০+')}</strong>
                <span>{L('Departments', 'ডিপার্টমেন্টসমূহ')}</span>
              </div>
              <span className="doctors-stat-divider" aria-hidden="true" />
              <div className="doctors-stat">
                <strong className="tabular-nums">{L('7 Days', '৭ দিন')}</strong>
                <span>{L('Weekly Chambers', 'সাপ্তাহিক চেম্বার')}</span>
              </div>
            </div>
            <a href={telHref} className="doctors-desk-link tabular-nums">
              <span>{L('Need help choosing? Desk:', 'সঠিক ডাক্তার বেছে নিতে সাহায্য দরকার?')}</span>
              <strong>{phoneAppointments}</strong>
            </a>
          </div>
        </div>
      </section>

      {/* Elevated Search & Filter Command Dock */}
      <section className="doctors-search-section">
        <div className="container">
          <div className="doctor-search-dock">
            <div className="doctor-dock-top">
              <div className="doctor-search-field">
                <label htmlFor="doctor-search" className="sr-only">
                  {L(
                    'Search by doctor name, specialty, or qualification',
                    'ডাক্তারের নাম, ডিপার্টমেন্ট বা ডিগ্রি দিয়ে খুঁজুন'
                  )}
                </label>
                <span className="doctor-search-icon" aria-hidden="true">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                </span>
                <input
                  id="doctor-search"
                  type="text"
                  className="doctor-search-input"
                  placeholder={L(
                    'Search doctor name, specialty, or qualification (e.g. Harun, ENT, FCPS)',
                    'ডাক্তারের নাম, ডিপার্টমেন্ট বা ডিগ্রি লিখুন (যেমন: হারুন, ENT, FCPS)'
                  )}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                  <button
                    type="button"
                    className="doctor-search-clear"
                    onClick={() => setSearch('')}
                    aria-label={L('Clear search query', 'সার্চ মুছুন')}
                  >
                    ×
                  </button>
                )}
              </div>

              <div className="doctor-day-filter" role="group" aria-label={L('Filter by chamber day', 'চেম্বারের দিন অনুযায়ী ফিল্টার করুন')}>
                <span className="doctor-day-filter-label">{L('Chamber day', 'চেম্বারের দিন')}</span>
                <div className="doctor-day-rail">
                  <button
                    type="button"
                    className={`doctor-day-btn ${selectedDay === 'All' ? 'active' : ''}`}
                    onClick={() => handleDayClick('All')}
                  >
                    {L('Any', 'সব দিন')}
                  </button>
                  {WEEK_DAYS.map((day) => (
                    <button
                      key={day}
                      type="button"
                      title={L(
                        `Show doctors holding chamber on ${DAY_FULL_NAMES[day]}`,
                        `${DAY_FULL_BN[day]} অ্যাভেলেবেল ডাক্তার দেখুন`
                      )}
                      className={`doctor-day-btn ${selectedDay === day ? 'active' : ''}`}
                      onClick={() => handleDayClick(day)}
                    >
                      {localizeDay(day, lang)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="doctor-sort-wrap">
                <label htmlFor="doctor-sort" className="sr-only">
                  {L('Sort doctors', 'ডাক্তার সাজান')}
                </label>
                <select
                  id="doctor-sort"
                  className="doctor-sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                >
                  <option value="directory">{L('Sort: Directory order', 'সাজান: নির্ধারিত ক্রম')}</option>
                  <option value="name">{L('Sort: Name (A–Z)', 'সাজান: নাম (A–Z)')}</option>
                </select>
              </div>
            </div>

            <div className="doctor-dock-specialties" role="group" aria-label={L('Select Your Department', 'আপনার ডিপার্টমেন্ট নির্বাচন করুন')}>
              {FILTER_CHIPS.map((chip) => {
                const active = selectedChip === chip.key;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    className={`specialty-filter-btn ${active ? 'active' : ''}`}
                    onClick={() => handleChipClick(chip.key)}
                  >
                    {L(chip.key, chip.bn)}
                  </button>
                );
              })}
            </div>

            <div className="doctor-dock-status">
              <div className="doctor-dock-count tabular-nums">
                {loading ? (
                  L('Loading specialists...', 'বিশেষজ্ঞ চিকিৎসকদের তালিকা লোড হচ্ছে...')
                ) : lang === 'bn' ? (
                  <>
                    মোট <strong>{doctors.length}</strong> জন বিশেষজ্ঞ চিকিৎসক দেখানো হচ্ছে
                    {selectedChip !== 'All doctors' ? ` · ${selectedChipLabel}` : ''}
                    {selectedDay !== 'All' ? ` · ${DAY_FULL_BN[selectedDay]} চেম্বার` : ''}
                  </>
                ) : (
                  <>
                    Showing <strong>{doctors.length}</strong> specialist
                    {doctors.length === 1 ? '' : 's'}
                    {selectedChip !== 'All doctors' ? ` in ${selectedChip}` : ''}
                    {selectedDay !== 'All' ? ` · ${DAY_FULL_NAMES[selectedDay]} chambers` : ''}
                  </>
                )}
              </div>

              <div className="doctor-dock-actions">
                {hasActiveFilters && (
                  <button
                    type="button"
                    className="doctor-reset-btn"
                    onClick={handleResetFilters}
                  >
                    {L('Reset filters', 'ফিল্টার রিসেট করুন')}
                  </button>
                )}
                <span className="doctor-dock-hint">
                  {L(
                    'Each card displays weekly chamber days & visiting hours',
                    'প্রতিটি কার্ডে ডাক্তারের চেম্বারের সময় ও সাপ্তাহিক দিন দেওয়া আছে'
                  )}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Doctor Grid */}
      <section className="doctors-grid-section">
        <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {failed && !loading ? (
            <div className="card doctors-empty-card" role="alert">
              {L(
                `The doctor list could not be loaded. Please check your connection or call ${phoneAppointments}.`,
                `ডাক্তারের তালিকা লোড করা যায়নি। ইন্টারনেট সংযোগ দেখুন অথবা ${phoneAppointments} নম্বরে কল করুন।`
              )}
            </div>
          ) : doctors.length === 0 && loading ? (
            <div className="page-loading" />
          ) : doctors.length === 0 ? (
            <div className="card doctors-empty-card">
              <div>
                <h2 style={{ margin: '0 0 6px', fontSize: 20, color: 'var(--navy-deep)' }}>
                  {L('No specialists matched your filters', 'বর্তমানে কোনো অ্যাভেলেবেল ডাক্তার পাওয়া যায়নি')}
                </h2>
                <p style={{ margin: 0, fontSize: 15, color: 'var(--slate-muted)' }}>
                  {L(
                    'Try selecting another chamber day, clearing your search text, or viewing all doctors.',
                    'অন্য কোনো চেম্বারের দিন নির্বাচন করুন, সার্চ টেক্সট মুছুন অথবা সব ডাক্তার দেখুন।'
                  )}
                </p>
              </div>
              <button type="button" className="btn btn-primary" onClick={handleResetFilters}>
                <span>{L('Reset all filters', 'সব ফিল্টার রিসেট করুন')}</span>
              </button>
            </div>
          ) : (
            <div className="grid-3 doctors-grid">
              {doctors.map((doctor, index) => (
                <Reveal key={doctor.id} delay={(index % 3) * 55}>
                  <DoctorCard doctor={doctor} />
                </Reveal>
              ))}
            </div>
          )}

          <div className="notice-box doctors-travel-notice">
            <strong style={{ fontSize: 14.5, color: 'var(--navy-deep)' }}>
              {pickSiteText(lang, doctorsCopy.travelNoticeTitle, doctorsCopy.travelNoticeTitleBn)}
            </strong>
            <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.6, color: 'var(--slate-muted)' }}>
              {pickSiteText(
                lang,
                doctorsCopy.travelNoticeDescription,
                doctorsCopy.travelNoticeDescriptionBn
              )}
            </p>
          </div>
        </div>
      </section>

      {/* Deep Sapphire CTA Band */}
      <section className="dark-band section-pad-tight">
        <div className="dark-band-glow" aria-hidden="true">
          <div className="dark-band-orb-1" />
          <div className="dark-band-orb-2" />
        </div>
        <div
          className="container"
          style={{
            position: 'relative',
            zIndex: 1,
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 24,
          }}
        >
          <div>
            <h2 style={{ margin: '0 0 6px', fontSize: 30, color: '#ffffff' }}>
              {pickSiteText(lang, doctorsCopy.ctaTitle, doctorsCopy.ctaTitleBn)}
            </h2>
            <p style={{ margin: 0, fontSize: 15.5, color: 'var(--ice-text)' }}>
              {pickSiteText(lang, doctorsCopy.ctaDescription, doctorsCopy.ctaDescriptionBn)}
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center' }}>
            <span className="cta-glow-wrap">
              <Link to="/appointments" className="cta-glow-btn cta-glow-btn-lg">
                <span>{L('Book an Appointment', 'অ্যাপয়েন্টমেন্ট নিন')}</span>
                <span className="btn-arrow" aria-hidden="true">↗</span>
              </Link>
            </span>
            <a href={telHref} className="btn btn-ghost-dark tabular-nums">
              <span>{L(`Call ${phoneAppointments}`, `কল করুন ${phoneAppointments}`)}</span>
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
