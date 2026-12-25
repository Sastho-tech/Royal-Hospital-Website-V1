export const WEEK_DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

export const DAY_FULL_NAMES = {
  Sat: 'Saturday',
  Sun: 'Sunday',
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
  Fri: 'Friday',
};

const TITLE_TOKENS = new Set([
  'dr',
  'dr.',
  'professor',
  'associate',
  'assistant',
  'prof',
  'prof.',
  'md',
  'md.',
  'sheikh',
]);

export function normalizeChamberDays(days) {
  if (!Array.isArray(days) || days.length === 0) return [];
  const lowerSet = new Set(days.map((d) => String(d).trim().toLowerCase()));
  return WEEK_DAYS.filter((day) => lowerSet.has(day.toLowerCase()));
}

export function formatChamberSummary(days) {
  const ordered = normalizeChamberDays(days);
  if (ordered.length === 0) return 'By appointment';
  if (ordered.length === 7) return 'Daily (Sat – Fri)';
  return ordered.join(', ');
}

export function holdsChamberOnDay(doctor, day) {
  if (!day || day === 'All') return true;
  const ordered = normalizeChamberDays(doctor?.chamberDays);
  return ordered.some((d) => d.toLowerCase() === String(day).trim().toLowerCase());
}

export function getDoctorInitials(name) {
  if (!name) return 'RS';
  const cleaned = String(name)
    .replace(/\([^)]*\)/g, ' ')
    .split(/\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

  const meaningful = cleaned.filter((part) => !TITLE_TOKENS.has(part.toLowerCase()));
  const source = meaningful.length >= 2 ? meaningful : cleaned;
  if (source.length === 0) return 'RS';
  if (source.length === 1) return source[0].slice(0, 2).toUpperCase();
  return `${source[0][0]}${source[source.length - 1][0]}`.toUpperCase();
}

export function isOnLeave(doctor) {
  return doctor?.status === 'On Leave';
}

/** Leave dates that are not over yet, in order. */
export function upcomingLeaveDates(doctor, today) {
  if (!Array.isArray(doctor?.closedDates)) return [];
  return doctor.closedDates.filter((date) => date >= today).sort();
}
