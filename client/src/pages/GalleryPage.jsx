import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useSiteContent, pickSiteText } from '../context/SiteContentContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import Img from '../components/Img.jsx';

const CATEGORIES = [
  { key: 'All', bn: 'সবগুলো' },
  { key: 'Hospital & Facilities', bn: 'হাসপাতাল ও সুবিধাসমূহ' },
  { key: 'Diagnostics & Lab', bn: 'রোগ নির্ণয় সেবা ও Laboratory' },
  { key: 'Patient Care', bn: 'রোগী সেবা' },
  { key: 'New Doctor Posters', bn: 'নতুন ডাক্তার পোস্টার' },
];

const ORIENTATION_LABEL = {
  wide: { en: 'Wide feature', bn: 'ওয়াইড ভিউ' },
  portrait: { en: 'Portrait', bn: 'পোর্ট্রেট' },
  landscape: { en: 'Landscape', bn: 'ল্যান্ডস্কেপ' },
  square: { en: 'Square', bn: 'স্কয়ার' },
  poster: { en: 'Doctor announcement poster', bn: 'ডাক্তার পরিচিতি পোস্টার' },
};

function localizeCat(cat, lang) {
  if (lang !== 'bn') return cat;
  const found = CATEGORIES.find((c) => c.key === cat);
  return found ? found.bn : cat;
}

function DoctorPosterTile({ item, onOpen, hotline = '+880 1780-800071' }) {
  const { L } = useLanguage();
  const meta = item.posterMeta || {};
  const accentClass = meta.accent === 'berry' ? 'gallery-poster-berry' : 'gallery-poster-sapphire';

  return (
    <div className={`gallery-masonry-item gallery-item-poster ${accentClass}`}>
      <div className="gallery-poster-card">
        <div className="gallery-poster-top">
          <span className="gallery-poster-brand">
            {L('Royal Ultrasound & Hospital · Taherpur', 'রয়েল আল্ট্রাসাউন্ড এন্ড হাসপাতাল · তাহেরপুর')}
          </span>
          <span className="gallery-poster-kicker">
            {L(meta.badge || 'New Visiting Specialist', 'নতুন বিশেষজ্ঞ চিকিৎসক')}
          </span>
        </div>

        <button
          type="button"
          className="gallery-poster-portrait-btn"
          onClick={() => onOpen(item)}
          aria-label={L(`Inspect poster: ${item.title}`, `পোস্টার দেখুন: ${item.title}`)}
        >
          <div className="gallery-poster-portrait-frame">
            <Img
              src={item.image}
              alt={meta.doctorName || item.title}
            />
          </div>
        </button>

        <div className="gallery-poster-body">
          <h3 className="gallery-poster-name">{meta.doctorName || item.title}</h3>
          {meta.qualifications && (
            <p className="gallery-poster-qual">{meta.qualifications}</p>
          )}
          {meta.specialty && (
            <p className="gallery-poster-spec">{meta.specialty}</p>
          )}
          {meta.schedule && (
            <div className="gallery-poster-schedule">
              <span>{L('Chamber', 'চেম্বারের সময়')}: {meta.schedule}</span>
            </div>
          )}
        </div>

        <div className="gallery-poster-footer">
          <span className="gallery-poster-hotline tabular-nums">
            {L(`Desk: ${hotline}`, `ডেস্ক: ${hotline}`)}
          </span>
          <div className="gallery-poster-actions">
            <button
              type="button"
              className="gallery-poster-zoom-btn"
              onClick={() => onOpen(item)}
            >
              {L('View poster', 'পোস্টার দেখুন')}
            </button>
            {meta.doctorSlug && (
              <Link
                to={`/appointments?doctor=${encodeURIComponent(meta.doctorSlug)}`}
                className="gallery-poster-book-btn"
              >
                {L('Book ↗', 'অ্যাপয়েন্টমেন্ট ↗')}
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function GalleryPage() {
  const { content } = useSiteContent();
  const { lang, L } = useLanguage();
  const galleryCopy = content.galleryPage;
  const [items, setItems] = useState([]);
  const [category, setCategory] = useState('All');
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getGallery(category !== 'All' ? { category } : {})
      .then((data) => {
        if (active) setItems(data.items || []);
      })
      .catch(() => {
        if (active) setItems([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [category]);

  useEffect(() => {
    if (activeIndex < 0) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setActiveIndex(-1);
      if (e.key === 'ArrowRight') setActiveIndex((i) => (i + 1) % items.length);
      if (e.key === 'ArrowLeft') setActiveIndex((i) => (i - 1 + items.length) % items.length);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, items.length]);

  const activeItem = activeIndex >= 0 ? items[activeIndex] : null;

  return (
    <div>
      <section className="page-hero">
        <div className="ambient-mesh" aria-hidden="true">
          <div className="ambient-orb ambient-orb-1" />
          <div className="ambient-orb ambient-orb-2" />
        </div>
        <div className="container" style={{ position: 'relative', zIndex: 1 }}>
          <div className="eyebrow-row">
            <span className="eyebrow-rule" />
            <p className="eyebrow">{pickSiteText(lang, galleryCopy.heroEyebrow, galleryCopy.heroEyebrowBn, 'ফটো গ্যালারি')}</p>
          </div>
          <h1 className="page-hero-title">
            {pickSiteText(lang, galleryCopy.heroTitle, galleryCopy.heroTitleBn, 'হাসপাতালের পরিবেশ, রোগ নির্ণয় সেবা ও নতুন ডাক্তার পরিচিতি')}
          </h1>
          <p className="section-lead" style={{ maxWidth: 660 }}>
            {pickSiteText(
              lang,
              galleryCopy.heroDescription,
              galleryCopy.heroDescriptionBn,
              'আমাদের আধুনিক Laboratory, ৪ডি আল্ট্রাসাউন্ড, রোগী সেবা এবং নতুন যোগদানকারী বিশেষজ্ঞ চিকিৎসকদের পোস্টার এক নজরে দেখুন।'
            )}
          </p>
        </div>
      </section>

      <section className="section-pad">
        <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {/* Filter Bar */}
          <div className="gallery-toolbar">
            <div className="gallery-filter-bar" role="tablist" aria-label={L('Filter gallery by category', 'ক্যাটাগরি অনুযায়ী গ্যালারি ফিল্টার করুন')}>
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  role="tab"
                  aria-selected={category === cat.key}
                  className={`gallery-filter-btn ${category === cat.key ? 'active' : ''}`}
                  onClick={() => {
                    setCategory(cat.key);
                    setActiveIndex(-1);
                  }}
                >
                  {L(cat.key, cat.bn)}
                </button>
              ))}
            </div>
            <span className="gallery-count-text tabular-nums">
              {loading
                ? L('Loading gallery...', 'গ্যালারি লোড হচ্ছে...')
                : lang === 'bn'
                  ? `মোট ${items.length} টি ছবি`
                  : `${items.length} showcase item${items.length === 1 ? '' : 's'}`}
            </span>
          </div>

          {/* Dynamic Masonry Grid */}
          {loading ? (
            <div className="gallery-empty-box page-loading">{L('Loading hospital photos...', 'হাসপাতালের ছবি লোড হচ্ছে...')}</div>
          ) : items.length === 0 ? (
            <div className="gallery-empty-box">
              <p style={{ margin: 0, color: 'var(--slate-muted)' }}>
                {L('No photos found in this category yet.', 'এই ক্যাটাগরিতে এখনো কোনো ছবি যোগ করা হয়নি।')}
              </p>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setCategory('All')}
              >
                {L('Show all gallery items', 'সব ছবি দেখুন')}
              </button>
            </div>
          ) : (
            <div className="gallery-masonry-grid">
              {items.map((item, idx) => {
                if (item.type === 'poster') {
                  return (
                    <DoctorPosterTile
                      key={item.id}
                      item={item}
                      hotline={content.contactPage?.phoneAppointments || '+880 1780-800071'}
                      onOpen={() => setActiveIndex(idx)}
                    />
                  );
                }

                const orientationClass = `gallery-item-${item.orientation || 'landscape'}`;
                const orient = ORIENTATION_LABEL[item.orientation];
                return (
                  <div key={item.id} className={`gallery-masonry-item ${orientationClass}`}>
                    <figure className="gallery-photo-card">
                      <button
                        type="button"
                        className="gallery-photo-trigger"
                        onClick={() => setActiveIndex(idx)}
                        aria-label={L(`View full photo: ${item.title}`, `ছবি বড় করে দেখুন: ${item.title}`)}
                      >
                        <Img
                          priority={idx === 0}
                          sizes="(max-width: 768px) 60vw, 620px"
                          src={item.image}
                          alt={item.title}
                        />
                        <div className="gallery-photo-scrim" />
                        <figcaption className="gallery-photo-overlay">
                          <span className="gallery-photo-meta">
                            {localizeCat(item.category, lang)} · {orient ? L(orient.en, orient.bn) : L('Photo', 'ছবি')}
                          </span>
                          <h3 className="gallery-photo-title">{item.title}</h3>
                          {item.caption && (
                            <p className="gallery-photo-caption">{item.caption}</p>
                          )}
                        </figcaption>
                      </button>
                    </figure>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Fullscreen Lightbox */}
      {activeItem && (
        <div
          className="gallery-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={activeItem.title}
          onClick={() => setActiveIndex(-1)}
        >
          <div className="gallery-lightbox-inner" onClick={(e) => e.stopPropagation()}>
            <div className="gallery-lightbox-head">
              <div className="gallery-lightbox-meta">
                <span>{localizeCat(activeItem.category, lang)}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {activeIndex + 1} / {items.length}
                </span>
              </div>
              <button
                type="button"
                className="gallery-lightbox-close"
                onClick={() => setActiveIndex(-1)}
                aria-label={L('Close lightbox', 'বন্ধ করুন')}
              >
                {L('✕ Close', '✕ বন্ধ করুন')}
              </button>
            </div>

            <div className="gallery-lightbox-stage">
              <button
                type="button"
                className="gallery-lightbox-nav prev"
                onClick={() => setActiveIndex((i) => (i - 1 + items.length) % items.length)}
                aria-label={L('Previous image', 'আগের ছবি')}
              >
                ‹
              </button>

              {activeItem.type === 'poster' ? (
                <div className="gallery-lightbox-poster-wrap">
                  <DoctorPosterTile
                    item={activeItem}
                    hotline={content.contactPage?.phoneAppointments || '+880 1780-800071'}
                    onOpen={() => {}}
                  />
                </div>
              ) : (
                <Img
                  priority
                  sizes="100vw"
                  src={activeItem.image}
                  alt={activeItem.title}
                  className="gallery-lightbox-img"
                />
              )}

              <button
                type="button"
                className="gallery-lightbox-nav next"
                onClick={() => setActiveIndex((i) => (i + 1) % items.length)}
                aria-label={L('Next image', 'পরের ছবি')}
              >
                ›
              </button>
            </div>

            <div className="gallery-lightbox-caption">
              <h3>{activeItem.title}</h3>
              {activeItem.caption && <p>{activeItem.caption}</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
