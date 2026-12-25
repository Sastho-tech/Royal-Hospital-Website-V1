import { Link } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext.jsx';

export default function NotFoundPage() {
  const { L } = useLanguage();
  return (
    <section className="section-pad">
      <div className="container card" style={{ maxWidth: 720, gap: 16 }}>
        <h1 style={{ margin: 0, fontSize: 32 }}>{L('Page not found', 'পেজটি পাওয়া যায়নি')}</h1>
        <p style={{ margin: 0, color: 'var(--slate-muted)' }}>
          {L(
            'This page does not exist or has moved.',
            'এই পেজটি নেই অথবা সরিয়ে নেওয়া হয়েছে।'
          )}
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          <Link to="/" className="btn btn-primary">{L('Return home', 'হোম পেজে ফিরুন')}</Link>
          <Link to="/doctors" className="btn btn-outline">{L('Find a Doctor', 'ডাক্তার খুঁজুন')}</Link>
        </div>
      </div>
    </section>
  );
}
