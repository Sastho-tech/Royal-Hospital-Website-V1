import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import BookingHero from '../components/BookingHero.jsx';
import DoctorPicker from '../components/DoctorPicker.jsx';
import { DayPicker, TimePicker } from '../components/SlotPicker.jsx';
import Turnstile from '../components/Turnstile.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { sasthoApi } from '../sasthoApi.js';
import { hospitalToday } from '../utils/hospitalDate.js';
import { localizeSpecialtyName } from '../utils/i18n.js';
import {
  daySerials,
  describeSasthoError,
  findSasthoDoctor,
  findWebsiteDoctor,
  formatDhakaTime,
  formatHospitalDate,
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
const NO_DAYS = {};
const KEEP_MS = 60_000;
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
  const [doctorId, setDoctorId] = useState('');
  const [days, setDays] = useState(NO_DAYS);
  const [date, setDate] = useState('');
  const [otherDate, setOtherDate] = useState('');
  const [serialId, setSerialId] = useState('');
  const [slotsVersion, setSlotsVersion] = useState(0);
  // Sastho allows 60 requests a minute, and a visitor may go back and forth between doctors
  const loadedDays = useRef(new Map());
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
  const week = Array.from({ length: 8 }, (_, i) => hospitalToday(Date.now() + i * DAY_MS));
  const dates = otherDate && !week.includes(otherDate) ? [...week, otherDate] : week;
  const doctorCards = doctors?.map((item) => {
    const website = findWebsiteDoctor(websiteDoctors, item);
    const name = (lang === 'bn' && website?.nameBn?.trim()) || website?.name || item.name.trim().replace(/\s+/g, ' ');
    const specialty = website
      ? (lang === 'bn' && website.specialtyBn?.trim()) || localizeSpecialtyName(website.specialty, lang)
      : item.designation;
    return {
      ...item,
      name,
      portrait: website?.portrait,
      detail: specialty,
      searchText: [name, item.name, website?.name, specialty, website?.specialty, item.designation]
        .join(' ')
        .toLowerCase(),
    };
  });
  // From the department search on the home page: its doctors come first.
  // Word beginnings match "Gynaecology" with "Gynae & OBS".
  const department = (searchParams.get('specialty') || '').toLowerCase().match(/\b[a-z]{5}/g) || [];
  if (department.length > 0) {
    const fits = (item) => department.some((start) => item.searchText.includes(start));
    doctorCards?.sort((a, b) => fits(b) - fits(a));
  }
  const doctor = doctorCards?.find((item) => item.doctorId === doctorId);
  const serials = days[date];
  const serial = serials?.find((item) => item.id === serialId);
  const daysLoaded = week.every((day) => days[day] !== undefined);
  const nothingFree = daysLoaded && dates.every((day) => days[day] && !days[day].some((item) => item.free));
  // A "Book" link of a doctor who takes no online bookings
  const linkedDoctor = websiteDoctors.find((item) => item.slug === linkedSlug);
  const notOnline = linkedDoctor && doctors && !findSasthoDoctor(doctors, linkedDoctor) ? linkedDoctor : null;
  const phone = normalizePhone(patient.phone);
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
      if (linked) setDoctorId(match?.doctorId || '');
    } catch (err) {
      setError(describeSasthoError(err, L));
    }
  }, [linkedSlug, L]);

  useEffect(() => {
    loadDoctors();
    // Changing the language must not reset the choice
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedSlug]);

  const shownDoctor = useRef('');
  shownDoctor.current = doctorId;
  const shownDate = useRef('');
  shownDate.current = date;

  const loadDay = useCallback((id, day) => {
    const key = `${id}|${day}`;
    const known = loadedDays.current.get(key);
    if (known && Date.now() - known.at < KEEP_MS) return known.answer;
    const answer = sasthoApi.getSlots(id, day).then((data) => daySerials(data.slots));
    loadedDays.current.set(key, { at: Date.now(), answer });
    answer.catch(() => loadedDays.current.delete(key));
    return answer;
  }, []);

  const chooseDay = (day, list) => {
    setDate(day);
    setSerialId(list?.find((item) => item.free)?.id || '');
  };

  // Loads the coming week of the doctor and opens the first day with a free serial
  useEffect(() => {
    setDays(NO_DAYS);
    setOtherDate('');
    chooseDay('');
    if (!doctorId) return undefined;
    let active = true;
    let failure = null;
    Promise.all(
      week.map((day) =>
        loadDay(doctorId, day)
          .catch((err) => {
            failure = err;
            return null;
          })
          .then((list) => {
            if (active) setDays((current) => ({ ...current, [day]: list }));
            return list;
          })
      )
    ).then((lists) => {
      if (!active) return;
      const first = lists.findIndex((list) => list?.some((item) => item.free));
      if (first >= 0) chooseDay(week[first], lists[first]);
      else if (failure) setError(describeSasthoError(failure, L));
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doctorId, slotsVersion]);

  const pickDay = async (day) => {
    setError('');
    chooseDay(day, days[day]);
    if (days[day]) return;
    const id = doctorId;
    try {
      const list = await loadDay(id, day);
      if (shownDoctor.current !== id) return;
      setDays((current) => ({ ...current, [day]: list }));
      if (shownDate.current === day) chooseDay(day, list);
    } catch (err) {
      setError(describeSasthoError(err, L));
    }
  };

  const reloadSlots = () => {
    loadedDays.current.clear();
    setSlotsVersion((version) => version + 1);
  };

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
      reloadSlots();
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
    if (!serial) return setError(L('Please choose a day and time.', 'দিন ও সময় নির্বাচন করুন।'));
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
      doctorChamberId: serial.doctorChamberId,
      slotId: serial.slotId,
      appointmentDate: date,
      visitType,
      selectedTime: serial.time,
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
        reloadSlots();
        setStep(1);
      }
    } finally {
      if (!otpRequired) renewCheck();
      setBusy(false);
    }
  };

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
            <div className="card booking-card">
              <section className="booking-block" aria-labelledby="booking-doctor-title">
                <h2 id="booking-doctor-title" className="booking-title">
                  {L('Choose your doctor', 'ডাক্তার নির্বাচন করুন')}
                </h2>
                {notOnline && !doctorId && (
                  <p className="leave-notice" role="status">
                    {L(
                      `${notOnline.name} cannot be booked online yet. Call 01780-800071, or choose another doctor.`,
                      `${notOnline.nameBn?.trim() || notOnline.name}-এর অনলাইন সিরিয়াল এখনো চালু নেই। 01780-800071 নম্বরে কল করুন অথবা অন্য ডাক্তার নির্বাচন করুন।`
                    )}
                  </p>
                )}
                <DoctorPicker
                  doctors={doctorCards}
                  value={doctorId}
                  onChange={(id) => {
                    setError('');
                    setDoctorId(id);
                  }}
                />
              </section>

              {doctor && (
                <>
                  <section className="booking-block" aria-labelledby="booking-day-title">
                    <h2 id="booking-day-title" className="booking-title">
                      {L('Pick a day', 'দিন নির্বাচন করুন')}
                    </h2>
                    <DayPicker dates={dates} days={days} value={date} today={today} onChange={pickDay} />
                    {!lastDate && (
                      <div className="finder-field">
                        <label htmlFor="sastho-date">{L('Or a later date', 'অথবা পরের কোনো তারিখ')}</label>
                        <input
                          id="sastho-date"
                          type="date"
                          className="input-control"
                          min={today}
                          value={otherDate}
                          onChange={(event) => {
                            const day = event.target.value;
                            setOtherDate(day);
                            if (day >= today) pickDay(day);
                          }}
                        />
                      </div>
                    )}
                    {nothingFree && (
                      <p className="leave-notice" role="status">
                        {L(
                          'This doctor has no free online serial on these days. Choose another doctor or call 01780-800071.',
                          'এই দিনগুলোতে এই ডাক্তারের কোনো খালি অনলাইন সিরিয়াল নেই। অন্য ডাক্তার নির্বাচন করুন অথবা 01780-800071 নম্বরে কল করুন।'
                        )}
                      </p>
                    )}
                  </section>

                  {!nothingFree && (
                    <section className="booking-block" aria-labelledby="booking-time-title">
                      <h2 id="booking-time-title" className="booking-title">
                        {L('Pick a time', 'সময় নির্বাচন করুন')}
                      </h2>
                      {serials?.some((item) => item.free) && (
                        <TimePicker serials={serials} value={serialId} onChange={setSerialId} />
                      )}
                      {serials && !serials.some((item) => item.free) && (
                        <p className="leave-notice" role="status">
                          {L(
                            'No free serial on this day. Please choose another date.',
                            'এই দিনে কোনো খালি সিরিয়াল নেই। অন্য তারিখ নির্বাচন করুন।'
                          )}
                        </p>
                      )}
                      {!serials && !error && (
                        <div className="booking-times" role="status" aria-label={L('Loading', 'লোড হচ্ছে')}>
                          {Array.from({ length: 12 }, (_, i) => (
                            <span key={i} className="booking-time booking-skeleton" />
                          ))}
                        </div>
                      )}
                    </section>
                  )}

                  <section className="booking-block" aria-labelledby="booking-visit-title">
                    <h2 id="booking-visit-title" className="booking-title">
                      {L('Visit type', 'ভিজিটের ধরন')}
                    </h2>
                    <div className="booking-visits" role="radiogroup" aria-labelledby="booking-visit-title">
                      {VISIT_TYPES.map((item) => {
                        const fee = doctor.chamber[item.fee];
                        return (
                          <label key={item.value} className="booking-visit">
                            <input
                              type="radio"
                              name="booking-visit"
                              className="sr-only"
                              checked={visitType === item.value}
                              onChange={() => setVisitType(item.value)}
                            />
                            <span>{L(item.en, item.bn)}</span>
                            {fee > 0 && <strong>৳{fee.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')}</strong>}
                          </label>
                        );
                      })}
                    </div>
                  </section>
                </>
              )}

              {errorLine}
              {error && (!doctors || doctorId) && (
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ alignSelf: 'flex-start' }}
                  onClick={() => {
                    setError('');
                    if (doctors) reloadSlots();
                    else loadDoctors();
                  }}
                >
                  {L('Try again', 'আবার চেষ্টা করুন')}
                </button>
              )}

              {doctor && !nothingFree && (
                <div className="booking-bar">
                  <p aria-live="polite">
                    {serial ? (
                      <>
                        <strong>
                          {formatHospitalDate(date, lang, { weekday: 'short', day: 'numeric', month: 'short' })} ·{' '}
                          {formatDhakaTime(serial.time, lang)}
                        </strong>
                        <span>{doctor.name}</span>
                      </>
                    ) : (
                      <span>{L('Choose a day and time', 'দিন ও সময় নির্বাচন করুন')}</span>
                    )}
                  </p>
                  <button type="button" className="btn btn-primary" disabled={!serial} onClick={goToPatient}>
                    <span>{L('Continue', 'এগিয়ে যান')}</span>
                    <span>→</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <form
              className="card booking-card"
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
            <div className="card booking-card" style={{ padding: 28, gap: 18 }}>
              <p className="eyebrow">{L('03. Review your request', '০৩. অ্যাপয়েন্টমেন্টের তথ্য যাচাই')}</p>
              <h2 style={{ margin: 0, fontSize: 30 }}>
                {L('Check your visit details', 'আপনার তথ্যগুলো একবার মিলিয়ে নিন')}
              </h2>

              <div className="notice-box" style={{ gap: 12 }}>
                <div>
                  <strong>{L('Doctor:', 'ডাক্তার:')}</strong> {doctor?.name}
                </div>
                <div>
                  <strong>{L('Date & time:', 'তারিখ ও সময়:')}</strong> {formatHospitalDate(date, lang)}
                  {serial && ` · ${formatDhakaTime(serial.time, lang)}`}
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
            <div className="card booking-card" style={{ padding: 28, gap: 18 }}>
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
                {doctor?.name || receipt.doctorName} · {formatHospitalDate(receipt.appointmentDate, lang)}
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
