import { Link } from 'react-router-dom';
import Reveal from '../components/Reveal.jsx';
import { pickSiteText, useSiteContent } from '../context/SiteContentContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';

export default function PatientGuidePage() {
  const { content } = useSiteContent();
  const { lang, L } = useLanguage();
  const guide = content.patientGuidePage;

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
            <p className="eyebrow">{pickSiteText(lang, guide.heroEyebrow, guide.heroEyebrowBn)}</p>
          </div>
          <h1 className="page-hero-title">
            {pickSiteText(lang, guide.heroTitle, guide.heroTitleBn)}
          </h1>
          <p className="section-lead" style={{ maxWidth: 660 }}>
            {pickSiteText(lang, guide.heroDescription, guide.heroDescriptionBn)}
          </p>
        </div>
      </section>

      <section className="tint-band section-pad">
        <div className="container grid-3">
          {(guide.cards || []).map((card, idx) => (
            <Reveal key={idx} delay={idx * 90}>
              <div className="step-card" style={{ height: '100%' }}>
                <span className="step-number">
                  {pickSiteText(lang, card.stepLabel, card.stepLabelBn)}
                </span>
                <h2 style={{ margin: 0, fontSize: 24, color: 'var(--navy-deep)' }}>
                  {pickSiteText(lang, card.title, card.titleBn)}
                </h2>
                <p style={{ margin: 0, fontSize: 16, lineHeight: 1.68, color: 'var(--slate-muted)' }}>
                  {pickSiteText(lang, card.description, card.descriptionBn)}
                </p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section id="privacy" className="section-pad">
        <Reveal>
          <div className="container card" style={{ padding: 28, gap: 14 }}>
            <div className="eyebrow-row">
              <span className="eyebrow-rule" />
              <p className="eyebrow">
                {pickSiteText(lang, guide.privacyEyebrow, guide.privacyEyebrowBn)}
              </p>
            </div>
            <h2 style={{ margin: 0, fontSize: 30, color: 'var(--navy-deep)' }}>
              {pickSiteText(lang, guide.privacyTitle, guide.privacyTitleBn)}
            </h2>
            <p className="section-lead" style={{ maxWidth: 740 }}>
              {pickSiteText(lang, guide.privacyDescription, guide.privacyDescriptionBn)}
            </p>
            <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              <Link to="/appointments" className="btn btn-primary">
                <span>{L('Book an Appointment', 'অ্যাপয়েন্টমেন্ট নিন')}</span>
                <span className="btn-arrow" aria-hidden="true">↗</span>
              </Link>
              <Link to="/appointments/manage" className="btn btn-outline">
                <span>{L('Track Appointment', 'অ্যাপয়েন্টমেন্ট ট্র্যাক করুন')}</span>
                <span className="btn-arrow" aria-hidden="true">↗</span>
              </Link>
            </div>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
