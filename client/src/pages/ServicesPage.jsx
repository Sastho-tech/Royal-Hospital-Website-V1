import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import Reveal from '../components/Reveal.jsx';
import { useSiteContent, pickSiteText } from '../context/SiteContentContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import {
  localizeServiceName,
  localizeServiceSummary,
  localizeSpecialtyName,
  localizeSpecialtyDesc,
} from '../utils/i18n.js';
import Img from '../components/Img.jsx';

export default function ServicesPage() {
  const { content } = useSiteContent();
  const { lang, L } = useLanguage();
  const copy = content.servicesPage;
  const [data, setData] = useState({ specialties: [], services: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getServices()
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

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
            <p className="eyebrow">{pickSiteText(lang, copy.heroEyebrow, copy.heroEyebrowBn, 'আমাদের সেবাসমূহ')}</p>
          </div>
          <h1 className="page-hero-title">
            {pickSiteText(lang, copy.heroTitle, copy.heroTitleBn, 'আধুনিক রোগ নির্ণয় সেবা ও বিশেষজ্ঞ চিকিৎসা')}
          </h1>
          <p className="section-lead" style={{ maxWidth: 660 }}>
            {pickSiteText(
              lang,
              copy.heroDescription,
              copy.heroDescriptionBn,
              '৪ডি আল্ট্রাসাউন্ড, নির্ভরযোগ্য Laboratory, ২৪/৭ জরুরি বিভাগ, বহির্বিভাগ (OPD), ফার্মেসি ও বিশেষজ্ঞ ডিপার্টমেন্টসমূহ এক ছাদের নিচে।'
            )}
          </p>
        </div>
      </section>

      <section className="tint-band section-pad">
        <div className="container">
          <Reveal>
            <div className="services-section-head">
              <div>
                <div className="eyebrow-row" style={{ marginBottom: 8 }}>
                  <span className="eyebrow-rule" />
                  <p className="eyebrow">{pickSiteText(lang, copy.diagnosticSectionEyebrow, copy.diagnosticSectionEyebrowBn, 'রোগ নির্ণয় সেবা ও হাসপাতাল সাপোর্ট')}</p>
                </div>
                <h2 className="section-heading" style={{ fontSize: 32 }}>
                  {pickSiteText(lang, copy.diagnosticSectionTitle, copy.diagnosticSectionTitleBn, 'রোগ নির্ণয় সেবা, ফার্মেসি ও জরুরি চিকিৎসাসেবা')}
                </h2>
              </div>
              <p className="services-section-note">
                {pickSiteText(
                  lang,
                  copy.diagnosticSectionNote,
                  copy.diagnosticSectionNoteBn,
                  'নির্ভুল রিপোর্ট, মানসম্মত স্বাস্থ্য পরীক্ষা এবং ২৪ ঘণ্টা জরুরি ও ফার্মেসি সুবিধা।'
                )}
              </p>
            </div>
          </Reveal>

          {loading ? (
            <p className="page-loading" style={{ color: 'var(--slate-muted)' }}>{L('Loading services...', 'সেবাসমূহ লোড হচ্ছে...')}</p>
          ) : (
            <div className="grid-3">
              {data.services.map((service, index) => {
                const title = localizeServiceName(service, lang);
                const summary = localizeServiceSummary(service, lang);
                return (
                  <Link key={service.slug} to={`/services/${service.slug}`} className="service-visual-card">
                    <div className="service-card-media">
                      <Img
                        priority={index === 0}
                        src={service.image || '/assets/diagnostics-photo.png'}
                        alt={service.imageAlt || title}
                      />
                    </div>
                    <div className="service-card-content">
                      <p className="service-card-kicker">
                        {lang === 'bn' && service.categoryBn
                          ? service.categoryBn
                          : L(service.category, 'রোগ নির্ণয় ও হাসপাতাল সেবা')}
                      </p>
                      <h3 className="service-card-title">{title}</h3>
                      <p className="service-card-summary">{summary}</p>
                      {Array.isArray(service.details) && service.details.length > 0 && lang !== 'bn' && (
                        <ul className="service-card-points">
                          {service.details.slice(0, 2).map((point) => (
                            <li key={point}>{point}</li>
                          ))}
                        </ul>
                      )}
                      <span className="text-action-link service-card-cta">
                        <span>{L('Explore service', 'বিস্তারিত দেখুন')}</span>
                        <span aria-hidden="true">↗</span>
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <section className="section-pad">
        <div className="container">
          <Reveal>
            <div className="services-section-head">
              <div>
                <div className="eyebrow-row" style={{ marginBottom: 8 }}>
                  <span className="eyebrow-rule" />
                  <p className="eyebrow">{pickSiteText(lang, copy.specialtySectionEyebrow, copy.specialtySectionEyebrowBn, 'আমাদের ডিপার্টমেন্টসমূহ')}</p>
                </div>
                <h2 className="section-heading" style={{ fontSize: 32 }}>
                  {pickSiteText(lang, copy.specialtySectionTitle, copy.specialtySectionTitleBn, 'বিশেষজ্ঞ চিকিৎসকদের ডিপার্টমেন্টসমূহ')}
                </h2>
              </div>
              <Link to="/doctors" className="btn btn-secondary">
                <span>{L('Find a Doctor', 'ডাক্তার খুঁজুন')}</span>
                <span className="btn-arrow" aria-hidden="true">↗</span>
              </Link>
            </div>
          </Reveal>

          <div className="grid-3">
            {data.specialties.map((spec) => {
              const name = localizeSpecialtyName(spec, lang);
              const desc = localizeSpecialtyDesc(spec, lang) || spec.summary;
              return (
                <Link key={spec.slug} to={`/services/${spec.slug}`} className="service-visual-card specialty-visual-card">
                  <div className="service-card-media specialty-card-media">
                    <Img
                      src={spec.image || '/assets/hero-photo.png'}
                      alt={spec.imageAlt || name}
                    />
                  </div>
                  <div className="service-card-content">
                    <p className="service-card-kicker specialty-kicker">
                      {lang === 'bn' && spec.filterTagBn
                        ? spec.filterTagBn
                        : L(spec.filterTag, 'ডিপার্টমেন্ট')}
                    </p>
                    <h3 className="service-card-title">{name}</h3>
                    <p className="service-card-summary">{desc}</p>
                    <span className="text-action-link service-card-cta specialty-cta">
                      <span>{L('View department', 'ডিপার্টমেন্ট দেখুন')}</span>
                      <span aria-hidden="true">↗</span>
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
