import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api.js';
import { useLanguage } from '../../context/LanguageContext.jsx';

export default function AdminInquiriesPage() {
  const { L } = useLanguage();
  const [inquiries, setInquiries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getAdminInquiries();
      setInquiries(res.inquiries || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="admin-panel-card">
      <div className="admin-panel-head">
        <div>
          <h3>
            {L('Contact Messages', 'যোগাযোগ বার্তা')} ({inquiries.length})
          </h3>
          <p>
            {L(
              'Messages sent through the contact form on the website',
              'ওয়েবসাইটের যোগাযোগ ফর্ম থেকে পাঠানো বার্তা'
            )}
          </p>
        </div>
        <button type="button" className="btn btn-outline admin-btn-sm" onClick={load} disabled={loading}>
          {loading ? L('Refreshing...', 'রিফ্রেশ হচ্ছে...') : L('Refresh', 'রিফ্রেশ')}
        </button>
      </div>

      {error && (
        <p className="admin-error-banner" role="alert">
          {error}
        </p>
      )}

      {inquiries.length === 0 ? (
        <p style={{ margin: 0, color: 'var(--slate-muted)' }}>
          {loading ? L('Loading messages...', 'বার্তা লোড হচ্ছে...') : L('No messages yet.', 'এখনো কোনো বার্তা নেই।')}
        </p>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{L('Received', 'তারিখ')}</th>
                <th>{L('Sender', 'প্রেরক')}</th>
                <th>{L('Topic', 'বিষয়')}</th>
                <th>{L('Message', 'বার্তা')}</th>
              </tr>
            </thead>
            <tbody>
              {inquiries.map((item) => (
                <tr key={item.reference}>
                  <td className="tabular-nums">
                    <div>{new Date(item.createdAt).toLocaleString()}</div>
                    <div className="admin-table-sub">{item.reference}</div>
                  </td>
                  <td>
                    <strong>{item.name}</strong>
                    <div className="admin-table-sub tabular-nums">
                      <a href={`tel:${item.phone.replace(/[^+\d]/g, '')}`}>{item.phone}</a>
                    </div>
                  </td>
                  <td>{item.topic}</td>
                  <td style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', minWidth: 240 }}>{item.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
