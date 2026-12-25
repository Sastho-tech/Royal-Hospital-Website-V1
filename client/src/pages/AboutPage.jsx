import { Link } from 'react-router-dom';
import HospitalLocationCard from '../components/HospitalLocationCard.jsx';
import ManagingDirectorSection from '../components/ManagingDirectorSection.jsx';
import Reveal from '../components/Reveal.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { pickSiteText, useSiteContent } from '../context/SiteContentContext.jsx';
import Img from '../components/Img.jsx';

export default function AboutPage() {
  const { lang, L } = useLanguage();
  const { content } = useSiteContent();
  const about = content.aboutPage;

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
            <p className="eyebrow">{pickSiteText(lang, about.heroEyebrow, about.heroEyebrowBn)}</p>
          </div>
          <h1 className="page-hero-title">
            {pickSiteText(lang, about.heroTitle, about.heroTitleBn)}
          </h1>
          <p className="section-lead" style={{ maxWidth: 700 }}>
            {pickSiteText(lang, about.heroDescription, about.heroDescriptionBn)}
          </p>
        </div>
      </section>

      <section className="tint-band section-pad">
        <div
          className="container"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))',
            gap: 52,
            alignItems: 'center',
          }}
        >
          <Reveal direction="left">
            <div
              style={{
                borderRadius: 'var(--radius-xl)',
                overflow: 'hidden',
                boxShadow: 'var(--shadow-float)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <Img
                priority
                sizes="(max-width: 768px) 60vw, 600px"
                src={about.missionImage || '/assets/story-photo.png'}
                alt={L('Royal Ultrasound & Hospital care', 'রয়্যাল আল্ট্রাসাউন্ড এন্ড হসপিটাল')}
                style={{ width: '100%', height: 380, objectFit: 'cover', display: 'block' }}
              />
            </div>
          </Reveal>

          <Reveal direction="right" delay={100}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div className="eyebrow-row">
                <span className="eyebrow-rule" />
                <p className="eyebrow">
                  {pickSiteText(lang, about.missionEyebrow, about.missionEyebrowBn)}
                </p>
              </div>
              <h2 className="section-heading" style={{ fontSize: 36 }}>
                {pickSiteText(lang, about.missionTitle, about.missionTitleBn)}
              </h2>
              <p className="section-lead">
                {pickSiteText(lang, about.missionDescription, about.missionDescriptionBn)}
              </p>
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 8 }}>
                <Link to="/doctors" className="btn btn-primary">
                  <span>{L('Find a Doctor', 'ডাক্তার খুঁজুন')}</span>
                  <span className="btn-arrow" aria-hidden="true">↗</span>
                </Link>
                <Link to="/contact" className="btn btn-secondary">
                  <span>{L('Contact & Visit', 'যোগাযোগ ও অবস্থান')}</span>
                  <span className="btn-arrow" aria-hidden="true">↗</span>
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Managing Director Message & Official Regulatory Licenses */}
      <section className="section-pad" id="leadership">
        <div className="container">
          <Reveal>
            <ManagingDirectorSection />
          </Reveal>
        </div>
      </section>

      {/* Dedicated Hospital Location Section on About Royal Page */}
      <section className="tint-band section-pad" id="location">
        <div className="container">
          <Reveal>
            <HospitalLocationCard />
          </Reveal>
        </div>
      </section>
    </div>
  );
}
