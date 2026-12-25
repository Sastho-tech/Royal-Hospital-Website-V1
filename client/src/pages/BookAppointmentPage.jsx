import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import LeaveNotice from '../components/LeaveNotice.jsx';
import { isOnLeave, upcomingLeaveDates } from '../utils/doctorSchedule.js';
import { hospitalToday } from '../utils/hospitalDate.js';
import { localizeDoctorStatus, localizeSpecialtyName } from '../utils/i18n.js';

const STEPS = [
  { en: '1. Choose care', bn: '১. ডাক্তার বা ডিপার্টমেন্ট' },
  { en: '2. Patient details', bn: '২. রোগীর তথ্য' },
  { en: '3. Review request', bn: '৩. তথ্য যাচাই' },
  { en: '4. Received', bn: '৪. নিশ্চিতকরণ' },
];

const TIME_OPTIONS = [
  { value: 'Morning', en: 'Morning', bn: 'সকাল' },
  { value: 'Afternoon', en: 'Afternoon', bn: 'বিকাল' },
  { value: 'No preference', en: 'No preference', bn: 'যেকোনো সময়' },
];

export default function BookAppointmentPage() {
  const { lang, L } = useLanguage();
  const [searchParams] = useSearchParams();
  const { key: visitKey } = useLocation();
  const requestedSpecialty = searchParams.get('specialty') || '';
  const [step, setStep] = useState(1);
  const [doctors, setDoctors] = useState([]);
  const [specialties, setSpecialties] = useState([]);

  const [careMode, setCareMode] = useState(requestedSpecialty ? 'specialty' : 'doctor');
  const [doctorSlug, setDoctorSlug] = useState(searchParams.get('doctor') || '');
  const [specialty, setSpecialty] = useState('');
  const [visitPreference, setVisitPreference] = useState('In-person hospital visit');
  const [preferredDate, setPreferredDate] = useState(() => hospitalToday(Date.now() + 24 * 60 * 60 * 1000));
  const [preferredTime, setPreferredTime] = useState('Morning');

  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [patientAddress, setPatientAddress] = useState('');
  const [patientAge, setPatientAge] = useState('');
  const [patientGender, setPatientGender] = useState('Male');
  const [createPatientAccount, setCreatePatientAccount] = useState(true);
  const [patientPassword, setPatientPassword] = useState('');
  const [patientConfirmPassword, setPatientConfirmPassword] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState(null);

  useEffect(() => {
    api.getDoctors().then((d) => setDoctors(d.doctors)).catch(() => {});
    api
      .getServices()
      .then((s) => {
        setSpecialties(s.specialties);
        // Links carry either the department's name or its filter label, e.g. "Heart care"
        const match = s.specialties.find((item) =>
          [item.name, item.filterTag].includes(requestedSpecialty)
        );
        if (match) setSpecialty(match.name);
      })
      .catch(() => {});
  }, [requestedSpecialty]);

  // Show the top of each new step
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current !== step) window.scrollTo({ top: 0, behavior: 'instant' });
    shownStep.current = step;
  }, [step]);

  // "Book an Appointment" in the menu starts again after a finished booking
  const finishedVisit = useRef('');
  useEffect(() => {
    if (finishedVisit.current && finishedVisit.current !== visitKey) {
      finishedVisit.current = '';
      setReceipt(null);
      setStep(1);
    }
  }, [visitKey]);

  const handleChooseCare = () => {
    if (careMode === 'doctor' && !selectedDoctor) {
      setError(L('Please choose a doctor.', 'অনুগ্রহ করে একজন ডাক্তার নির্বাচন করুন।'));
      return;
    }
    if (careMode === 'specialty' && !specialty) {
      setError(L('Please choose a department.', 'অনুগ্রহ করে একটি ডিপার্টমেন্ট নির্বাচন করুন।'));
      return;
    }
    if (!preferredDate || preferredDate < hospitalToday()) {
      setError(L('Please choose today or a future date.', 'আজকের অথবা পরের কোনো তারিখ নির্বাচন করুন।'));
      return;
    }
    if (careMode === 'doctor' && isOnLeave(selectedDoctor)) {
      setError(L('This doctor is on leave. Please choose another doctor.', 'এই ডাক্তার ছুটিতে আছেন। অন্য ডাক্তার নির্বাচন করুন।'));
      return;
    }
    if (
      careMode === 'doctor' &&
      upcomingLeaveDates(selectedDoctor, hospitalToday()).includes(preferredDate)
    ) {
      setError(
        L(
          'This doctor is not available on this date. Please choose another date.',
          'এই তারিখে ডাক্তার বসবেন না। অন্য তারিখ নির্বাচন করুন।'
        )
      );
      return;
    }
    setError('');
    setStep(2);
  };

  const selectedDoctor = doctors.find((d) => d.slug === doctorSlug);

  const handleSubmit = async () => {
    setError('');
    setSubmitting(true);
    try {
      const created = await api.createAppointment({
        careMode,
        doctorSlug: careMode === 'doctor' ? doctorSlug : null,
        doctorName: careMode === 'doctor' ? selectedDoctor?.name : null,
        specialty: careMode === 'specialty' ? specialty : selectedDoctor?.specialty,
        visitPreference,
        preferredDate,
        preferredTime,
        patientName,
        patientPhone,
        patientAddress,
        patientAge,
        patientGender,
        createPatientAccount,
        ...(createPatientAccount
          ? { patientPassword, patientConfirmPassword }
          : {}),
        notes,
      });
      setReceipt(created);
      window.dispatchEvent(new CustomEvent('royal:appointment-booked'));
      finishedVisit.current = visitKey;
      setStep(4);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const localizedTime = (val) => {
    const found = TIME_OPTIONS.find((t) => t.value === val);
    return found ? L(found.en, found.bn) : val;
  };

  const localizedVisitPref =
    visitPreference === 'Follow-up consultation'
      ? L('Follow-up consultation', 'ফলোআপ পরামর্শ')
      : L('In-person hospital visit', 'হাসপাতালে সরাসরি চেম্বার');

  const localizedGender =
    patientGender === 'Female'
      ? L('Female', 'মহিলা')
      : patientGender === 'Other'
        ? L('Other', 'অন্যান্য')
        : L('Male', 'পুরুষ');

  return (
    <div>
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
                  {L(`Appointment Request · Step ${step} of 4`, `অ্যাপয়েন্টমেন্ট নিন · ধাপ ${step} / ৪`)}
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

      <section className="section-pad-tight">
        <div className="container" style={{ maxWidth: 860 }}>
          {step === 1 && (
            <div className="card" style={{ padding: 28, gap: 18 }}>
              <p className="eyebrow">{L('01. Your care preference', '০১. ডাক্তার ও ডিপার্টমেন্ট নির্বাচন')}</p>
              <h2 style={{ margin: 0, fontSize: 30, color: 'var(--navy-deep)' }}>
                {L('Who would you like to see?', 'কোন ডাক্তার বা ডিপার্টমেন্টে দেখাতে চান?')}
              </h2>

              <div className="filter-chips">
                <button
                  type="button"
                  className={`chip ${careMode === 'doctor' ? 'active' : ''}`}
                  onClick={() => setCareMode('doctor')}
                >
                  {careMode === 'doctor'
                    ? L('✓  Choose a doctor', '✓  ডাক্তার নির্বাচন করুন')
                    : L('Choose a doctor', 'ডাক্তার নির্বাচন করুন')}
                </button>
                <button
                  type="button"
                  className={`chip ${careMode === 'specialty' ? 'active' : ''}`}
                  onClick={() => setCareMode('specialty')}
                >
                  {careMode === 'specialty'
                    ? L('✓  Select Your Department', '✓  আপনার ডিপার্টমেন্ট নির্বাচন করুন')
                    : L('Select Your Department', 'আপনার ডিপার্টমেন্ট নির্বাচন করুন')}
                </button>
              </div>

              {careMode === 'doctor' ? (
                <div className="finder-field">
                  <label htmlFor="doctor-select">{L('Find a Doctor', 'ডাক্তার খুঁজুন')}</label>
                  <select
                    id="doctor-select"
                    className="select-control"
                    value={doctorSlug}
                    onChange={(e) => setDoctorSlug(e.target.value)}
                  >
                    <option value="">{L('Select a doctor', 'ডাক্তার নির্বাচন করুন')}</option>
                    {doctors.map((doc) => (
                      <option key={doc.slug} value={doc.slug} disabled={isOnLeave(doc)}>
                        {doc.name}
                        {isOnLeave(doc) ? ` (${localizeDoctorStatus('On Leave', lang)})` : ''}
                      </option>
                    ))}
                  </select>
                  {selectedDoctor && (
                    <span style={{ fontSize: 12, color: 'var(--slate-muted)' }}>
                      {L('Selected', 'নির্বাচিত')} · {localizeSpecialtyName(selectedDoctor.specialty, lang)}
                    </span>
                  )}
                  <LeaveNotice doctor={selectedDoctor} />
                </div>
              ) : (
                <div className="finder-field">
                  <label htmlFor="specialty-select">{L('Select Your Department', 'আপনার ডিপার্টমেন্ট নির্বাচন করুন')}</label>
                  <select
                    id="specialty-select"
                    className="select-control"
                    value={specialty}
                    onChange={(e) => setSpecialty(e.target.value)}
                  >
                    <option value="">{L('Select a department', 'ডিপার্টমেন্ট নির্বাচন করুন')}</option>
                    {specialties.map((s) => (
                      <option key={s.slug} value={s.name}>
                        {localizeSpecialtyName(s, lang)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="notice-box">
                <strong style={{ fontSize: 14, color: 'var(--navy)' }}>
                  {L('Not sure who to choose?', 'কোন ডাক্তার দেখাবেন বুঝতে পারছেন না?')}
                </strong>
                <p style={{ margin: 0, fontSize: 14, color: 'var(--slate-muted)' }}>
                  {L(
                    'Select Your Department, or call 01780-800071 for help.',
                    'আপনার ডিপার্টমেন্ট নির্বাচন করুন অথবা সরাসরি 01780-800071 নম্বরে কল করে সাহায্য নিন।'
                  )}
                </p>
              </div>

              <div className="grid-2" style={{ gap: 20 }}>
                <div className="finder-field">
                  <label htmlFor="visit-pref">{L('Visit preference', 'ভিজিটের ধরন')}</label>
                  <select
                    id="visit-pref"
                    className="select-control"
                    value={visitPreference}
                    onChange={(e) => setVisitPreference(e.target.value)}
                  >
                    <option value="In-person hospital visit">
                      {L('In-person hospital visit', 'হাসপাতালে সরাসরি চেম্বার')}
                    </option>
                    <option value="Follow-up consultation">
                      {L('Follow-up consultation', 'ফলোআপ পরামর্শ')}
                    </option>
                  </select>
                </div>
                <div className="finder-field">
                  <label htmlFor="pref-date">{L('Preferred date', 'পছন্দের তারিখ')}</label>
                  <input
                    id="pref-date"
                    type="date"
                    className="input-control"
                    min={hospitalToday()}
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                  />
                  <span style={{ fontSize: 12, color: 'var(--slate-muted)' }}>
                    {L(
                      'Preferred date, not a confirmed slot.',
                      'পছন্দের তারিখ অনুযায়ী রিসেপশন থেকে অ্যাভেলেবেল সময় কনফার্ম করা হবে।'
                    )}
                  </span>
                </div>
              </div>

              <div className="finder-field">
                <label>{L('Preferred chamber time', 'পছন্দের চেম্বারের সময়')}</label>
                <div className="filter-chips">
                  {TIME_OPTIONS.map((t) => (
                    <button
                      key={t.value}
                      type="button"
                      className={`chip ${preferredTime === t.value ? 'active' : ''}`}
                      onClick={() => setPreferredTime(t.value)}
                    >
                      {preferredTime === t.value ? `✓  ${L(t.en, t.bn)}` : L(t.en, t.bn)}
                    </button>
                  ))}
                </div>
              </div>

              {error && <p role="alert" style={{ margin: 0, color: '#b42318', fontSize: 14 }}>{error}</p>}

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-primary" onClick={handleChooseCare}>
                  <span>{L('Continue to patient details', 'রোগীর তথ্য দিন')}</span>
                  <span>→</span>
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="card" style={{ padding: 28, gap: 18 }}>
              <p className="eyebrow">{L('02. Patient details & registration', '০২. রোগীর তথ্য ও রেজিস্ট্রেশন')}</p>
              <h2 style={{ margin: 0, fontSize: 32 }}>
                {L('Who is this visit for?', 'কোন রোগীর জন্য অ্যাপয়েন্টমেন্ট নিচ্ছেন?')}
              </h2>

              <div className="finder-field">
                <label htmlFor="patient-name">{L('Full name *', 'রোগীর পূর্ণ নাম *')}</label>
                <input
                  id="patient-name"
                  type="text"
                  className="input-control"
                  placeholder={L('Enter patient full name', 'রোগীর পূর্ণ নাম লিখুন')}
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                />
              </div>

              <div className="grid-2" style={{ gap: 20 }}>
                <div className="finder-field">
                  <label htmlFor="patient-phone">{L('Phone number *', 'মোবাইল নম্বর *')}</label>
                  <input
                    id="patient-phone"
                    type="tel"
                    className="input-control"
                    placeholder={L('e.g. 017XXXXXXXX', 'যেমন: 017XXXXXXXX')}
                    value={patientPhone}
                    onChange={(e) => setPatientPhone(e.target.value)}
                  />
                </div>
                <div className="finder-field">
                  <label htmlFor="patient-address">{createPatientAccount ? L('Address *', 'ঠিকানা *') : L('Address', 'ঠিকানা')}</label>
                  <input
                    id="patient-address"
                    type="text"
                    className="input-control"
                    placeholder={L('Village / Ward, Upazila, District', 'গ্রাম / ওয়ার্ড, উপজেলা, জেলা')}
                    value={patientAddress}
                    onChange={(e) => setPatientAddress(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid-2" style={{ gap: 20 }}>
                <div className="finder-field">
                  <label htmlFor="patient-age">{L('Age', 'বয়স')}</label>
                  <input
                    id="patient-age"
                    type="number"
                    min="0"
                    max="130"
                    className="input-control"
                    placeholder={L('e.g. 34', 'যেমন: ৩৪')}
                    value={patientAge}
                    onChange={(e) => setPatientAge(e.target.value)}
                  />
                </div>
                <div className="finder-field">
                  <label htmlFor="patient-gender">{L('Gender *', 'লিঙ্গ *')}</label>
                  <select
                    id="patient-gender"
                    className="select-control"
                    value={patientGender}
                    onChange={(e) => setPatientGender(e.target.value)}
                  >
                    <option value="Male">{L('Male', 'পুরুষ')}</option>
                    <option value="Female">{L('Female', 'মহিলা')}</option>
                    <option value="Other">{L('Other', 'অন্যান্য')}</option>
                  </select>
                </div>
              </div>

              <div className="notice-box" style={{ gap: 12 }}>
                <label className="admin-checkbox-row" style={{ fontSize: 14 }}>
                  <input
                    type="checkbox"
                    checked={createPatientAccount}
                    onChange={(e) => setCreatePatientAccount(e.target.checked)}
                  />
                  <span>
                    {L(
                      'Register my patient account for managing bookings (no OTP required)',
                      'অ্যাপয়েন্টমেন্টের হিস্টোরি দেখতে রোগী অ্যাকাউন্ট তৈরি করুন (কোনো OTP লাগবে না)'
                    )}
                  </span>
                </label>

                {createPatientAccount && (
                  <div className="grid-2" style={{ gap: 16 }}>
                    <div className="finder-field">
                      <label htmlFor="patient-password">{L('Password *', 'পাসওয়ার্ড *')}</label>
                      <input
                        id="patient-password"
                        type="password"
                        className="input-control"
                        placeholder={L('Minimum 6 characters', 'কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড')}
                        value={patientPassword}
                        onChange={(e) => setPatientPassword(e.target.value)}
                        autoComplete="new-password"
                      />
                    </div>
                    <div className="finder-field">
                      <label htmlFor="patient-confirm-password">{L('Confirm password *', 'পাসওয়ার্ড নিশ্চিত করুন *')}</label>
                      <input
                        id="patient-confirm-password"
                        type="password"
                        className="input-control"
                        placeholder={L('Re-enter password', 'পাসওয়ার্ডটি আবার লিখুন')}
                        value={patientConfirmPassword}
                        onChange={(e) => setPatientConfirmPassword(e.target.value)}
                        autoComplete="new-password"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="finder-field">
                <label htmlFor="patient-notes">{L('Reason for visit or notes (optional)', 'রোগের বিবরণ বা নোট (ঐচ্ছিক)')}</label>
                <textarea
                  id="patient-notes"
                  rows={3}
                  className="textarea-control"
                  placeholder={L('Briefly share symptoms or questions', 'সংক্ষেপে উপসর্গ বা কোনো প্রশ্ন থাকলে লিখুন')}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              {error && <p style={{ margin: 0, color: '#b42318', fontSize: 14 }}>{error}</p>}

              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}>
                <button type="button" className="btn btn-outline" onClick={() => setStep(1)}>
                  {L('← Back', '← পিছনে')}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    if (!patientName.trim() || !patientPhone.trim()) {
                      setError(
                        L(
                          'Please enter both patient full name and phone number.',
                          'অনুগ্রহ করে রোগীর পূর্ণ নাম এবং মোবাইল নম্বর লিখুন।'
                        )
                      );
                      return;
                    }
                    if (createPatientAccount) {
                      if (!patientAddress.trim()) {
                        setError(
                          L(
                            'Please enter patient address to complete registration.',
                            'রেজিস্ট্রেশন সম্পন্ন করতে রোগীর ঠিকানা লিখুন।'
                          )
                        );
                        return;
                      }
                      if (patientPassword.length < 6) {
                        setError(
                          L(
                            'Please choose a password with at least 6 characters.',
                            'কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।'
                          )
                        );
                        return;
                      }
                      if (patientPassword !== patientConfirmPassword) {
                        setError(L('Passwords do not match.', 'দুটি পাসওয়ার্ড মেলেনি।'));
                        return;
                      }
                    }
                    setError('');
                    setStep(3);
                  }}
                >
                  <span>{L('Review request', 'তথ্য যাচাই করুন')}</span>
                  <span>→</span>
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="card" style={{ padding: 28, gap: 18 }}>
              <p className="eyebrow">{L('03. Review your request', '০৩. অ্যাপয়েন্টমেন্টের তথ্য যাচাই')}</p>
              <h2 style={{ margin: 0, fontSize: 32 }}>
                {L('Check your visit details', 'আপনার তথ্যগুলো একবার মিলিয়ে নিন')}
              </h2>

              <div className="notice-box" style={{ gap: 12 }}>
                <div>
                  <strong>{L('Doctor / Department:', 'ডাক্তার / ডিপার্টমেন্ট:')}</strong>{' '}
                  {careMode === 'doctor' ? selectedDoctor?.name : localizeSpecialtyName(specialty, lang)}
                </div>
                <div>
                  <strong>{L('Visit preference:', 'ভিজিটের ধরন:')}</strong> {localizedVisitPref}
                </div>
                <div>
                  <strong>{L('Preferred date & time:', 'পছন্দের তারিখ ও সময়:')}</strong> {preferredDate} · {localizedTime(preferredTime)}
                </div>
                <div>
                  <strong>{L('Patient:', 'রোগী:')}</strong> {patientName} ({patientPhone})
                  {patientAge ? `, ${L('Age', 'বয়স')} ${patientAge}` : ''} · {localizedGender}
                </div>
                {patientAddress && (
                  <div>
                    <strong>{L('Address:', 'ঠিকানা:')}</strong> {patientAddress}
                  </div>
                )}
                {createPatientAccount && (
                  <div>
                    <strong>{L('Patient Account:', 'রোগী অ্যাকাউন্ট:')}</strong>{' '}
                    {L('Will be registered immediately (no OTP required)', 'সাথে সাথেই তৈরি হবে (কোনো OTP লাগবে না)')}
                  </div>
                )}
                {notes && (
                  <div>
                    <strong>{L('Notes:', 'নোট:')}</strong> {notes}
                  </div>
                )}
              </div>

              {error && <p style={{ margin: 0, color: '#b42318', fontSize: 14 }}>{error}</p>}

              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}>
                <button type="button" className="btn btn-outline" onClick={() => setStep(2)}>
                  {L('← Edit details', '← তথ্য পরিবর্তন করুন')}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={submitting}
                  onClick={handleSubmit}
                >
                  <span>
                    {submitting
                      ? L('Submitting...', 'সাবমিট হচ্ছে...')
                      : L('Submit appointment request', 'অ্যাপয়েন্টমেন্ট নিশ্চিত করুন')}
                  </span>
                  <span>↗</span>
                </button>
              </div>
            </div>
          )}

          {step === 4 && receipt && (
            <div className="card" style={{ padding: 28, gap: 18 }}>
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: '50%',
                  background: 'var(--bg-ice)',
                  color: 'var(--navy)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 24,
                  fontWeight: 700,
                }}
              >
                ✓
              </div>
              <p className="eyebrow">{L('Request received', 'অ্যাপয়েন্টমেন্ট অনুরোধ গৃহীত হয়েছে')}</p>
              <h2 style={{ margin: 0, fontSize: 34 }}>
                {L('We’ve received your request.', 'আপনার অ্যাপয়েন্টমেন্ট অনুরোধটি পেয়েছি।')}
              </h2>
              <p style={{ margin: 0, fontSize: 16, lineHeight: 1.7, color: 'var(--slate-muted)' }}>
                {lang === 'bn' ? (
                  <>
                    রেফারেন্স নম্বর: <strong style={{ color: 'var(--navy)' }}>{receipt.reference}</strong>।
                    আমাদের রিসেপশন টিম শীঘ্রই <strong>{receipt.patientPhone}</strong> নম্বরে কল করে ডাক্তার ও চেম্বারের সময় কনফার্ম করবে।
                  </>
                ) : (
                  <>
                    Reference number: <strong style={{ color: 'var(--navy)' }}>{receipt.reference}</strong>.
                    Our coordination team will call <strong>{receipt.patientPhone}</strong> to confirm
                    your doctor and appointment time.
                  </>
                )}
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
                <Link
                  to={`/appointments/manage?ref=${encodeURIComponent(receipt.reference)}`}
                  className="btn btn-outline"
                >
                  <span>{L('View Appointment History', 'অ্যাপয়েন্টমেন্টের হিস্টোরি দেখুন')}</span>
                  <span>↗</span>
                </Link>
                <Link to="/" className="btn btn-primary">
                  <span>{L('Return home', 'হোম পেজে ফিরুন')}</span>
                  <span>↗</span>
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
