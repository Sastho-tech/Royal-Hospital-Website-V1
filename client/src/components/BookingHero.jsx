import { Link } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext.jsx';

const STEPS = [
  { en: '1. Choose care', bn: '১. ডাক্তার বা ডিপার্টমেন্ট' },
  { en: '2. Patient details', bn: '২. রোগীর তথ্য' },
  { en: '3. Review request', bn: '৩. তথ্য যাচাই' },
  { en: '4. Received', bn: '৪. অনুরোধ গৃহীত' },
];

/** Title and progress of the booking pages. */
export default function BookingHero({ step }) {
  const { L } = useLanguage();
  return (
    <section className="page-hero" style={{ paddingBottom: 24 }}>
      <div className="ambient-mesh" aria-hidden="true">
        <div className="ambient-orb ambient-orb-1" />
        <div className="ambient-orb ambient-orb-2" />
      </div>
      <div className="container" style={{ position: 'relative', zIndex: 1 }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            gap: 20,
            marginBottom: 20,
          }}
        >
          <div>
            <div className="eyebrow-row" style={{ marginBottom: 10 }}>
              <span className="eyebrow-rule" />
              <p className="eyebrow">
                {L(`Appointment Request · Step ${step} of 4`, `অ্যাপয়েন্টমেন্ট নিন · ধাপ ${step.toLocaleString('bn-BD')} / ৪`)}
              </p>
            </div>
            <h1 className="page-hero-title" style={{ margin: 0 }}>
              {L('Let’s schedule your visit.', 'আপনার অ্যাপয়েন্টমেন্ট বুক করুন।')}
            </h1>
          </div>
          <p className="section-lead" style={{ maxWidth: 420 }}>
            {L(
              'Choose your care and preferred date. Our coordination team will call to confirm.',
              'ডাক্তার বা ডিপার্টমেন্ট এবং পছন্দের তারিখ নির্বাচন করুন। আমাদের রিসেপশন টিম কল করে সিরিয়াল কনফার্ম করবে।'
            )}
            {step === 1 && (
              <>
                {' '}
                <Link to="/appointments/manage" className="booking-track-link">
                  {L('Already booked? Track it', 'আগেই বুক করেছেন? ট্র্যাক করুন')}
                </Link>
              </>
            )}
          </p>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            gap: 18,
          }}
        >
          {STEPS.map((item, idx) => {
            const active = idx + 1 <= step;
            return (
              <div key={item.en} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div
                  style={{
                    height: 4,
                    borderRadius: 99,
                    background: active
                      ? 'linear-gradient(90deg, var(--cerulean), var(--berry))'
                      : 'var(--border-blue)',
                    transition: 'background 0.25s ease',
                  }}
                />
                <span
                  style={{
                    fontSize: 13.5,
                    fontWeight: active ? 600 : 400,
                    color: active ? 'var(--navy-deep)' : 'var(--slate-muted)',
                  }}
                >
                  {L(item.en, item.bn)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
