/**
 * Natural Bangladeshi Healthcare i18n & Mandatory Terminology Glossary
 *
 * Priority:
 * 1. Natural Bangla over literal translation
 * 2. Familiar Bangladeshi healthcare terminology over forced Bengali alternatives
 * 3. Consistent terminology across both Public Website and Admin Portal
 */

export const MANDATORY_HEALTHCARE_GLOSSARY = Object.freeze({
  doctor: { en: 'Doctor', bn: 'ডাক্তার' },
  department: { en: 'Department', bn: 'ডিপার্টমেন্ট' },
  appointment: { en: 'Appointment', bn: 'অ্যাপয়েন্টমেন্ট' },
  emergency: { en: 'Emergency', bn: 'জরুরি বিভাগ' },
  opd: { en: 'Outpatient Department (OPD)', bn: 'বহির্বিভাগ (OPD)' },
  icu: { en: 'Intensive Care Unit (ICU)', bn: 'ICU' },
  diagnosticServices: { en: 'Diagnostic Services', bn: 'রোগ নির্ণয় সেবা' },
  laboratory: { en: 'Laboratory', bn: 'Laboratory' },
  pharmacy: { en: 'Pharmacy', bn: 'ফার্মেসি' },
  healthCheckup: { en: 'Health Checkup', bn: 'স্বাস্থ্য পরীক্ষা' },
  specialist: { en: 'Specialist', bn: 'বিশেষজ্ঞ চিকিৎসক' },
  consultationFee: { en: 'Consultation Fee', bn: 'চিকিৎসকের পরামর্শ ফি' },
  chamberTime: { en: 'Chamber Time', bn: 'চেম্বারের সময়' },
  available: { en: 'Available', bn: 'অ্যাভেলেবেল' },
  patient: { en: 'Patient', bn: 'রোগী' },
  appointmentHistory: { en: 'Appointment History', bn: 'অ্যাপয়েন্টমেন্টের হিস্টোরি' },
  medicalReport: { en: 'Medical Report', bn: 'রিপোর্ট' },
});

export const CONTEXTUAL_PHRASES = Object.freeze({
  findDoctor: { en: 'Find a Doctor', bn: 'ডাক্তার খুঁজুন' },
  ourDepartments: { en: 'Our Departments', bn: 'আমাদের ডিপার্টমেন্টসমূহ' },
  bookAppointment: { en: 'Book an Appointment', bn: 'অ্যাপয়েন্টমেন্ট নিন' },
  checkAvailability: { en: 'Check Availability', bn: 'অ্যাভেলেবেল সময় দেখুন' },
  viewAppointmentHistory: { en: 'View Appointment History', bn: 'অ্যাপয়েন্টমেন্টের হিস্টোরি দেখুন' },
  viewMedicalReport: { en: 'View Medical Report', bn: 'রিপোর্ট দেখুন' },
  doctorChamberTime: { en: "Doctor's Chamber Time", bn: 'ডাক্তারের চেম্বারের সময়' },
  emergencyServices: { en: 'Emergency Services', bn: 'জরুরি চিকিৎসাসেবা' },
  diagnosticServices: { en: 'Diagnostic Services', bn: 'রোগ নির্ণয় সেবা' },
  exploreServices: { en: 'Explore Our Services', bn: 'আমাদের সেবাগুলো সম্পর্কে জানুন' },
  selectDepartment: { en: 'Select Your Department', bn: 'আপনার ডিপার্টমেন্ট নির্বাচন করুন' },
  noAvailableSlots: { en: 'No Available Slots', bn: 'বর্তমানে কোনো অ্যাভেলেবেল স্লট নেই' },
});

export function pickLang(lang, en, bn) {
  return lang === 'bn' ? bn : en;
}

const DAY_MAP_BN = {
  Sat: 'শনি',
  Sun: 'রবি',
  Mon: 'সোম',
  Tue: 'মঙ্গল',
  Wed: 'বুধ',
  Thu: 'বৃহস্পতি',
  Fri: 'শুক্র',
};

const DAY_ORDER = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

export function localizeDay(day, lang = 'en') {
  if (lang !== 'bn') return day;
  return DAY_MAP_BN[day] || day;
}

export function formatChamberSummaryLocalized(days = [], lang = 'en') {
  const ordered = DAY_ORDER.filter((d) => Array.isArray(days) && days.includes(d));
  if (lang !== 'bn') {
    if (ordered.length === 0) return 'By appointment';
    if (ordered.length === 7) return 'Daily (Sat – Fri)';
    if (ordered.length === 6 && !ordered.includes('Fri')) return 'Sat – Thu';
    return ordered.join(', ');
  }

  if (ordered.length === 0) return 'অ্যাপয়েন্টমেন্ট সাপেক্ষে';
  if (ordered.length === 7) return 'প্রতিদিন (শনি – শুক্র)';
  if (ordered.length === 6 && !ordered.includes('Fri')) return 'শনি – বৃহস্পতি';
  return ordered.map((d) => DAY_MAP_BN[d] || d).join(', ');
}

/** Chamber hours. When the days differ, each has its own line with the names of the days. */
export function formatChamberHours(doctor, lang = 'en') {
  const times = doctor?.chamberTimes;
  if (!times || times.length < 2) return doctor?.chamberHours || '';
  return times
    .filter(({ hours }) => hours)
    .map(({ days, hours }) => `${days.map((day) => localizeDay(day, lang)).join(', ')}: ${hours.replaceAll(':00', '')}`)
    .join('\n');
}

const SPECIALTY_MAP_BN = {
  pediatrics: {
    name: 'শিশু ডিপার্টমেন্ট (Pediatrics)',
    shortDesc: 'নবজাতক ও শিশুদের নিয়মিত চেকআপ, টিকা এবং বিশেষজ্ঞ চিকিৎসকের পরামর্শ।',
  },
  'gynaecology-obstetrics-maternity': {
    name: 'গাইনি ও প্রসূতি ডিপার্টমেন্ট',
    shortDesc: 'গর্ভকালীন চেকআপ, ৪ডি আল্ট্রাসাউন্ড, নিরাপদ প্রসব ও নারী স্বাস্থ্যসেবা।',
  },
  'general-surgery': {
    name: 'সার্জারি ডিপার্টমেন্ট',
    shortDesc: 'অভিজ্ঞ সার্জনের মাধ্যমে জেনারেল ও ল্যাপারোস্কোপিক অপারেশন সেবা।',
  },
  'dermatology-venereology': {
    name: 'চর্ম ও যৌন রোগ ডিপার্টমেন্ট',
    shortDesc: 'ত্বক, চুল, অ্যালার্জি ও চর্মরোগের আধুনিক চিকিৎসা।',
  },
  ent: {
    name: 'নাক, কান ও গলা (ENT) ডিপার্টমেন্ট',
    shortDesc: 'নাক, কান, গলা, টনসিল ও সাইনাস সমস্যার বিশেষজ্ঞ চিকিৎসা ও সার্জারি।',
  },
  medicine: {
    name: 'মেডিসিন ডিপার্টমেন্ট',
    shortDesc: 'জ্বর, প্রেসার, গ্যাস্ট্রিক, লিভার, কিডনি ও দীর্ঘমেয়াদী রোগের চিকিৎসা।',
  },
  orthopaedics: {
    name: 'অর্থোপেডিকস ও হাড়-জোড়া ডিপার্টমেন্ট',
    shortDesc: 'হাড় ভাঙা, বাতব্যথা, কোমর ও জয়েন্টের সমস্যায় বিশেষজ্ঞ চিকিৎসা।',
  },
  'infertility-care': {
    name: 'বন্ধ্যাত্ব চিকিৎসা (Infertility Care)',
    shortDesc: 'নিঃসন্তান দম্পতিদের জন্য হরমোন পরীক্ষা, আল্ট্রাসাউন্ড ও নিয়মিত ফলোআপ।',
  },
  neuromedicine: {
    name: 'নিউরোমেডিসিন ডিপার্টমেন্ট',
    shortDesc: 'মাথাব্যথা, মাইগ্রেন, স্ট্রোক, খিঁচুনি ও স্নায়ুরোগের বিশেষজ্ঞ পরামর্শ।',
  },
  'heart-medicine-care': {
    name: 'হৃদরোগ ও মেডিসিন (Cardiology)',
    shortDesc: 'উচ্চ রক্তচাপ, বুকে ব্যথা, ECG ও হৃদরোগের নিয়মিত চিকিৎসা ও ফলোআপ।',
  },
  'diabetes-care': {
    name: 'ডায়াবেটিস কেয়ার ডিপার্টমেন্ট',
    shortDesc: 'রক্তের সুগার পরীক্ষা, ডায়াবেটিস নিয়ন্ত্রণ ও খাদ্য-পরামর্শ সেবা।',
  },
};

const SPECIALTY_NAME_MAP_BN = {
  'ENT Specialist & Surgeon': 'নাক, কান ও গলা (ENT) বিশেষজ্ঞ চিকিৎসক ও সার্জন',
  'Medicine & Diabetes Specialist': 'মেডিসিন ও ডায়াবেটিস বিশেষজ্ঞ চিকিৎসক',
  'Gynaecology & Obstetrics Specialist': 'গাইনি ও প্রসূতি বিশেষজ্ঞ চিকিৎসক',
  'Pediatrics & Child Specialist': 'শিশু রোগ বিশেষজ্ঞ চিকিৎসক',
  'General & Laparoscopic Surgeon': 'জেনারেল ও ল্যাপারোস্কোপিক সার্জন',
  'Orthopaedics & Trauma Specialist': 'অর্থোপেডিকস ও হাড়-জোড়া বিশেষজ্ঞ চিকিৎসক',
  'Dermatology & Venereology Specialist': 'চর্ম ও যৌন রোগ বিশেষজ্ঞ চিকিৎসক',
  'Neuromedicine Specialist': 'নিউরোমেডিসিন বিশেষজ্ঞ চিকিৎসক',
  'Cardiology & Medicine Specialist': 'হৃদরোগ ও মেডিসিন বিশেষজ্ঞ চিকিৎসক',
  'Medicine & Chest Specialist': 'মেডিসিন ও বক্ষব্যাধি বিশেষজ্ঞ চিকিৎসক',
  'Sonologist & Ultrasonography Specialist': 'আল্ট্রাসনোগ্রাফি বিশেষজ্ঞ চিকিৎসক',
  'Infertility & Gynaecology Specialist': 'বন্ধ্যাত্ব ও গাইনি বিশেষজ্ঞ চিকিৎসক',
  Pediatrics: 'শিশু ডিপার্টমেন্ট (Pediatrics)',
  'Gynaecology & Obstetrics': 'গাইনি ও প্রসূতি ডিপার্টমেন্ট',
  'General Surgery': 'সার্জারি ডিপার্টমেন্ট',
  'Dermatology & Venereology': 'চর্ম ও যৌন রোগ ডিপার্টমেন্ট',
  ENT: 'নাক, কান ও গলা (ENT) ডিপার্টমেন্ট',
  Medicine: 'মেডিসিন ডিপার্টমেন্ট',
  Orthopaedics: 'অর্থোপেডিকস ডিপার্টমেন্ট',
  'Infertility Care': 'বন্ধ্যাত্ব চিকিৎসা',
  Neuromedicine: 'নিউরোমেডিসিন ডিপার্টমেন্ট',
  'Heart & Medicine Care': 'হৃদরোগ ও মেডিসিন',
  'Diabetes Care': 'ডায়াবেটিস কেয়ার',
};

export function localizeSpecialtyName(specialty, lang = 'en') {
  if (lang !== 'bn') return specialty?.name || specialty || '';
  if (typeof specialty === 'string') {
    return SPECIALTY_NAME_MAP_BN[specialty] || SPECIALTY_MAP_BN[specialty]?.name || specialty;
  }
  if (!specialty) return '';
  if (typeof specialty.nameBn === 'string' && specialty.nameBn.trim()) {
    return specialty.nameBn.trim();
  }
  return (
    SPECIALTY_MAP_BN[specialty.slug]?.name ||
    SPECIALTY_NAME_MAP_BN[specialty.name] ||
    specialty.name ||
    ''
  );
}

export function localizeSpecialtyDesc(specialty, lang = 'en') {
  if (lang !== 'bn') return specialty?.shortDesc || specialty?.summary || specialty?.description || '';
  if (!specialty) return '';
  if (typeof specialty.summaryBn === 'string' && specialty.summaryBn.trim()) {
    return specialty.summaryBn.trim();
  }
  return SPECIALTY_MAP_BN[specialty.slug]?.shortDesc || specialty.shortDesc || specialty.summary || specialty.description || '';
}

const SERVICE_MAP_BN = {
  'ultrasound-imaging': {
    name: 'আল্ট্রাসাউন্ড ও ৪ডি ইমেজিং',
    summary: 'রঙিন ডপলার, ৪ডি প্রেগন্যান্সি স্ক্যান, অ্যাবডোমেন ও জেনারেল আল্ট্রাসাউন্ড এবং দ্রুত রিপোর্ট।',
  },
  pathology: {
    name: 'প্যাথলজি ও Laboratory',
    summary: 'CBC, ব্লাড সুগার, লিপিড প্রোফাইল, হরমোন ও ইউরিনসহ নির্ভরযোগ্য Laboratory পরীক্ষা ও রিপোর্ট।',
  },
  pharmacy: {
    name: '২৪/৭ ফার্মেসি',
    summary: 'দিনরাত ২৪ ঘণ্টা আসল ও মানসম্মত ওষুধ এবং প্রেসক্রিপশন অনুযায়ী ফার্মেসি সেবা।',
  },
  'health-check-ups': {
    name: 'স্বাস্থ্য পরীক্ষা (Health Checkup)',
    summary: 'পূর্ণাঙ্গ স্বাস্থ্য পরীক্ষা, ডায়াবেটিস, হৃদরোগ ও প্রি-অপারেটিভ চেকআপ প্যাকেজ।',
  },
  'outpatient-inpatient': {
    name: 'বহির্বিভাগ (OPD) ও ইনডোর ভর্তি',
    summary: 'নিয়মিত বহির্বিভাগ (OPD) চেম্বার, পরিচ্ছন্ন কেবিন, ওয়ার্ড ও সার্বক্ষণিক নার্সিং কেয়ার।',
  },
  'emergency-care': {
    name: '২৪/৭ জরুরি বিভাগ',
    summary: 'যেকোনো জরুরি অবস্থায় তাৎক্ষণিক জরুরি চিকিৎসাসেবা, অক্সিজেন, নেবুলাইজেশন ও প্রাথমিক চিকিৎসা।',
  },
  'digital-xray-ecg': {
    name: 'ডিজিটাল X-Ray ও ECG',
    summary: 'আধুনিক ডিজিটাল X-Ray ও ১২-লিড ECG পরীক্ষা এবং অভিজ্ঞ চিকিৎসকের দ্রুত রিপোর্ট।',
  },
};

export function localizeServiceName(service, lang = 'en') {
  if (lang !== 'bn') return service?.name || '';
  if (typeof service?.nameBn === 'string' && service.nameBn.trim()) {
    return service.nameBn.trim();
  }
  return SERVICE_MAP_BN[service?.slug]?.name || service?.name || '';
}

export function localizeServiceSummary(service, lang = 'en') {
  if (lang !== 'bn') return service?.summary || '';
  if (typeof service?.summaryBn === 'string' && service.summaryBn.trim()) {
    return service.summaryBn.trim();
  }
  return SERVICE_MAP_BN[service?.slug]?.summary || service?.summary || '';
}

const APPOINTMENT_STATUS_BN = {
  'Pending confirmation': 'কনফার্মেশনের অপেক্ষায়',
  Confirmed: 'কনফার্ম হয়েছে',
  Completed: 'সম্পন্ন হয়েছে',
  Cancelled: 'বাতিল হয়েছে',
  'Change requested': 'সময় পরিবর্তনের অনুরোধ',
  'Cancellation requested': 'বাতিলের অনুরোধ',
};

export function localizeAppointmentStatus(status, lang = 'en') {
  if (lang !== 'bn') return status || '';
  return APPOINTMENT_STATUS_BN[status] || status || '';
}

const DOCTOR_STATUS_BN = {
  Active: 'অ্যাভেলেবেল',
  'On Leave': 'ছুটিতে আছেন',
  'Visiting Soon': 'শীঘ্রই আসছেন',
};

export function localizeDoctorStatus(status, lang = 'en') {
  if (lang !== 'bn') return status || 'Active';
  return DOCTOR_STATUS_BN[status || 'Active'] || status || 'অ্যাভেলেবেল';
}

const ROLE_NAME_BN = {
  super_admin: 'সুপার অ্যাডমিন',
  hospital_admin: 'হাসপাতাল অ্যাডমিন',
  content_manager: 'কনটেন্ট ম্যানেজার',
  receptionist: 'রিসেপশনিস্ট',
  doctor: 'ডাক্তার',
  department_manager: 'ডিপার্টমেন্ট ম্যানেজার',
  'Super Admin': 'সুপার অ্যাডমিন',
  'Hospital Admin': 'হাসপাতাল অ্যাডমিন',
  'Content Manager': 'কনটেন্ট ম্যানেজার',
  Receptionist: 'রিসেপশনিস্ট',
  Doctor: 'ডাক্তার',
  'Department Manager': 'ডিপার্টমেন্ট ম্যানেজার',
};

export function localizeRoleName(role, lang = 'en') {
  if (lang !== 'bn') return role || '';
  return ROLE_NAME_BN[role] || role || '';
}

const BLOG_CATEGORY_BN = {
  'New Doctor': 'নতুন ডাক্তার',
  'Health Guide': 'স্বাস্থ্য পরামর্শ',
  'Hospital News': 'হাসপাতালের খবর',
  Announcement: 'বিজ্ঞপ্তি',
  'Health Camp': 'হেলথ ক্যাম্প',
};

export function localizeBlogCategory(cat, lang = 'en') {
  if (lang !== 'bn') return cat || '';
  return BLOG_CATEGORY_BN[cat] || cat || '';
}

const GALLERY_CATEGORY_BN = {
  All: 'সবগুলো',
  Hospital: 'হাসপাতাল',
  Diagnostics: 'রোগ নির্ণয় সেবা',
  'New Doctors': 'নতুন ডাক্তার',
  'Care & Team': 'সেবা ও টিম',
};

export function localizeGalleryCategory(cat, lang = 'en') {
  if (lang !== 'bn') return cat || '';
  return GALLERY_CATEGORY_BN[cat] || cat || '';
}

export function readLangCookie(cookieString = '') {
  if (typeof cookieString !== 'string') return 'en';
  const match = cookieString.match(/(?:^|;\s*)royal_ui_lang=(en|bn)(?:;|$)/);
  return match ? match[1] : 'en';
}
