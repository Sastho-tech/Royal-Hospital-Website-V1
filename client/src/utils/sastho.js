const TITLES = new Set([
  'dr', 'prof', 'professor', 'associate', 'assistant', 'asst', 'assoc', 'md', 'mohammad', 'mohammed', 'mst',
]);

/** Accepts +880, spaces and Bangla digits. Returns 01XXXXXXXXX, or '' when it is not a mobile number. */
export function normalizePhone(value) {
  const digits = String(value || '')
    .replace(/[০-৯]/g, (digit) => '০১২৩৪৫৬৭৮৯'.indexOf(digit))
    .replace(/\D/g, '')
    .replace(/^(00)?88(?=01)/, '');
  return /^01\d{9}$/.test(digits) ? digits : '';
}

function nameWords(name) {
  return String(name || '')
    .toLowerCase()
    .split(/[^\p{L}\p{M}]+/u)
    .filter((word) => word && !TITLES.has(word));
}

/**
 * Finds the entry with the same person's name. Titles and extra names may differ between the
 * website and Sastho. Returns null unless exactly one matches, so nobody gets the wrong doctor.
 */
export function findByDoctorName(list, name) {
  const wanted = nameWords(name);
  if (wanted.length === 0) return null;
  const matches = list.filter((item) => {
    const words = nameWords(item.name);
    const [short, long] = words.length < wanted.length ? [words, wanted] : [wanted, words];
    const same = short.every((word) => long.includes(word));
    return same && (short.length >= 2 || (short.length === 1 && long.length === 1));
  });
  return matches.length === 1 ? matches[0] : null;
}

/** Links made before the admin portal had a field for them: website slug to Sastho doctorId. */
const LINKED_DOCTORS = {
  'dr-md-badrul-alam': 'cmphvao6p01qz0jpp3fb7slgq', // Asstt. Prof. DR. MD BODRUL ALAM
  'dr-imran-hossain-malitha': 'cmphvao6p01r10jpp8fist0rc', // Dr. Imran Hossen Malitha
  'dr-md-shawkat-sharif': 'cmphvao6p01qx0jpp56eudtc8', // Asstt. Prof. Dr. Md. Shaukat Sharif
  'dr-md-mosidul-haque': 'cmphvao6p01qv0jppdoezyw75', // Dr. Md Moshidul Hoque
  'dr-md-muzakkir-rahman-piyas': 'cmphvdo6501rd0jpp70j5thak', // Dr. Muzakkir Rahman (Pias)
  'dr-md-tahidul-islam-roni': 'cmphvdo6501rb0jpp4xpa55sk', // Dr. Tahidul Islam Rony
  'dr-sheikh-md-ruhul-amin': 'cmphvdo6501r90jppnitmz3tw', // DR. S M RUHUL AMIN
};

/** The link chosen in the admin portal comes first. Without one, the name decides. */
function linkedId(websiteDoctor) {
  return websiteDoctor.sasthoDoctorId || LINKED_DOCTORS[websiteDoctor.slug] || '';
}

export function findSasthoDoctor(sasthoDoctors, websiteDoctor) {
  // A chosen doctor who is gone must not turn into somebody with a similar name
  if (websiteDoctor.sasthoDoctorId) {
    return sasthoDoctors.find((item) => item.doctorId === websiteDoctor.sasthoDoctorId) || null;
  }
  return (
    sasthoDoctors.find((item) => item.doctorId === linkedId(websiteDoctor)) ||
    findByDoctorName(sasthoDoctors, websiteDoctor.name)
  );
}

export function findWebsiteDoctor(websiteDoctors, sasthoDoctor) {
  return (
    websiteDoctors.find((item) => linkedId(item) === sasthoDoctor.doctorId) ||
    findByDoctorName(websiteDoctors.filter((item) => !item.sasthoDoctorId), sasthoDoctor.name)
  );
}

/** All serials of a day in order of time, without the ones that have already passed. */
export function daySerials(slots, now = Date.now()) {
  return (slots || [])
    .flatMap((slot) =>
      (slot.timeSlots || []).map(({ time, isAvailable }) => ({
        id: `${slot.slotId}|${time}`,
        time,
        free: Boolean(isAvailable),
        slotId: slot.slotId,
        doctorChamberId: slot.doctorChamberId,
      }))
    )
    .filter((serial) => new Date(serial.time).getTime() > now)
    .sort((a, b) => new Date(a.time) - new Date(b.time));
}

/** Bangladesh is a whole number of hours from UTC, so the hours start together. */
export function groupByHour(serials) {
  const hours = new Map();
  for (const serial of serials) {
    const start = new Date(serial.time);
    start.setUTCMinutes(0, 0, 0);
    const key = start.toISOString();
    if (!hours.has(key)) hours.set(key, { key, start: key, free: 0, serials: [] });
    const hour = hours.get(key);
    hour.serials.push(serial);
    if (serial.free) hour.free += 1;
  }
  return [...hours.values()];
}

const locale = (lang) => (lang === 'bn' ? 'bn-BD' : 'en-US');

/** Clock time at the hospital, whatever the visitor's own time zone is. */
export function formatDhakaTime(iso, lang = 'en', parts = { hour: 'numeric', minute: '2-digit' }) {
  return new Date(iso).toLocaleTimeString(locale(lang), { ...parts, timeZone: 'Asia/Dhaka' });
}

/** A YYYY-MM-DD date in words, so that day and month cannot be mixed up. */
export function formatHospitalDate(
  date,
  lang = 'en',
  parts = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }
) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(locale(lang), { ...parts, timeZone: 'UTC' });
}

const ERRORS = {
  NETWORK: ['No answer from the booking service. Please check your connection and try again.', 'বুকিং সার্ভিস থেকে উত্তর আসেনি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।'],
  BAD_REQUEST: ['Please check the details and the date, then try again.', 'তথ্য ও তারিখ ঠিক আছে কি না দেখে আবার চেষ্টা করুন।'],
  VERIFICATION_REQUIRED: ['Please confirm your phone number with an SMS code.', 'SMS কোড দিয়ে আপনার মোবাইল নম্বর নিশ্চিত করুন।'],
  SLOT_FULL: ['This session is full. Please choose another time.', 'এই সময়ের সব সিরিয়াল শেষ। অন্য সময় নির্বাচন করুন।'],
  SLOT_TAKEN: ['Someone just took this serial. Please choose another time.', 'এই সিরিয়ালটি এইমাত্র অন্য কেউ নিয়েছেন। অন্য সময় নির্বাচন করুন।'],
  SLOT_NOT_FOUND: ['The doctor’s schedule has changed. Please choose a time again.', 'ডাক্তারের সময়সূচি বদলেছে। আবার সময় নির্বাচন করুন।'],
  INVALID_OTP: ['The SMS code is not correct.', 'SMS কোডটি সঠিক নয়।'],
  OTP_EXPIRED: ['The SMS code has expired. Please get a new one.', 'SMS কোডের মেয়াদ শেষ। নতুন কোড নিন।'],
  OTP_ATTEMPTS_EXCEEDED: ['Too many wrong codes. Please get a new one.', 'অনেকবার ভুল কোড দেওয়া হয়েছে। নতুন কোড নিন।'],
  ACCOUNT_LOCKED: ['Too many wrong codes for this phone number. Please call the hospital.', 'এই নম্বরে অনেকবার ভুল কোড দেওয়া হয়েছে। হাসপাতালে কল করুন।'],
  BOT_CHECK_FAILED: ['The security check failed. Please try again.', 'নিরাপত্তা যাচাই সফল হয়নি। আবার চেষ্টা করুন।'],
  OPEN_REQUEST_LIMIT: ['This phone number already has a request waiting. The hospital will call you.', 'এই নম্বর থেকে আগেই একটি অনুরোধ করা আছে। হাসপাতাল থেকে আপনাকে কল করা হবে।'],
  RATE_LIMIT_EXCEEDED: ['Too many requests. Please try again later or call the hospital.', 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে চেষ্টা করুন অথবা হাসপাতালে কল করুন।'],
  SMS_UNAVAILABLE: ['The SMS code could not be sent. Please try again.', 'SMS কোড পাঠানো যায়নি। আবার চেষ্টা করুন।'],
  APPOINTMENT_NOT_FOUND: ['No request found for this code and phone number.', 'এই কোড ও মোবাইল নম্বরে কোনো অনুরোধ পাওয়া যায়নি।'],
};

export function describeSasthoError(err, L) {
  const text = ERRORS[err?.code];
  if (text) return L(...text);
  return L(
    'Something went wrong. Please try again or call the hospital.',
    'একটি সমস্যা হয়েছে। আবার চেষ্টা করুন অথবা হাসপাতালে কল করুন।'
  );
}

const STATUSES = {
  PENDING: ['Being sent to the hospital', 'হাসপাতালে পাঠানো হচ্ছে'],
  SUBMITTED: ['Waiting for the hospital to confirm', 'হাসপাতালের নিশ্চিতকরণের অপেক্ষায়'],
  CONFIRMED: ['Confirmed', 'নিশ্চিত হয়েছে'],
  REJECTED: ['Not accepted', 'গ্রহণ করা হয়নি'],
  EXPIRED: ['Expired: the date passed before confirmation', 'মেয়াদ শেষ: নিশ্চিত হওয়ার আগেই তারিখ পার হয়েছে'],
  FAILED: ['Could not be delivered. Please call the hospital.', 'হাসপাতালে পৌঁছায়নি। অনুগ্রহ করে কল করুন।'],
  CANCELLED: ['Cancelled', 'বাতিল হয়েছে'],
};

export function describeSasthoStatus(status, L) {
  return STATUSES[status] ? L(...STATUSES[status]) : status;
}
