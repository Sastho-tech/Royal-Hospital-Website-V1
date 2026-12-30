import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext.jsx';
import { describeSasthoStatus, formatDhakaTime, formatHospitalDate } from '../utils/sastho.js';
import { isOpenRequest, useLiveRequest } from '../utils/useLiveRequest.js';
import { DoctorFace } from './DoctorPicker.jsx';

const CODE_LENGTH = 6;
const RESEND_AFTER_MS = 60_000;

/** Doctor, day and time of a visit at a glance. */
export function VisitSummary({ doctor, date, time, serialNo, onChange }) {
  const { lang, L } = useLanguage();
  return (
    <div className="booking-visit-card">
      <div className="booking-visit-doctor">
        <DoctorFace doctor={doctor} />
        <span className="booking-doctor-text">
          <strong>{doctor.name}</strong>
          <span>{doctor.detail}</span>
        </span>
        {onChange && (
          <button type="button" className="booking-change" onClick={onChange}>
            {L('Change', 'পরিবর্তন')}
          </button>
        )}
      </div>
      <dl className="booking-when">
        <div>
          <dt>{L('Date', 'তারিখ')}</dt>
          <dd>{formatHospitalDate(date, lang)}</dd>
        </div>
        {time && (
          <div>
            <dt>{L('Time', 'সময়')}</dt>
            <dd>{formatDhakaTime(time, lang)}</dd>
          </div>
        )}
        {serialNo && (
          <div>
            <dt>{L('Serial', 'সিরিয়াল')}</dt>
            <dd>{serialNo.toUpperCase()}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

/** One real field drawn as six boxes, so pasting and the phone's SMS suggestion keep working. */
function CodeInput({ value, onChange }) {
  const { L } = useLanguage();
  return (
    <div className="booking-code">
      <input
        id="sastho-otp"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        aria-label={L('6-digit SMS code', '৬ সংখ্যার SMS কোড')}
        autoFocus
        value={value}
        onSelect={(event) => {
          // Typing always continues after the last digit
          const { length } = event.target.value;
          if (event.target.selectionStart === event.target.selectionEnd) event.target.setSelectionRange(length, length);
        }}
        onChange={(event) =>
          onChange(
            event.target.value
              .replace(/[০-৯]/g, (digit) => '০১২৩৪৫৬৭৮৯'.indexOf(digit))
              .replace(/\D/g, '')
              .slice(0, CODE_LENGTH)
          )
        }
      />
      {Array.from({ length: CODE_LENGTH }, (_, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={i === Math.min(value.length, CODE_LENGTH - 1) ? 'is-next' : undefined}
        >
          {value[i]}
        </span>
      ))}
    </div>
  );
}

/** Entering the SMS code, with a wait before another one can be sent. */
export function CodeStep({ phone, sentAt, value, onChange, canResend, onResend, onChangePhone }) {
  const { lang, L } = useLanguage();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const wait = Math.min(RESEND_AFTER_MS, sentAt + RESEND_AFTER_MS - now) / 1000;
  const seconds = Math.ceil(wait).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US');

  return (
    <>
      <p className="booking-hint" role="status">
        {L('Enter the 6-digit code sent to ', 'এই নম্বরে পাঠানো ৬ সংখ্যার কোডটি লিখুন: ')}
        <strong className="tabular-nums">{phone}</strong>
        {L('. It is valid for 5 minutes.', '। কোডটি ৫ মিনিট কার্যকর থাকবে।')}
      </p>
      <CodeInput value={value} onChange={onChange} />
      <div className="booking-code-help">
        <button type="button" className="booking-change" disabled={wait > 0 || !canResend} onClick={onResend}>
          {wait > 0
            ? L(`Send a new code in ${seconds}s`, `নতুন কোড পাঠানো যাবে ${seconds} সেকেন্ড পর`)
            : L('Send a new code', 'নতুন কোড পাঠান')}
        </button>
        <button type="button" className="booking-change" onClick={onChangePhone}>
          {L('Wrong number?', 'নম্বর ভুল?')}
        </button>
      </div>
    </>
  );
}

const CLOSED = ['REJECTED', 'EXPIRED', 'FAILED', 'CANCELLED'];

/** Says that nobody has to reload the page. */
function LiveNote({ request }) {
  const { L } = useLanguage();
  if (!isOpenRequest(request)) return null;
  return (
    <span className="booking-live">
      {L('This page updates by itself.', 'এই পেজ নিজে থেকেই আপডেট হবে।')}
    </span>
  );
}

function SmsNote({ request, phone }) {
  const { L } = useLanguage();
  if (request.status !== 'CONFIRMED' || !request.phoneVerified) return null;
  return (
    <p className="booking-hint">
      {L(
        `The hospital also sends an SMS with a link to your appointment to ${phone}.`,
        `আপনার অ্যাপয়েন্টমেন্টের লিংকসহ একটি SMS-ও ${phone} নম্বরে পাঠানো হয়।`
      )}
    </p>
  );
}

/** How far a request has come, for the tracking page. */
export function RequestTracker({ request: found, doctor, phone }) {
  const { L } = useLanguage();
  const request = useLiveRequest(found, phone);
  const confirmed = request.status === 'CONFIRMED';
  const closed = CLOSED.includes(request.status);
  const steps = [
    { state: 'is-done', title: L('Request received', 'অনুরোধ গৃহীত') },
    {
      state: confirmed ? 'is-done' : closed ? 'is-closed' : 'is-now',
      title: closed || confirmed ? describeSasthoStatus(request.status, L) : L('Hospital confirms', 'হাসপাতালের নিশ্চিতকরণ'),
      text:
        request.statusReason ||
        (confirmed || closed ? '' : L('The hospital will call you.', 'হাসপাতাল থেকে আপনাকে কল করা হবে।')),
    },
    !closed && {
      state: confirmed ? 'is-now' : '',
      title: L('Visit to the hospital', 'হাসপাতালে আসা'),
      text: request.serialNo ? `${L('Serial number:', 'সিরিয়াল নম্বর:')} ${request.serialNo.toUpperCase()}` : '',
    },
  ].filter(Boolean);
  return (
    <div className="card booking-card">
      <div className="booking-heading">
        <h2 className="booking-title">
          {L('Request', 'রিকোয়েস্ট')} <span className="tabular-nums">{request.requestCode}</span>
        </h2>
        <span role="status" className={`booking-waiting ${confirmed ? 'is-confirmed' : closed ? 'is-closed' : ''}`}>
          {confirmed
            ? L('Confirmed', 'নিশ্চিত হয়েছে')
            : closed
              ? L('Closed', 'বন্ধ')
              : L('Waiting for confirmation', 'নিশ্চিতকরণের অপেক্ষায়')}
        </span>
      </div>
      <VisitSummary doctor={doctor} date={request.appointmentDate} time={request.timeOf} />
      <ol className="booking-next booking-track">
        {steps.map(({ state, title, text }) => (
          <li key={title} className={state} aria-current={state === 'is-now' ? 'step' : undefined}>
            <strong>{title}</strong>
            {text && <span>{text}</span>}
          </li>
        ))}
      </ol>
      <LiveNote request={request} />
      <SmsNote request={request} phone={phone} />
      <p className="booking-hint">
        {L('To change or cancel it, call ', 'পরিবর্তন বা বাতিল করতে কল করুন: ')}
        <a href="tel:+8801780800071">+880 1780-800071</a>
      </p>
    </div>
  );
}

function CopyButton({ text }) {
  const { L } = useLanguage();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  // Missing on pages opened without https
  if (!navigator.clipboard) return null;
  return (
    <button
      type="button"
      className="btn btn-outline"
      onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true), () => {})}
    >
      <span aria-live="polite">{copied ? L('Copied', 'কপি হয়েছে') : L('Copy code', 'কোড কপি করুন')}</span>
    </button>
  );
}

/** Shown after a request was sent. It first waits for the hospital, then shows the answer. */
export function BookingReceipt({ receipt: sent, doctor, phone }) {
  const { L } = useLanguage();
  const receipt = useLiveRequest(sent, phone);
  const confirmed = receipt.status === 'CONFIRMED';
  const next = [
    [
      L('The hospital calls you', 'হাসপাতাল আপনাকে কল করবে'),
      L(`Keep ${phone} switched on.`, `${phone} নম্বরটি চালু রাখুন।`),
    ],
    [
      L('Your serial is confirmed', 'আপনার সিরিয়াল নিশ্চিত হবে'),
      L('The final time and serial number are set then.', 'তখন চূড়ান্ত সময় ও সিরিয়াল নম্বর ঠিক হবে।'),
    ],
    [
      L('Come to the hospital', 'হাসপাতালে আসুন'),
      L('Bring your earlier prescriptions and reports.', 'আগের প্রেসক্রিপশন ও রিপোর্ট সঙ্গে আনুন।'),
    ],
  ];
  // Not accepted, expired or cancelled
  if (!confirmed && !isOpenRequest(receipt)) return <RequestTracker request={receipt} doctor={doctor} phone={phone} />;
  return (
    <div className="card booking-card">
      <div className="booking-done">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m6.5 12.5 3.6 3.6 7.4-8" />
        </svg>
        <h2 role="status">
          {confirmed
            ? L('Your appointment is confirmed', 'আপনার অ্যাপয়েন্টমেন্ট নিশ্চিত হয়েছে')
            : L('We’ve received your request', 'আপনার অনুরোধটি পেয়েছি')}
        </h2>
        {!confirmed && (
          <span className="booking-waiting">{L('Waiting for confirmation', 'নিশ্চিতকরণের অপেক্ষায়')}</span>
        )}
        <LiveNote request={receipt} />
        <SmsNote request={receipt} phone={phone} />
      </div>

      <div className="booking-ticket">
        <div>
          <span>{L('Your request code', 'আপনার রিকোয়েস্ট কোড')}</span>
          <strong>{receipt.requestCode}</strong>
        </div>
        <CopyButton text={receipt.requestCode} />
        <p>
          {L(
            'Keep this code. To check the status later, open “Track Appointment” at the top of the website and enter it with your phone number.',
            'কোডটি রেখে দিন। পরে অবস্থা জানতে ওয়েবসাইটের উপরে “অ্যাপয়েন্টমেন্ট ট্র্যাক করুন” খুলে এই কোড ও মোবাইল নম্বর লিখুন।'
          )}
        </p>
      </div>

      <VisitSummary
        doctor={doctor}
        date={receipt.appointmentDate}
        time={receipt.timeOf}
        serialNo={confirmed ? receipt.serialNo : ''}
      />

      <section className="booking-block" aria-labelledby="booking-next-title">
        <h3 id="booking-next-title" className="booking-title">
          {L('What happens next', 'এরপর কী হবে')}
        </h3>
        <ol className="booking-next">
          {(confirmed ? next.slice(-1) : next).map(([title, text]) => (
            <li key={title}>
              <strong>{title}</strong>
              <span>{text}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className="booking-actions">
        <Link to="/" className="btn btn-outline">
          {L('Return home', 'হোম পেজে ফিরুন')}
        </Link>
        <Link to="/appointments/manage" state={{ code: receipt.requestCode, phone }} className="btn btn-primary">
          {L('Track Appointment', 'অ্যাপয়েন্টমেন্ট ট্র্যাক করুন')}
        </Link>
      </div>
    </div>
  );
}
