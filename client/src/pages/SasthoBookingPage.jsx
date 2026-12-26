import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import BookingHero from '../components/BookingHero.jsx';
import Turnstile from '../components/Turnstile.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { sasthoApi } from '../sasthoApi.js';
import { normalizeChamberDays } from '../utils/doctorSchedule.js';
import { hospitalToday } from '../utils/hospitalDate.js';
import { formatChamberSummaryLocalized } from '../utils/i18n.js';
import {
  describeSasthoError,
  findSasthoDoctor,
  findWebsiteDoctor,
  formatDhakaTime,
  freeSessions,
  normalizePhone,
} from '../utils/sastho.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const VISIT_TYPES = [
  { value: 'FIRST_VISIT', fee: 'newPatientFee', en: 'First visit', bn: 'প্রথমবার' },
  { value: 'OLD_VISIT', fee: 'oldPatientFee', en: 'Returning patient', bn: 'পুরাতন রোগী' },
  { value: 'FOLLOW_UP', fee: 'followUpFee', en: 'Follow-up / report', bn: 'ফলোআপ / রিপোর্ট দেখানো' },
];
/** crypto.randomUUID is missing on pages opened without https. */
function createKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

const EMPTY_PATIENT = { name: '', phone: '', age: '', gender: '', address: '', notes: '' };
const CHOOSE_AGAIN = ['SLOT_FULL', 'SLOT_TAKEN', 'SLOT_NOT_FOUND'];

export default function SasthoBookingPage({ initialOptions }) {
  const { lang, L } = useLanguage();
  const [searchParams] = useSearchParams();
  const { key: visitKey } = useLocation();
  const linkedSlug = searchParams.get('doctor') || '';

  const [otpRequired, setOtpRequired] = useState(initialOptions.otpRequired);
  const [step, setStep] = useState(1);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [doctors, setDoctors] = useState(null);
  const [websiteDoctors, setWebsiteDoctors] = useState([]);
  const [department, setDepartment] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState(() => hospitalToday(Date.now() + DAY_MS));
  const [sessions, setSessions] = useState(null);
  const [slotsVersion, setSlotsVersion] = useState(0);
  const [slotId, setSlotId] = useState('');
  const [time, setTime] = useState('');
  const [visitType, setVisitType] = useState('FIRST_VISIT');

  const [patient, setPatient] = useState(EMPTY_PATIENT);
  const [token, setToken] = useState('');
  const [checkVersion, setCheckVersion] = useState(0);
  const [otp, setOtp] = useState('');
  const [codeSentTo, setCodeSentTo] = useState('');
  const [receipt, setReceipt] = useState(null);
  const attempt = useRef(null);

  const today = hospitalToday();
  // Without an SMS code, Sastho accepts dates up to 7 days ahead
  const lastDate = otpRequired ? undefined : hospitalToday(Date.now() + 7 * DAY_MS);
  const doctor = doctors?.find((item) => item.doctorId === doctorId);
  const session = sessions?.find((item) => item.slotId === slotId);
  const websiteDoctor = doctor && findWebsiteDoctor(websiteDoctors, doctor);
  const phone = normalizePhone(patient.phone);
  const departments = [...new Set((doctors || []).map((item) => item.departmentName).filter(Boolean))].sort();
  const listedDoctors = (doctors || []).filter((item) => !department || item.departmentName === department);
  const visit = VISIT_TYPES.find((item) => item.value === visitType);

  const loadDoctors = useCallback(async () => {
    setError('');
    try {
      const [list, website] = await Promise.all([
        sasthoApi.getDoctors(),
        api.getDoctors().catch(() => ({ doctors: [] })),
      ]);
      const bookable = list.filter((item) => item.chamber);
      setDoctors(bookable);
      setWebsiteDoctors(website.doctors);
      // "Book" links on the website carry the website's own name for the doctor
      const linked = website.doctors.find((item) => item.slug === linkedSlug);
      const match = linked && findSasthoDoctor(bookable, linked);
      if (match) setDoctorId(match.doctorId);
    } catch (err) {
      setError(describeSasthoError(err, L));
    }
  }, [linkedSlug, L]);

  useEffect(() => {
    loadDoctors();
    // Changing the language must not reset the choice
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedSlug]);

  useEffect(() => {
    setSessions(null);
    setSlotId('');
    setTime('');
    if (!doctorId || !date) return undefined;
    let active = true;
    sasthoApi
      .getSlots(doctorId, date)
      .then((data) => {
        if (!active) return;
        const free = freeSessions(data.slots);
        setSessions(free);
        if (free.length === 1) setSlotId(free[0].slotId);
      })
      .catch((err) => active && setError(describeSasthoError(err, L)));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doctorId, date, slotsVersion]);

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
      setOtp('');
      setCodeSentTo('');
      setSlotsVersion((version) => version + 1);
      setStep(1);
    }
  }, [visitKey]);

  const changePatient = (field) => (event) => {
    const { value } = event.target;
    setPatient((current) => ({ ...current, [field]: value }));
  };

  /** A token works once, so every use needs a new check. */
  const renewCheck = () => {
    setToken('');
    setCheckVersion((version) => version + 1);
  };

  const refreshOptions = async () => {
    try {
      const options = await sasthoApi.getOptions();
      setOtpRequired(options.otpRequired);
    } catch {
      // Keep the current way of booking
    }
  };

  const goToPatient = () => {
    if (!doctor) return setError(L('Please choose a doctor.', 'অনুগ্রহ করে একজন ডাক্তার নির্বাচন করুন।'));
    if (!date || date < today || (lastDate && date > lastDate)) {
      return setError(
        lastDate
          ? L('Please choose a date within the next 7 days.', 'আগামী ৭ দিনের মধ্যে একটি তারিখ নির্বাচন করুন।')
          : L('Please choose today or a future date.', 'আজকের অথবা পরের কোনো তারিখ নির্বাচন করুন।')
      );
    }
    if (!session) return setError(L('Please choose a chamber time.', 'চেম্বারের সময় নির্বাচন করুন।'));
    setError('');
    return setStep(2);
  };

  const goToReview = () => {
    const age = Number(patient.age);
    if (patient.name.trim().length < 2) return setError(L('Please enter the patient’s full name.', 'রোগীর পূর্ণ নাম লিখুন।'));
    if (!phone) {
      return setError(L('Please enter a mobile number like 017XXXXXXXX.', 'সঠিক মোবাইল নম্বর লিখুন, যেমন 017XXXXXXXX।'));
    }
    if (patient.age === '' || !Number.isInteger(age) || age < 0 || age > 150) {
      return setError(L('Please enter the age in years (0 for a baby).', 'বয়স বছরে লিখুন (শিশুর বয়স ১ বছরের কম হলে 0)।'));
    }
    if (!patient.gender) return setError(L('Please choose the gender.', 'লিঙ্গ নির্বাচন করুন।'));
    setError('');
    return setStep(3);
  };

  const sendCode = async () => {
    setBusy(true);
    setError('');
    try {
      await sasthoApi.sendCode(phone, token);
      setCodeSentTo(phone);
      setOtp('');
    } catch (err) {
      setError(describeSasthoError(err, L));
      if (err.code === 'SMS_UNAVAILABLE') await refreshOptions();
    } finally {
      renewCheck();
      setBusy(false);
    }
  };

  const submit = async () => {
    setBusy(true);
    setError('');
    const details = {
      name: patient.name.trim(),
      phone,
      ageYear: Number(patient.age),
      gender: patient.gender,
      doctorId,
      doctorChamberId: session.doctorChamberId,
      slotId,
      appointmentDate: date,
      visitType,
      ...(time ? { selectedTime: time } : {}),
      ...(patient.address.trim() ? { address: patient.address.trim() } : {}),
      ...(patient.notes.trim() ? { patientNotes: patient.notes.trim() } : {}),
    };
    // Without an answer the request may still have arrived. The same key then
    // returns that request instead of making a second one.
    const fingerprint = JSON.stringify(details);
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, key: createKey() };
    }
    try {
      const created = await sasthoApi.createRequest(
        { ...details, ...(otpRequired ? { otp } : { turnstileToken: token }) },
        attempt.current.key
      );
      attempt.current = null;
      setReceipt(created);
      window.dispatchEvent(new CustomEvent('royal:appointment-booked'));
      finishedVisit.current = visitKey;
      setStep(4);
    } catch (err) {
      if (err.code !== 'NETWORK') attempt.current = null;
      setError(describeSasthoError(err, L));
      if (['OTP_EXPIRED', 'OTP_ATTEMPTS_EXCEEDED'].includes(err.code)) setCodeSentTo('');
      if (err.code === 'VERIFICATION_REQUIRED') await refreshOptions();
      if (CHOOSE_AGAIN.includes(err.code)) {
        setSlotsVersion((version) => version + 1);
        setStep(1);
      }
    } finally {
      if (!otpRequired) renewCheck();
      setBusy(false);
    }
  };

  const sessionLabel = (item) =>
    `${item.slotName} · ${formatDhakaTime(item.startTime, lang)} – ${formatDhakaTime(item.endTime, lang)}`;
  const timeLabel = time
    ? formatDhakaTime(time, lang)
    : L('First free serial', 'প্রথম খালি সিরিয়াল');
  const codeReady = codeSentTo === phone;
  const errorLine = error && (
    <p role="alert" style={{ margin: 0, color: '#b42318', fontSize: 14 }}>
      {error}
    </p>
  );

  return (
    <div>
      <BookingHero step={step} />

      <section className="section-pad-tight">
        <div className="container" style={{ maxWidth: 860 }}>
          {step === 1 && (
            <div className="card" style={{ padding: 28, gap: 18 }}>
              <p className="eyebrow">{L('01. Doctor and time', '০১. ডাক্তার ও সময়')}</p>
              <h2 style={{ margin: 0, fontSize: 30, color: 'var(--navy-deep)' }}>
                {L('Who would you like to see?', 'কোন ডাক্তার দেখাতে চান?')}
              </h2>

              <div className="grid-2" style={{ gap: 20 }}>
                <div className="finder-field">
                  <label htmlFor="sastho-department">{L('Department', 'ডিপার্টমেন্ট')}</label>
                  <select
                    id="sastho-department"
                    className="select-control"
                    value={department}
                    onChange={(event) => {
                      setDepartment(event.target.value);
                      if (event.target.value && doctor?.departmentName !== event.target.value) setDoctorId('');
                    }}
                  >
                    <option value="">{L('All departments', 'সব ডিপার্টমেন্ট')}</option>
                    {departments.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="finder-field">
                  <label htmlFor="sastho-doctor">{L('Doctor *', 'ডাক্তার *')}</label>
                  <select
                    id="sastho-doctor"
                    className="select-control"
                    value={doctorId}
                    disabled={!doctors}
                    onChange={(event) => setDoctorId(event.target.value)}
                  >
                    <option value="">
                      {doctors
                        ? L('Select a doctor', 'ডাক্তার নির্বাচন করুন')
                        : L('Loading doctors...', 'ডাক্তারের তালিকা লোড হচ্ছে...')}
                    </option>
                    {listedDoctors.map((item) => (
                      <option key={item.doctorId} value={item.doctorId}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                  {doctor && (
                    <span style={{ fontSize: 13, color: 'var(--slate-muted)' }}>
                      {[doctor.designation, doctor.departmentName].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid-2" style={{ gap: 20 }}>
                <div className="finder-field">
                  <label htmlFor="sastho-date">{L('Date *', 'তারিখ *')}</label>
                  <input
                    id="sastho-date"
                    type="date"
                    className="input-control"
                    min={today}
                    max={lastDate}
                    value={date}
                    onChange={(event) => setDate(event.target.value)}
                  />
                  {websiteDoctor && (
                    <span style={{ fontSize: 13, color: 'var(--slate-muted)' }}>
                      {L('Usual chamber days', 'সাধারণত বসেন')}:{' '}
                      {formatChamberSummaryLocalized(normalizeChamberDays(websiteDoctor.chamberDays), lang)}
                    </span>
                  )}
                </div>
                <div className="finder-field">
                  <label htmlFor="sastho-visit">{L('Visit type', 'ভিজিটের ধরন')}</label>
                  <select
                    id="sastho-visit"
                    className="select-control"
                    value={visitType}
                    onChange={(event) => setVisitType(event.target.value)}
                  >
                    {VISIT_TYPES.map((item) => {
                      const fee = doctor?.chamber?.[item.fee];
                      return (
                        <option key={item.value} value={item.value}>
                          {L(item.en, item.bn)}
                          {fee ? ` · ৳${fee}` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {doctor && date && !sessions && !error && (
                <p role="status" style={{ margin: 0, color: 'var(--slate-muted)' }}>
                  {L('Loading free serials...', 'খালি সিরিয়াল দেখা হচ্ছে...')}
                </p>
              )}
              {sessions?.length === 0 && (
                <p className="leave-notice" role="status">
                  {L(
                    'No free serial on this day. Please choose another date.',
                    'এই দিনে কোনো খালি সিরিয়াল নেই। অন্য তারিখ নির্বাচন করুন।'
                  )}
                </p>
              )}
              {sessions?.length > 0 && (
                <div className="grid-2" style={{ gap: 20 }}>
                  <div className="finder-field">
                    <label htmlFor="sastho-session">{L('Chamber time *', 'চেম্বারের সময় *')}</label>
                    <select
                      id="sastho-session"
                      className="select-control"
                      value={slotId}
                      onChange={(event) => {
                        setSlotId(event.target.value);
                        setTime('');
                      }}
                    >
                      <option value="">{L('Select a time', 'সময় নির্বাচন করুন')}</option>
                      {sessions.map((item) => (
                        <option key={item.slotId} value={item.slotId}>
                          {sessionLabel(item)}
                        </option>
                      ))}
                    </select>
                  </div>
                  {session && (
                    <div className="finder-field">
                      <label htmlFor="sastho-time">{L('Serial', 'সিরিয়াল')}</label>
                      <select
                        id="sastho-time"
                        className="select-control"
                        value={time}
                        onChange={(event) => setTime(event.target.value)}
                      >
                        <option value="">{L('First free serial', 'প্রথম খালি সিরিয়াল')}</option>
                        {session.free.map((item) => (
                          <option key={item.time} value={item.time}>
                            {formatDhakaTime(item.time, lang)}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              {errorLine}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
                {!doctors && error && (
                  <button type="button" className="btn btn-outline" onClick={loadDoctors}>
                    {L('Try again', 'আবার চেষ্টা করুন')}
                  </button>
                )}
                <button type="button" className="btn btn-primary" onClick={goToPatient}>
                  <span>{L('Continue to patient details', 'রোগীর তথ্য দিন')}</span>
                  <span>→</span>
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <form
              className="card"
              style={{ padding: 28, gap: 18 }}
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                goToReview();
              }}
            >
              <p className="eyebrow">{L('02. Patient details', '০২. রোগীর তথ্য')}</p>
              <h2 style={{ margin: 0, fontSize: 30 }}>{L('Who is the visit for?', 'কার জন্য অ্যাপয়েন্টমেন্ট?')}</h2>

              <div className="grid-2" style={{ gap: 20 }}>
                <div className="finder-field">
                  <label htmlFor="sastho-name">{L('Full name *', 'রোগীর পূর্ণ নাম *')}</label>
                  <input
                    id="sastho-name"
                    type="text"
                    className="input-control"
                    maxLength={200}
                    autoComplete="name"
                    value={patient.name}
                    onChange={changePatient('name')}
                  />
                </div>
                <div className="finder-field">
                  <label htmlFor="sastho-phone">{L('Mobile number *', 'মোবাইল নম্বর *')}</label>
                  <input
                    id="sastho-phone"
                    type="tel"
                    className="input-control"
                    placeholder="017XXXXXXXX"
                    autoComplete="tel"
                    value={patient.phone}
                    onChange={changePatient('phone')}
                  />
                </div>
                <div className="finder-field">
                  <label htmlFor="sastho-age">{L('Age in years *', 'বয়স (বছর) *')}</label>
                  <input
                    id="sastho-age"
                    type="number"
                    min="0"
                    max="150"
                    className="input-control"
                    value={patient.age}
                    onChange={changePatient('age')}
                  />
                </div>
                <div className="finder-field">
                  <label htmlFor="sastho-gender">{L('Gender *', 'লিঙ্গ *')}</label>
                  <select
                    id="sastho-gender"
                    className="select-control"
                    value={patient.gender}
                    onChange={changePatient('gender')}
                  >
                    <option value="">{L('Select', 'নির্বাচন করুন')}</option>
                    <option value="male">{L('Male', 'পুরুষ')}</option>
                    <option value="female">{L('Female', 'মহিলা')}</option>
                  </select>
                </div>
              </div>

              <div className="finder-field">
                <label htmlFor="sastho-address">{L('Address (optional)', 'ঠিকানা (ঐচ্ছিক)')}</label>
                <input
                  id="sastho-address"
                  type="text"
                  className="input-control"
                  maxLength={500}
                  value={patient.address}
                  onChange={changePatient('address')}
                />
              </div>
              <div className="finder-field">
                <label htmlFor="sastho-notes">{L('Reason for visit (optional)', 'রোগের বিবরণ (ঐচ্ছিক)')}</label>
                <textarea
                  id="sastho-notes"
                  rows={3}
                  className="textarea-control"
                  maxLength={500}
                  value={patient.notes}
                  onChange={changePatient('notes')}
                />
              </div>

              {errorLine}
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}>
                <button type="button" className="btn btn-outline" onClick={() => setStep(1)}>
                  {L('← Back', '← পিছনে')}
                </button>
                <button type="submit" className="btn btn-primary">
                  <span>{L('Review request', 'তথ্য যাচাই করুন')}</span>
                  <span>→</span>
                </button>
              </div>
            </form>
          )}

          {step === 3 && (
            <div className="card" style={{ padding: 28, gap: 18 }}>
              <p className="eyebrow">{L('03. Review your request', '০৩. অ্যাপয়েন্টমেন্টের তথ্য যাচাই')}</p>
              <h2 style={{ margin: 0, fontSize: 30 }}>
                {L('Check your visit details', 'আপনার তথ্যগুলো একবার মিলিয়ে নিন')}
              </h2>

              <div className="notice-box" style={{ gap: 12 }}>
                <div>
                  <strong>{L('Doctor:', 'ডাক্তার:')}</strong> {doctor?.name}
                </div>
                <div>
                  <strong>{L('Date & time:', 'তারিখ ও সময়:')}</strong> {date} · {session && sessionLabel(session)} ·{' '}
                  {timeLabel}
                </div>
                <div>
                  <strong>{L('Visit type:', 'ভিজিটের ধরন:')}</strong> {L(visit.en, visit.bn)}
                  {doctor?.chamber?.[visit.fee] ? ` · ৳${doctor.chamber[visit.fee]}` : ''}
                </div>
                <div>
                  <strong>{L('Patient:', 'রোগী:')}</strong> {patient.name.trim()} ({phone}), {L('Age', 'বয়স')} {patient.age} ·{' '}
                  {patient.gender === 'female' ? L('Female', 'মহিলা') : L('Male', 'পুরুষ')}
                </div>
                {patient.address.trim() && (
                  <div>
                    <strong>{L('Address:', 'ঠিকানা:')}</strong> {patient.address}
                  </div>
                )}
                {patient.notes.trim() && (
                  <div>
                    <strong>{L('Notes:', 'নোট:')}</strong> {patient.notes}
                  </div>
                )}
              </div>

              {otpRequired ? (
                <p style={{ margin: 0, color: 'var(--slate-muted)' }}>
                  {codeReady
                    ? L(
                        `We sent a 6-digit code to ${phone}. It is valid for 5 minutes.`,
                        `${phone} নম্বরে ৬ সংখ্যার একটি কোড পাঠানো হয়েছে। কোডটি ৫ মিনিট কার্যকর থাকবে।`
                      )
                    : L(
                        `We will send an SMS code to ${phone} to confirm your number.`,
                        `আপনার নম্বর নিশ্চিত করতে ${phone} নম্বরে একটি SMS কোড পাঠানো হবে।`
                      )}
                </p>
              ) : (
                <p style={{ margin: 0, color: 'var(--slate-muted)' }}>
                  {L(
                    'The hospital will call you to confirm. The serial is not held until then.',
                    'হাসপাতাল থেকে কল করে নিশ্চিত করা হবে। তার আগে সিরিয়ালটি আপনার জন্য রাখা থাকবে না।'
                  )}
                </p>
              )}

              {otpRequired && codeReady && (
                <div className="finder-field">
                  <label htmlFor="sastho-otp">{L('SMS code *', 'SMS কোড *')}</label>
                  <input
                    id="sastho-otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    className="input-control"
                    value={otp}
                    onChange={(event) =>
                      setOtp(
                        event.target.value
                          .replace(/[০-৯]/g, (digit) => '০১২৩৪৫৬৭৮৯'.indexOf(digit))
                          .replace(/\D/g, '')
                          .slice(0, 6)
                      )
                    }
                  />
                </div>
              )}

              <Turnstile
                key={checkVersion}
                lang={lang}
                onToken={setToken}
                onError={() =>
                  setError(
                    L(
                      'The security check could not load. Please reload the page or call the hospital.',
                      'নিরাপত্তা যাচাই লোড হয়নি। পেজটি রিলোড করুন অথবা হাসপাতালে কল করুন।'
                    )
                  )
                }
              />

              {errorLine}
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 16 }}>
                <button type="button" className="btn btn-outline" disabled={busy} onClick={() => setStep(2)}>
                  {L('← Edit details', '← তথ্য পরিবর্তন করুন')}
                </button>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                  {otpRequired && (
                    <button
                      type="button"
                      className={`btn ${codeReady ? 'btn-outline' : 'btn-primary'}`}
                      disabled={busy || !token}
                      onClick={sendCode}
                    >
                      {codeReady ? L('Send a new code', 'নতুন কোড পাঠান') : L('Send SMS code', 'SMS কোড পাঠান')}
                    </button>
                  )}
                  {(!otpRequired || codeReady) && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={busy || (otpRequired ? otp.length !== 6 : !token)}
                      onClick={submit}
                    >
                      {busy
                        ? L('Submitting...', 'সাবমিট হচ্ছে...')
                        : L('Submit appointment request', 'অ্যাপয়েন্টমেন্টের অনুরোধ পাঠান')}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {step === 4 && receipt && (
            <div className="card" style={{ padding: 28, gap: 18 }}>
              <p className="eyebrow">{L('Request received', 'অ্যাপয়েন্টমেন্ট অনুরোধ গৃহীত হয়েছে')}</p>
              <h2 style={{ margin: 0, fontSize: 32 }}>
                {L('We’ve received your request.', 'আপনার অ্যাপয়েন্টমেন্ট অনুরোধটি পেয়েছি।')}
              </h2>
              <div className="notice-box" style={{ gap: 8 }}>
                <span>{L('Your request code', 'আপনার রিকোয়েস্ট কোড')}</span>
                <strong className="tabular-nums" style={{ fontSize: 28, letterSpacing: '0.08em', color: 'var(--navy)' }}>
                  {receipt.requestCode}
                </strong>
                <span>
                  {L(
                    'Keep this code. You need it with your phone number to check the status.',
                    'কোডটি রেখে দিন। অবস্থা জানতে এই কোড ও মোবাইল নম্বর লাগবে।'
                  )}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: 16, lineHeight: 1.7, color: 'var(--slate-muted)' }}>
                {receipt.doctorName} · {receipt.appointmentDate}
                {receipt.timeOf ? ` · ${formatDhakaTime(receipt.timeOf, lang)}` : ''}
                <br />
                {L(
                  `This is not confirmed yet. The hospital will contact ${phone}.`,
                  `এটি এখনো নিশ্চিত হয়নি। হাসপাতাল থেকে ${phone} নম্বরে যোগাযোগ করা হবে।`
                )}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
                <Link
                  to="/appointments/manage"
                  state={{ code: receipt.requestCode, phone }}
                  className="btn btn-outline"
                >
                  {L('Check the status', 'অবস্থা দেখুন')}
                </Link>
                <Link to="/" className="btn btn-primary">
                  {L('Return home', 'হোম পেজে ফিরুন')}
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
