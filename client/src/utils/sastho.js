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

/** Sessions that still have a free serial, each with its free times. */
export function freeSessions(slots) {
  return (slots || [])
    .map((slot) => ({ ...slot, free: (slot.timeSlots || []).filter((time) => time.isAvailable) }))
    .filter((slot) => slot.free.length > 0);
}

/** Clock time at the hospital, whatever the visitor's own time zone is. */
export function formatDhakaTime(iso, lang = 'en') {
  return new Date(iso).toLocaleTimeString(lang === 'bn' ? 'bn-BD' : 'en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Dhaka',
  });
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
