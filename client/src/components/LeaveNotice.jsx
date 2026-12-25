import { useLanguage } from '../context/LanguageContext.jsx';
import { isOnLeave, upcomingLeaveDates } from '../utils/doctorSchedule.js';
import { hospitalToday } from '../utils/hospitalDate.js';

/** Tells patients when a doctor is away. Shows nothing for a doctor without leave. */
export default function LeaveNotice({ doctor }) {
  const { lang, L } = useLanguage();
  if (isOnLeave(doctor)) {
    return (
      <p className="leave-notice" role="status">
        {L(
          'This doctor is on leave and cannot be booked online. Please choose another doctor or call the hospital.',
          'এই ডাক্তার ছুটিতে আছেন, তাই এখন অনলাইনে অ্যাপয়েন্টমেন্ট নেওয়া যাচ্ছে না। অন্য ডাক্তার নির্বাচন করুন অথবা হাসপাতালে কল করুন।'
        )}
      </p>
    );
  }
  const dates = upcomingLeaveDates(doctor, hospitalToday());
  if (dates.length === 0) return null;
  const list = dates
    .map((date) =>
      new Date(`${date}T00:00:00Z`).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      })
    )
    .join(', ');
  return (
    <p className="leave-notice" role="status">
      {L(`Not available on: ${list}`, `যে তারিখে বসবেন না: ${list}`)}
    </p>
  );
}
