import { useState } from 'react';
import { api } from '../api.js';
import HospitalLocationCard from '../components/HospitalLocationCard.jsx';
import Reveal from '../components/Reveal.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { pickSiteText, useSiteContent } from '../context/SiteContentContext.jsx';

export default function ContactPage() {
  const { lang, L } = useLanguage();
  const { content } = useSiteContent();
  const contact = content.contactPage;
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [topic, setTopic] = useState('General inquiry');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSending(true);
    try {
      const res = await api.createInquiry({ name, phone, topic, message });
      setSubmitted(res);
      setName('');
      setPhone('');
      setMessage('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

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
            <p className="eyebrow">
              {pickSiteText(lang, contact.heroEyebrow, contact.heroEyebrowBn)}
            </p>
          </div>
          <h1 className="page-hero-title">
            {pickSiteText(lang, contact.heroTitle, contact.heroTitleBn)}
          </h1>
          <p className="section-lead" style={{ maxWidth: 680 }}>
            {pickSiteText(lang, contact.heroDescription, contact.heroDescriptionBn)}
          </p>
        </div>
      </section>

      {/* Interactive Hospital Location Card */}
      <section className="section-pad-tight" style={{ paddingBottom: 0 }}>
        <div className="container">
          <Reveal>
            <HospitalLocationCard />
          </Reveal>
        </div>
      </section>

      <section className="tint-band section-pad">
        <div
          className="container"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))',
            gap: 28,
          }}
        >
          <Reveal direction="left">
            <div className="card" style={{ padding: 26, gap: 16, height: '100%' }}>
              <h2 style={{ margin: 0, fontSize: 28, color: 'var(--navy-deep)' }}>
                {pickSiteText(lang, contact.phoneCardTitle, contact.phoneCardTitleBn)}
              </h2>
              <div>
                <p className="eyebrow">{L('Appointments', 'অ্যাপয়েন্টমেন্ট')}</p>
                <a
                  href={`tel:${String(contact.phoneAppointments || '+8801780800071').replace(/[^+\d]/g, '')}`}
                  className="tabular-nums"
                  style={{ display: 'inline-block', margin: '4px 0 0', fontSize: 20, fontWeight: 700, color: 'var(--navy-deep)' }}
                >
                  {contact.phoneAppointments}
                </a>
              </div>
              <div>
                <p className="eyebrow">{L('Information desk', 'তথ্য ডেস্ক')}</p>
                <a
                  href={`tel:${String(contact.phoneInfo || '+8801314200607').replace(/[^+\d]/g, '')}`}
                  className="tabular-nums"
                  style={{ display: 'inline-block', margin: '4px 0 0', fontSize: 20, fontWeight: 700, color: 'var(--navy-deep)' }}
                >
                  {contact.phoneInfo}
                </a>
              </div>
              <div>
                <p className="eyebrow">{L('Email', 'ইমেইল')}</p>
                <p style={{ margin: '4px 0 0', fontSize: 16.5, color: 'var(--navy)' }}>{contact.email}</p>
              </div>
              <div>
                <p className="eyebrow">{L('Hours', 'সেবার সময়')}</p>
                <p style={{ margin: '4px 0 0', fontSize: 16.5, color: 'var(--berry)', fontWeight: 600 }}>
                  {pickSiteText(lang, contact.hoursText, contact.hoursTextBn)}
                </p>
              </div>
            </div>
          </Reveal>

          <Reveal direction="right" delay={100}>
            <form className="card" style={{ padding: 26, gap: 16, height: '100%' }} onSubmit={handleSubmit}>
              <h2 style={{ margin: 0, fontSize: 28, color: 'var(--navy-deep)' }}>
                {pickSiteText(lang, contact.formCardTitle, contact.formCardTitleBn)}
              </h2>

              {submitted ? (
                <div className="notice-box">
                  <strong style={{ color: 'var(--navy-deep)', fontSize: 16 }}>
                    {L(`Inquiry received (${submitted.reference})`, `আপনার বার্তা গৃহীত হয়েছে (${submitted.reference})`)}
                  </strong>
                  <p style={{ margin: 0, fontSize: 15, color: 'var(--slate-muted)' }}>
                    {L(
                      `Thank you, ${submitted.name}. Our team will get back to you on ${submitted.phone}.`,
                      `ধন্যবাদ, ${submitted.name}। আমাদের টিম শীঘ্রই ${submitted.phone} নম্বরে যোগাযোগ করবে।`
                    )}
                  </p>
                </div>
              ) : (
                <>
                  <div className="finder-field">
                    <label htmlFor="inq-name">{L('Your name *', 'আপনার নাম *')}</label>
                    <input
                      id="inq-name"
                      type="text"
                      className="input-control"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="finder-field">
                    <label htmlFor="inq-phone">{L('Mobile number *', 'মোবাইল নম্বর *')}</label>
                    <input
                      id="inq-phone"
                      type="tel"
                      className="input-control"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      required
                    />
                  </div>
                  <div className="finder-field">
                    <label htmlFor="inq-topic">{L('Topic', 'বিষয়')}</label>
                    <select
                      id="inq-topic"
                      className="select-control"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                    >
                      <option value="General inquiry">{L('General inquiry', 'সাধারণ তথ্য')}</option>
                      <option value="Doctor schedule">{L("Doctor's Chamber Time", 'ডাক্তারের চেম্বারের সময়')}</option>
                      <option value="Diagnostics & Ultrasound">{L('Diagnostic Services & Ultrasound', 'রোগ নির্ণয় সেবা ও আল্ট্রাসাউন্ড')}</option>
                      <option value="Feedback">{L('Feedback', 'মতামত')}</option>
                    </select>
                  </div>
                  <div className="finder-field">
                    <label htmlFor="inq-msg">{L('Message *', 'আপনার বার্তা *')}</label>
                    <textarea
                      id="inq-msg"
                      rows={4}
                      className="textarea-control"
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      required
                    />
                  </div>
                  {error && <p style={{ margin: 0, color: '#b42318', fontSize: 14.5 }}>{error}</p>}
                  <button type="submit" className="btn btn-primary" disabled={sending} style={{ width: 'fit-content' }}>
                    <span>{sending ? L('Sending...', 'পাঠানো হচ্ছে...') : L('Send inquiry', 'বার্তা পাঠান')}</span>
                    <span className="btn-arrow" aria-hidden="true">↗</span>
                  </button>
                </>
              )}
            </form>
          </Reveal>
        </div>
      </section>
    </div>
  );
}
