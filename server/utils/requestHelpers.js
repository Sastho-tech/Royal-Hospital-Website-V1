/** Express 4 does not catch rejected promises: without this, one failing request stops the server. */
export function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

/** Turns untrusted input into trimmed text of a limited length. */
export function cleanText(value, maxLength = 200) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return String(value).trim().slice(0, maxLength);
}

/** Today's date at the hospital (Asia/Dhaka, UTC+6) as YYYY-MM-DD. */
export function hospitalToday(now = Date.now()) {
  return new Date(now + 6 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}
