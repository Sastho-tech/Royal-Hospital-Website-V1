import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import {
  localizeServiceName,
  localizeServiceSummary,
  localizeSpecialtyName,
  localizeSpecialtyDesc,
} from '../utils/i18n.js';
import Img from '../components/Img.jsx';

export default function ServiceDetailPage() {
  const { slug } = useParams();
  const { lang, L } = useLanguage();
  const [item, setItem] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setItem(null);
    setError('');
    api
      .getService(slug)
      .then((data) => active && setItem(data))
      .catch((err) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [slug]);

  if (error) {
    return (
      <section className="section-pad">
        <div className="container card">
          <h2>{L('Service not found', 'সেবাটির তথ্য পাওয়া যায়নি')}</h2>
          <Link to="/services" className="btn btn-outline" style={{ width: 'fit-content' }}>
            {L('Back to Care & Services', 'আমাদের সেবাসমূহ পেজে ফিরে যান')}
          </Link>
        </div>
      </section>
    );
  }

  if (!item) {
    return (
      <section className="section-pad page-loading">
        <div className="container">{L('Loading service details...', 'সেবার বিস্তারিত লোড হচ্ছে...')}</div>
      </section>
    );
  }

  const bullets = item.highlights || item.details || [];
  const localizedTitle =
    lang === 'bn'
      ? localizeServiceName(item, 'bn') !== item.name
        ? localizeServiceName(item, 'bn')
        : localizeSpecialtyName(item, 'bn')
      : item.name;
  const localizedSummary =
    lang === 'bn'
      ? localizeServiceSummary(item, 'bn') !== item.summary
        ? localizeServiceSummary(item, 'bn')
        : localizeSpecialtyDesc(item, 'bn') || item.summary
      : item.summary;

  return (
    <section className="section-pad">
      <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        <Link to="/services" className="text-action-link" style={{ fontSize: 14, color: 'var(--slate-muted)' }}>
          {L('← All Care & Services', '← সব চিকিৎসা ও রোগ নির্ণয় সেবা')}
        </Link>

        <div className="service-detail-shell">
          {item.image && (
            <div className="service-detail-hero-media">
              <Img
                priority
                sizes="(max-width: 768px) 60vw, 1100px"
                src={item.image}
                alt={item.imageAlt || localizedTitle}
              />
            </div>
          )}

          <div className="service-detail-body">
            <p className="eyebrow">
              {lang === 'bn' && (item.categoryBn || item.filterTagBn)
                ? item.categoryBn || item.filterTagBn
                : L(item.category || item.filterTag, item.category ? 'রোগ নির্ণয় সেবা' : 'ডিপার্টমেন্ট')}
            </p>
            <h1 style={{ margin: 0, fontSize: 'clamp(1.85rem, 3.2vw, 2.65rem)', lineHeight: 1.15 }}>
              {localizedTitle}
            </h1>
            <p style={{ margin: 0, fontSize: 16.5, lineHeight: 1.7, color: 'var(--slate-muted)', maxWidth: 720 }}>
              {localizedSummary}
            </p>

            {bullets.length > 0 && (
              <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
                {bullets.map((line) => (
                  <li key={line} style={{ fontSize: 15, lineHeight: 1.6, color: 'var(--navy)' }}>
                    {line}
                  </li>
                ))}
              </ul>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 8 }}>
              <Link to="/appointments" className="btn btn-primary">
                <span>{L('Book an Appointment', 'অ্যাপয়েন্টমেন্ট নিন')}</span>
                <span>↗</span>
              </Link>
              <Link to="/doctors" className="btn btn-outline">
                <span>{L('Find a Doctor', 'ডাক্তার খুঁজুন')}</span>
                <span>↗</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
