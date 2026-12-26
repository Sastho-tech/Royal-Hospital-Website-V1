import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import { sasthoApi, sasthoEnabled } from '../sasthoApi.js';
import { hospitalToday } from '../utils/hospitalDate.js';
import { localizeAppointmentStatus } from '../utils/i18n.js';
import {
  describeSasthoError,
  describeSasthoStatus,
  formatDhakaTime,
  formatHospitalDate,
  normalizePhone,
} from '../utils/sastho.js';

export default function ManageAppointmentPage() {
  const { lang, L } = useLanguage();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const [reference, setReference] = useState(searchParams.get('ref') || location.state?.code || '');
  const [phone, setPhone] = useState(location.state?.phone || '');
  const [sasthoRequest, setSasthoRequest] = useState(null);
  const [appointment, setAppointment] = useState(null);
  const [newDate, setNewDate] = useState('');
  const [newTime, setNewTime] = useState('Morning');
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // The website's own references start with RYL-. Other codes come from Sastho.
  const isSasthoCode = (code) => sasthoEnabled && Boolean(code.trim()) && !/^RYL-/i.test(code.trim());

  const lookup = async (refId, refPhone = '') => {
    if (!refId.trim()) return;
    setError('');
    setMessage('');
    setAppointment(null);
    setSasthoRequest(null);
    if (isSasthoCode(refId)) {
      const mobile = normalizePhone(refPhone);
      if (!mobile) {
        setError(L('Please enter the mobile number used for the booking.', 'বুকিংয়ে দেওয়া মোবাইল নম্বরটি লিখুন।'));
        return;
      }
      try {
        const code = refId.trim().toUpperCase();
        setSasthoRequest(await sasthoApi.getStatus(code, mobile));
        api.recordSasthoRequest({ code, phone: mobile });
      } catch (err) {
        setError(describeSasthoError(err, L));
      }
      return;
    }
    try {
      const data = await api.getAppointment(refId.trim());
      setAppointment(data);
      setNewDate(data.preferredDate || '');
      setNewTime(data.preferredTime || 'Morning');
    } catch (err) {
      setAppointment(null);
      setError(err.message);
    }
  };

  useEffect(() => {
    const initial = searchParams.get('ref');
    if (initial) lookup(initial);
    else if (location.state?.code) lookup(location.state.code, location.state.phone);
  }, [searchParams]);

  const handleAction = async (action) => {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const updated = await api.updateAppointment(appointment.reference, {
        action,
        preferredDate: newDate,
        preferredTime: newTime,
        reason,
      });
      setAppointment(updated);
      setMessage(
        action === 'cancel'
          ? L(
              'Cancellation request received. Our team will update your booking.',
              'অ্যাপয়েন্টমেন্ট বাতিলের অনুরোধটি গৃহীত হয়েছে। আমাদের টিম আপনার বুকিং আপডেট করবে।'
            )
          : L(
              'Change request received. Our team will call to confirm your new time.',
              'সময় পরিবর্তনের অনুরোধটি গৃহীত হয়েছে। আমাদের টিম কল করে নতুন সময় কনফার্ম করবে।'
            )
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="section-pad">
      <div className="container" style={{ maxWidth: 820, display: 'flex', flexDirection: 'column', gap: 28 }}>
        <div>
          <p className="eyebrow" style={{ marginBottom: 12 }}>
            {L('View Appointment History', 'অ্যাপয়েন্টমেন্টের হিস্টোরি দেখুন')}
          </p>
          <h1 style={{ margin: '0 0 12px', fontSize: 44, lineHeight: 1.15 }}>
            {L('Review, change, or cancel a request.', 'অ্যাপয়েন্টমেন্ট দেখুন, পরিবর্তন বা বাতিল করুন।')}
          </h1>
          <p style={{ margin: 0, fontSize: 16, color: 'var(--slate-muted)' }}>
            {sasthoEnabled
              ? L(
                  'Enter the request code you got after booking (e.g. 8PUEWCMK) and your mobile number, or call +880 1780-800071.',
                  'বুকিংয়ের পর পাওয়া রিকোয়েস্ট কোড (যেমন: 8PUEWCMK) ও আপনার মোবাইল নম্বর লিখুন, অথবা +880 1780-800071 নম্বরে কল করুন।'
                )
              : L(
                  'Enter your appointment reference number (e.g. RYL-2026-K7PM-3XQD) or call +880 1780-800071.',
                  'আপনার অ্যাপয়েন্টমেন্ট রেফারেন্স নম্বর লিখুন (যেমন: RYL-2026-K7PM-3XQD) অথবা +880 1780-800071 নম্বরে কল করুন।'
                )}
          </p>
        </div>

        <form
          className="card"
          style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 16 }}
          onSubmit={(e) => {
            e.preventDefault();
            lookup(reference, phone);
          }}
        >
          <div className="finder-field">
            <label htmlFor="ref-input">
              {sasthoEnabled ? L('Request code', 'রিকোয়েস্ট কোড') : L('Reference number', 'রেফারেন্স নম্বর')}
            </label>
            <input
              id="ref-input"
              type="text"
              className="input-control"
              placeholder={sasthoEnabled ? '8PUEWCMK' : 'RYL-2026-XXXX-XXXX'}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </div>
          {sasthoEnabled && !/^RYL-/i.test(reference.trim()) && (
            <div className="finder-field">
              <label htmlFor="ref-phone">{L('Mobile number', 'মোবাইল নম্বর')}</label>
              <input
                id="ref-phone"
                type="tel"
                className="input-control"
                placeholder="017XXXXXXXX"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
          )}
          <button type="submit" className="btn btn-primary" style={{ minHeight: 49 }}>
            <span>{L('Find request', 'অ্যাপয়েন্টমেন্ট খুঁজুন')}</span>
            <span>↗</span>
          </button>
        </form>

        {error && <p style={{ margin: 0, color: '#b42318' }}>{error}</p>}
        {message && (
          <div className="notice-box">
            <strong style={{ color: 'var(--navy)' }}>{message}</strong>
          </div>
        )}

        {sasthoRequest && (
          <div className="card" style={{ padding: 26, gap: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <p className="eyebrow">
                  {L('Request code', 'রিকোয়েস্ট কোড')} · {sasthoRequest.requestCode}
                </p>
                <h2 style={{ margin: '6px 0 0', fontSize: 26 }}>{sasthoRequest.doctorName}</h2>
              </div>
              <span className="chip active" style={{ height: 'fit-content' }}>
                {describeSasthoStatus(sasthoRequest.status, L)}
              </span>
            </div>
            <div className="notice-box">
              <div>
                <strong>{L('Date & time:', 'তারিখ ও সময়:')}</strong> {formatHospitalDate(sasthoRequest.appointmentDate, lang)}
                {sasthoRequest.timeOf ? ` · ${formatDhakaTime(sasthoRequest.timeOf, lang)}` : ''}
              </div>
              {sasthoRequest.serialNo && (
                <div>
                  <strong>{L('Serial number:', 'সিরিয়াল নম্বর:')}</strong> {sasthoRequest.serialNo}
                </div>
              )}
              {sasthoRequest.statusReason && (
                <div>
                  <strong>{L('Reason:', 'কারণ:')}</strong> {sasthoRequest.statusReason}
                </div>
              )}
            </div>
            <p style={{ margin: 0, color: 'var(--slate-muted)' }}>
              {L('To change or cancel it, call +880 1780-800071.', 'পরিবর্তন বা বাতিল করতে +880 1780-800071 নম্বরে কল করুন।')}
            </p>
          </div>
        )}

        {appointment && (
          <div className="card" style={{ padding: 26, gap: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <p className="eyebrow">
                  {L('Reference', 'রেফারেন্স')} · {appointment.reference}
                </p>
                <h2 style={{ margin: '6px 0 0', fontSize: 26 }}>
                  {appointment.doctorName || appointment.specialty}
                </h2>
              </div>
              <span className="chip active" style={{ height: 'fit-content' }}>
                {localizeAppointmentStatus(appointment.status, lang)}
              </span>
            </div>

            <div className="notice-box">
              <div>
                <strong>{L('Patient:', 'রোগী:')}</strong> {appointment.patientName} ({appointment.patientPhone})
              </div>
              <div>
                <strong>{L('Preferred date:', 'পছন্দের তারিখ ও সময়:')}</strong> {appointment.preferredDate} ·{' '}
                {appointment.preferredTime === 'Morning'
                  ? L('Morning', 'সকাল')
                  : appointment.preferredTime === 'Afternoon'
                    ? L('Afternoon', 'বিকাল')
                    : L('No preference', 'যেকোনো সময়')}
              </div>
            </div>

            <div className="grid-2" style={{ gap: 20 }}>
              <div className="finder-field">
                <label htmlFor="new-date">{L('New preferred date', 'নতুন পছন্দের তারিখ')}</label>
                <input
                  id="new-date"
                  type="date"
                  className="input-control"
                  min={hospitalToday()}
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                />
              </div>
              <div className="finder-field">
                <label htmlFor="new-time">{L('New preferred time', 'নতুন পছন্দের সময়')}</label>
                <select
                  id="new-time"
                  className="select-control"
                  value={newTime}
                  onChange={(e) => setNewTime(e.target.value)}
                >
                  <option value="Morning">{L('Morning', 'সকাল')}</option>
                  <option value="Afternoon">{L('Afternoon', 'বিকাল')}</option>
                  <option value="No preference">{L('No preference', 'যেকোনো সময়')}</option>
                </select>
              </div>
            </div>

            <div className="finder-field">
              <label htmlFor="reason">{L('Reason for change or cancellation (optional)', 'পরিবর্তন বা বাতিলের কারণ (ঐচ্ছিক)')}</label>
              <input
                id="reason"
                type="text"
                className="input-control"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
              <button type="button" className="btn btn-primary" disabled={saving} onClick={() => handleAction('change')}>
                <span>{L('Request date/time change', 'তারিখ/সময় পরিবর্তনের অনুরোধ')}</span>
              </button>
              <button type="button" className="btn btn-outline" disabled={saving} onClick={() => handleAction('cancel')}>
                <span>{L('Request cancellation', 'বাতিলের অনুরোধ')}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
