import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import DoctorCard from '../components/DoctorCard.jsx';
import HeroAmbientBackground from '../components/HeroAmbientBackground.jsx';
import HospitalLocationCard from '../components/HospitalLocationCard.jsx';
import Reveal from '../components/Reveal.jsx';
import RoyalLogo from '../components/RoyalLogo.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { pickSiteText, useSiteContent } from '../context/SiteContentContext.jsx';
import { localizeBlogCategory, localizeSpecialtyName } from '../utils/i18n.js';
import Img from '../components/Img.jsx';

const SPECIALTIES = [
  { num: '01', name: 'Pediatrics', slug: 'pediatrics' },
  { num: '02', name: 'Medicine', slug: 'medicine' },
  { num: '03', name: 'Gynaecology & Obstetrics', slug: 'gynaecology-obstetrics-maternity' },
  { num: '04', name: 'Orthopaedics', slug: 'orthopaedics' },
  { num: '05', name: 'General Surgery', slug: 'general-surgery' },
  { num: '06', name: 'Infertility Care', slug: 'infertility-care' },
  { num: '07', name: 'Dermatology & Venereology', slug: 'dermatology-venereology' },
  { num: '08', name: 'Neuromedicine', slug: 'neuromedicine' },
  { num: '09', name: 'ENT Specialist Care', slug: 'ent' },
  { num: '10', name: 'Heart & Medicine Care', slug: 'heart-medicine-care' },
];

const DIAGNOSTIC_CAPABILITIES = [
  {
    title: '4D Color Ultrasound',
    titleBn: '৪ডি কালার আল্ট্রাসাউন্ড',
    detail: 'High-resolution obstetric, abdominal, and Doppler imaging.',
    detailBn: 'প্রেগন্যান্সি, অ্যাবডোমেন এবং কালার ডপলার আল্ট্রাসাউন্ড ও নির্ভুল রিপোর্ট।',
  },
  {
    title: 'Digital & Dental X-Ray',
    titleBn: 'ডিজিটাল ও ডেন্টাল X-Ray',
    detail: 'Low-dose rapid radiographic imaging with clear reporting.',
    detailBn: 'কম রেডিয়েশনে দ্রুত ডিজিটাল X-Ray এবং স্পষ্ট রিপোর্ট।',
  },
  {
    title: 'ECG & Cardiac Screening',
    titleBn: 'ECG ও হৃদরোগ পরীক্ষা',
    detail: 'Immediate heart rhythm evaluation for preventive & urgent care.',
    detailBn: 'নিয়মিত স্বাস্থ্য পরীক্ষা ও জরুরি প্রয়োজনে তাৎক্ষণিক ECG সেবা।',
  },
  {
    title: 'Automated Pathology Lab',
    titleBn: 'আধুনিক প্যাথলজি Laboratory',
    detail: 'Reliable blood, hormone, diabetes, and biochemistry testing.',
    detailBn: 'রক্তের CBC, ডায়াবেটিস, হরমোন ও বায়োকেমিস্ট্রি পরীক্ষার নির্ভরযোগ্য Laboratory।',
  },
];

const VISIT_STEPS_BN = [
  {
    stepLabel: 'ধাপ ০১',
    title: 'সঠিক ডাক্তার ও ডিপার্টমেন্ট বেছে নিন',
    description: 'আমাদের ডিপার্টমেন্টসমূহ থেকে আপনার প্রয়োজন অনুযায়ী বিশেষজ্ঞ চিকিৎসক এবং চেম্বারের সময় দেখুন।',
    cta: 'ডাক্তার খুঁজুন',
  },
  {
    stepLabel: 'ধাপ ০২',
    title: 'সহজেই অ্যাপয়েন্টমেন্ট নিন',
    description: 'পছন্দের তারিখ ও সময় দিয়ে অনলাইনে বা ফোনে অ্যাপয়েন্টমেন্ট নিন। আমাদের ডেস্ক থেকে দ্রুত কনফার্ম করা হবে।',
    cta: 'অ্যাপয়েন্টমেন্ট নিন',
  },
  {
    stepLabel: 'ধাপ ০৩',
    title: 'পরামর্শ, পরীক্ষা ও রিপোর্ট এক ছাদের নিচে',
    description: 'বহির্বিভাগ (OPD) চেম্বার, রোগ নির্ণয় সেবা, Laboratory ও ২৪/৭ ফার্মেসি — সবকিছু একই সাথে।',
    cta: 'রোগীর নির্দেশিকা পড়ুন',
  },
];

export default function HomePage() {
  const { lang, L } = useLanguage();
  const navigate = useNavigate();
  const { content } = useSiteContent();
  const home = content.home;
  const [featuredDoctors, setFeaturedDoctors] = useState([]);
  const [articles, setArticles] = useState([]);
  const [directorySpecialties, setDirectorySpecialties] = useState(SPECIALTIES);
  const [careType, setCareType] = useState('specialist');
  const [selectedSpecialty, setSelectedSpecialty] = useState('');

  useEffect(() => {
    api
      .getDoctors({ featured: 'true' })
      .then((data) => setFeaturedDoctors(data.doctors))
      .catch(() => {});
    api
      .getJournal()
      .then((data) => setArticles(data.articles))
      .catch(() => {});
    api
      .getServices()
      .then((data) => {
        if (Array.isArray(data.specialties) && data.specialties.length > 0) {
          setDirectorySpecialties(
            data.specialties.slice(0, 10).map((item, idx) => ({
              num: String(idx + 1).padStart(2, '0'),
              name: item.name,
              nameBn: item.nameBn || '',
              slug: item.slug,
            }))
          );
        }
      })
      .catch(() => {});
  }, []);

  const handleFindCare = (e) => {
    e.preventDefault();
    if (careType === 'diagnostics') {
      navigate('/services/ultrasound-imaging');
      return;
    }
    if (careType === 'appointment') {
      navigate(
        selectedSpecialty
          ? `/appointments?specialty=${encodeURIComponent(selectedSpecialty)}`
          : '/appointments'
      );
      return;
    }
    navigate(
      selectedSpecialty
        ? `/doctors?specialty=${encodeURIComponent(selectedSpecialty)}`
        : '/doctors'
    );
  };

  return (
    <div>
      {/* Flagship Split Hero with Continuous Minimal Dynamic Background */}
      <section className="hero-section">
        <HeroAmbientBackground />

        <div className="hero-grid">
          <div className="hero-copy">
            <div className="eyebrow-row">
              <span className="eyebrow-rule" />
              <p className="eyebrow">
                {pickSiteText(lang, home.hero.eyebrow, home.hero.eyebrowBn)}
              </p>
            </div>

            <h1 className="hero-title">
              {pickSiteText(lang, home.hero.title, home.hero.titleBn)}{' '}
              <span className="hero-title-accent">
                {pickSiteText(lang, home.hero.titleAccent, home.hero.titleAccentBn)}
              </span>
            </h1>

            <p className="hero-subtitle">
              {pickSiteText(lang, home.hero.subtitle, home.hero.subtitleBn)}
            </p>

            <div className="hero-actions">
              <Link to="/appointments" className="btn btn-primary" style={{ padding: '14px 26px', fontSize: 15 }}>
                <span>{L('Book an Appointment', 'অ্যাপয়েন্টমেন্ট নিন')}</span>
                <span className="btn-arrow" aria-hidden="true">↗</span>
              </Link>
              <Link to="/doctors" className="btn btn-secondary" style={{ padding: '14px 24px', fontSize: 15 }}>
                <span>{L('Find a Doctor', 'ডাক্তার খুঁজুন')}</span>
                <span className="btn-arrow" aria-hidden="true">↗</span>
              </Link>
            </div>

            <div className="hero-metrics">
              {(home.hero.metrics || []).map((metric, idx) => (
                <div key={idx} className="hero-metric">
                  <span className="hero-metric-value">
                    {pickSiteText(lang, metric.value, metric.valueBn)}
                  </span>
                  <span className="hero-metric-label">
                    {pickSiteText(lang, metric.label, metric.labelBn)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="hero-visual-frame">
            <div className="hero-visual">
              <Img
                priority
                sizes="(max-width: 768px) 60vw, 600px"
                src={home.hero.image || '/assets/hero-photo.png'}
                alt={L('Royal Ultrasound & Hospital patient care', 'রয়্যাল আল্ট্রাসাউন্ড এন্ড হসপিটাল রোগী সেবা')}
                className="hero-visual-img"
              />
              <div className="hero-visual-scrim" />
              <div className="hero-visual-footer">
                <div className="hero-visual-tagline">
                  <strong>{pickSiteText(lang, home.hero.visualTitle, home.hero.visualTitleBn)}</strong>
                  <span>{pickSiteText(lang, home.hero.visualSubtitle, home.hero.visualSubtitleBn)}</span>
                </div>
                <RoyalLogo height={40} interactive={true} loop={true} />
              </div>
            </div>
          </div>
        </div>

        {/* Integrated Quick Care Finder */}
        <div className="care-finder-wrap">
          <form className="care-finder-card" onSubmit={handleFindCare}>
            <div className="finder-heading">
              <p className="eyebrow">{L('Quick Care Finder', 'সহজ সেবা অনুসন্ধান')}</p>
              <h2>{L('How can we help today?', 'কীভাবে সাহায্য করতে পারি?')}</h2>
            </div>

            <div className="finder-divider" />

            <div className="finder-field">
              <label htmlFor="care-type">{L("I'm looking for", 'আমি খুঁজছি')}</label>
              <select
                id="care-type"
                className="select-control"
                value={careType}
                onChange={(e) => setCareType(e.target.value)}
              >
                <option value="specialist">
                  {L('A specialist consultation', 'বিশেষজ্ঞ চিকিৎসকের পরামর্শ')}
                </option>
                <option value="appointment">
                  {L('Book an Appointment', 'অ্যাপয়েন্টমেন্ট নিন')}
                </option>
                <option value="diagnostics">
                  {L('Diagnostic Services (Ultrasound, X-Ray & Laboratory)', 'রোগ নির্ণয় সেবা (আল্ট্রাসাউন্ড, X-Ray ও Laboratory)')}
                </option>
              </select>
            </div>

            <div className="finder-divider" />

            <div className="finder-field">
              <label htmlFor="area-of-care">
                {L('Select Your Department', 'আপনার ডিপার্টমেন্ট নির্বাচন করুন')}
              </label>
              <select
                id="area-of-care"
                className="select-control"
                value={selectedSpecialty}
                onChange={(e) => setSelectedSpecialty(e.target.value)}
              >
                <option value="">{L('All Departments', 'সকল ডিপার্টমেন্ট')}</option>
                <option value="Women’s health">{L('Gynaecology & Obstetrics / Maternity', 'গাইনি ও প্রসূতি ডিপার্টমেন্ট')}</option>
                <option value="Child health">{L('Pediatrics', 'শিশু ডিপার্টমেন্ট (Pediatrics)')}</option>
                <option value="ENT">{L('ENT', 'নাক, কান ও গলা (ENT)')}</option>
                <option value="Medicine">{L('Medicine', 'মেডিসিন ডিপার্টমেন্ট')}</option>
                <option value="Surgery">{L('General Surgery', 'সার্জারি ডিপার্টমেন্ট')}</option>
                <option value="Skin & VD">{L('Dermatology & Venereology', 'চর্ম ও যৌন রোগ')}</option>
                <option value="Orthopaedics">{L('Orthopaedics', 'অর্থোপেডিকস ডিপার্টমেন্ট')}</option>
                <option value="Neuromedicine">{L('Neuromedicine', 'নিউরোমেডিসিন ডিপার্টমেন্ট')}</option>
                <option value="Heart care">{L('Heart & Medicine care', 'হৃদরোগ ও মেডিসিন')}</option>
                <option value="Diabetes">{L('Diabetes care', 'ডায়াবেটিস কেয়ার')}</option>
              </select>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ minHeight: 48, padding: '13px 28px' }}
            >
              <span>{L('Find care', 'খুঁজুন')}</span>
              <span className="btn-arrow" aria-hidden="true">↗</span>
            </button>
          </form>
        </div>
      </section>

      {/* Clinical Specialties Directory */}
      <section className="section-pad">
        <div className="container">
          <Reveal>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'flex-end',
                gap: 24,
                marginBottom: 24,
              }}
            >
              <div style={{ maxWidth: 640 }}>
                <div className="eyebrow-row" style={{ marginBottom: 12 }}>
                  <span className="eyebrow-rule" />
                  <p className="eyebrow">
                    {pickSiteText(lang, home.specialtiesHeader.eyebrow, home.specialtiesHeader.eyebrowBn)}
                  </p>
                </div>
                <h2 className="section-heading">
                  {pickSiteText(lang, home.specialtiesHeader.title, home.specialtiesHeader.titleBn)}
                </h2>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 12 }}>
                <p className="section-lead" style={{ maxWidth: 360 }}>
                  {pickSiteText(
                    lang,
                    home.specialtiesHeader.description,
                    home.specialtiesHeader.descriptionBn
                  )}
                </p>
                <Link to="/services" className="text-action-link" style={{ fontSize: 15 }}>
                  <span>{L('Explore Our Services', 'আমাদের সেবাগুলো সম্পর্কে জানুন')}</span>
                  <span aria-hidden="true">↗</span>
                </Link>
              </div>
            </div>
          </Reveal>

          <Reveal delay={80}>
            <div className="specialty-grid">
              {directorySpecialties.map((item) => (
                <Link key={item.slug} to={`/services/${item.slug}`} className="specialty-link">
                  <span className="specialty-link-left">
                    <span className="specialty-index">{item.num}</span>
                    <span>{localizeSpecialtyName(item, lang)}</span>
                  </span>
                  <span className="specialty-arrow" aria-hidden="true">↗</span>
                </Link>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* Modern Diagnostics Showcase (Deep Sapphire Animated Band) */}
      <section className="dark-band section-pad">
        <div className="dark-band-glow" aria-hidden="true">
          <div className="dark-band-orb-1" />
          <div className="dark-band-orb-2" />
        </div>

        <div
          className="container"
          style={{
            position: 'relative',
            zIndex: 1,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))',
            gap: 40,
            alignItems: 'center',
          }}
        >
          <Reveal direction="left">
            <div
              style={{
                borderRadius: 'var(--radius-xl)',
                overflow: 'hidden',
                border: '1px solid rgba(215, 234, 246, 0.18)',
                boxShadow: '0 24px 56px -18px rgba(0, 0, 0, 0.45)',
              }}
            >
              <Img
                sizes="(max-width: 768px) 60vw, 600px"
                src={home.diagnosticsBand.image || '/assets/diagnostics-photo.png'}
                alt={L('Diagnostic care at Royal Ultrasound & Hospital', 'রয়্যাল আল্ট্রাসাউন্ড এন্ড হসপিটালের রোগ নির্ণয় সেবা')}
                style={{
                  width: '100%',
                  height: 440,
                  objectFit: 'cover',
                  display: 'block',
                }}
              />
            </div>
          </Reveal>

          <Reveal direction="right" delay={100}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
              <div className="eyebrow-row">
                <span className="eyebrow-rule" />
                <p className="eyebrow" style={{ color: '#7dd3fc' }}>
                  {pickSiteText(lang, home.diagnosticsBand.eyebrow, home.diagnosticsBand.eyebrowBn)}
                </p>
              </div>
              <h2 className="section-heading" style={{ color: '#ffffff' }}>
                {pickSiteText(lang, home.diagnosticsBand.title, home.diagnosticsBand.titleBn)}
              </h2>
              <p style={{ margin: 0, fontSize: 17, lineHeight: 1.7, color: 'var(--ice-text)' }}>
                {pickSiteText(
                  lang,
                  home.diagnosticsBand.description,
                  home.diagnosticsBand.descriptionBn
                )}
              </p>

              <div className="grid-2" style={{ gap: 14, marginTop: 4 }}>
                {(home.diagnosticsBand.cards || DIAGNOSTIC_CAPABILITIES).map((cap, idx) => (
                  <div key={idx} className="dark-feature-card">
                    <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 700, color: '#ffffff' }}>
                      {pickSiteText(lang, cap.title, cap.titleBn)}
                    </h3>
                    <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: 'var(--ice-subtext)' }}>
                      {pickSiteText(lang, cap.detail, cap.detailBn)}
                    </p>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 6 }}>
                <Link to="/services/ultrasound-imaging" className="btn btn-light">
                  <span>{L('Ultrasound & Imaging', 'আল্ট্রাসাউন্ড ও ৪ডি ইমেজিং')}</span>
                  <span className="btn-arrow" aria-hidden="true">↗</span>
                </Link>
                <Link to="/services/pathology" className="btn btn-ghost-dark">
                  <span>{L('Explore Pathology', 'প্যাথলজি ও Laboratory')}</span>
                  <span className="btn-arrow" aria-hidden="true">↗</span>
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Featured Specialists */}
      <section className="section-pad">
        <div className="container">
          <Reveal>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'flex-end',
                gap: 20,
                marginBottom: 24,
              }}
            >
              <div>
                <div className="eyebrow-row" style={{ marginBottom: 12 }}>
                  <span className="eyebrow-rule" />
                  <p className="eyebrow">
                    {pickSiteText(lang, home.doctorsHeader.eyebrow, home.doctorsHeader.eyebrowBn)}
                  </p>
                </div>
                <h2 className="section-heading">
                  {pickSiteText(lang, home.doctorsHeader.title, home.doctorsHeader.titleBn)}
                </h2>
              </div>
              <Link to="/doctors" className="btn btn-secondary">
                <span>{L('Find a Doctor', 'সব ডাক্তার দেখুন')}</span>
                <span className="btn-arrow" aria-hidden="true">↗</span>
              </Link>
            </div>
          </Reveal>

          <div className="grid-3">
            {featuredDoctors.map((doctor, index) => (
              <Reveal key={doctor.id} delay={index * 70}>
                <DoctorCard doctor={doctor} />
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* How Your Visit Works */}
      <section className="tint-band section-pad">
        <div className="container">
          <Reveal>
            <div style={{ maxWidth: 640, marginBottom: 24 }}>
              <div className="eyebrow-row" style={{ marginBottom: 10 }}>
                <span className="eyebrow-rule" />
                <p className="eyebrow">
                  {pickSiteText(lang, home.visitSteps.eyebrow, home.visitSteps.eyebrowBn)}
                </p>
              </div>
              <h2 className="section-heading">
                {pickSiteText(lang, home.visitSteps.title, home.visitSteps.titleBn)}
              </h2>
            </div>
          </Reveal>

          <div className="grid-3">
            {(home.visitSteps.cards || []).map((step, idx) => {
              const linkTargets = [
                { to: '/doctors', label: L('Find a Doctor', 'ডাক্তার খুঁজুন') },
                { to: '/appointments', label: L('Book an Appointment', 'অ্যাপয়েন্টমেন্ট নিন') },
                { to: '/patient-guide', label: L('Read the patient guide', 'রোগীর নির্দেশিকা পড়ুন') },
              ];
              const cta = linkTargets[idx] || linkTargets[0];
              const bnFallback = VISIT_STEPS_BN[idx];
              return (
                <Reveal key={idx} delay={idx * 90}>
                  <div className="step-card" style={{ height: '100%' }}>
                    <span className="step-number">
                      {pickSiteText(lang, step.stepLabel, step.stepLabelBn || bnFallback?.stepLabel)}
                    </span>
                    <h3 style={{ margin: 0, fontSize: 23, lineHeight: 1.25, color: 'var(--navy-deep)' }}>
                      {pickSiteText(lang, step.title, step.titleBn || bnFallback?.title)}
                    </h3>
                    <p style={{ margin: 0, fontSize: 16, lineHeight: 1.65, color: 'var(--slate-muted)', flex: 1 }}>
                      {pickSiteText(lang, step.description, step.descriptionBn || bnFallback?.description)}
                    </p>
                    <Link to={cta.to} className="text-action-link" style={{ fontSize: 15 }}>
                      <span>{cta.label}</span>
                      <span aria-hidden="true">↗</span>
                    </Link>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* Rooted in Bagmara Story */}
      <section className="section-pad">
        <div
          className="container"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))',
            gap: 40,
            alignItems: 'center',
          }}
        >
          <Reveal direction="left">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20, alignItems: 'flex-start' }}>
              <div className="eyebrow-row">
                <span className="eyebrow-rule" />
                <p className="eyebrow">
                  {pickSiteText(lang, home.storyBand.eyebrow, home.storyBand.eyebrowBn)}
                </p>
              </div>
              <h2 className="section-heading">
                {pickSiteText(lang, home.storyBand.title, home.storyBand.titleBn)}
              </h2>
              <p className="section-lead">
                {pickSiteText(lang, home.storyBand.description, home.storyBand.descriptionBn)}
              </p>
              <Link to="/about" className="btn btn-secondary" style={{ marginTop: 4 }}>
                <span>{L('Read the Royal Care story', 'আমাদের সম্পর্কে আরও জানুন')}</span>
                <span className="btn-arrow" aria-hidden="true">↗</span>
              </Link>
            </div>
          </Reveal>

          <Reveal direction="right" delay={100}>
            <div
              style={{
                borderRadius: 'var(--radius-xl)',
                overflow: 'hidden',
                boxShadow: 'var(--shadow-float)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <Img
                sizes="(max-width: 768px) 60vw, 600px"
                src={home.storyBand.image || '/assets/story-photo.png'}
                alt={L('Royal Ultrasound & Hospital community care since 2018', 'রয়্যাল আল্ট্রাসাউন্ড এন্ড হসপিটাল')}
                style={{
                  width: '100%',
                  height: 380,
                  objectFit: 'cover',
                  display: 'block',
                }}
              />
            </div>
          </Reveal>
        </div>
      </section>

      {/* 24/7 Urgent Care Banner */}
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
            alignItems: 'center',
            gap: 36,
            justifyContent: 'space-between',
          }}
        >
          <span
            className="font-display tabular-nums"
            style={{
              fontSize: 'clamp(3.25rem, 5vw, 4.5rem)',
              fontWeight: 800,
              lineHeight: 1,
              background: 'linear-gradient(135deg, #7dd3fc 0%, #f5d0e6 100%)',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
            }}
          >
            {pickSiteText(lang, home.urgentBanner.badge, home.urgentBanner.badgeBn)}
          </span>
          <div style={{ flex: 1, minWidth: 260 }}>
            <h2 style={{ margin: '0 0 8px', fontSize: 30, color: '#ffffff' }}>
              {pickSiteText(lang, home.urgentBanner.title, home.urgentBanner.titleBn)}
            </h2>
            <p style={{ margin: 0, fontSize: 16.5, lineHeight: 1.65, color: 'var(--ice-text)' }}>
              {pickSiteText(lang, home.urgentBanner.description, home.urgentBanner.descriptionBn)}
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <a
              href={`tel:${String(home.urgentBanner.phone || '+8801780800071').replace(/[^+\d]/g, '')}`}
              className="btn btn-light tabular-nums"
            >
              <span>{L(`Call ${home.urgentBanner.phone}`, `কল করুন ${home.urgentBanner.phone}`)}</span>
            </a>
            <Link to="/contact" className="btn btn-ghost-dark">
              <span>{L('Directions', 'অবস্থান দেখুন')}</span>
              <span className="btn-arrow" aria-hidden="true">↗</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Health Journal */}
      <section className="section-pad">
        <div className="container">
          <Reveal>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'flex-end',
                gap: 20,
                marginBottom: 24,
              }}
            >
              <div>
                <div className="eyebrow-row" style={{ marginBottom: 12 }}>
                  <span className="eyebrow-rule" />
                  <p className="eyebrow">
                    {pickSiteText(lang, home.journalHeader.eyebrow, home.journalHeader.eyebrowBn)}
                  </p>
                </div>
                <h2 className="section-heading">
                  {pickSiteText(lang, home.journalHeader.title, home.journalHeader.titleBn)}
                </h2>
              </div>
              <Link to="/blog" className="btn btn-secondary">
                <span>{L('Visit Blog & News', 'সব ব্লগ ও সংবাদ দেখুন')}</span>
                <span className="btn-arrow" aria-hidden="true">↗</span>
              </Link>
            </div>
          </Reveal>

          <div className="grid-3">
            {articles.slice(0, 3).map((article, idx) => (
              <Reveal key={article.slug} delay={idx * 80}>
                <Link to={`/blog/${article.slug}`} className="journal-card" style={{ height: '100%' }}>
                  <div className="journal-img-wrap">
                    <Img
                      src={article.image}
                      alt={article.title}
                    />
                  </div>
                  <div className="journal-card-body">
                    <p style={{ margin: 0, fontSize: 13, fontWeight: 500, color: 'var(--cerulean)' }}>
                      {localizeBlogCategory(article.category, lang)} · {article.date}
                    </p>
                    <h3 style={{ margin: 0, fontSize: 21, lineHeight: 1.28, color: 'var(--navy-deep)', flex: 1 }}>
                      {article.title}
                    </h3>
                    <span className="text-action-link" style={{ fontSize: 14, color: 'var(--berry)' }}>
                      <span>{L('Read story', 'বিস্তারিত পড়ুন')}</span>
                      <span aria-hidden="true">↗</span>
                    </span>
                  </div>
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Upgraded Hospital Location Split Card (Interactive Leaflet Map + Brand Info Pane) */}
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
