/** Today's date at the hospital (Asia/Dhaka, UTC+6) as YYYY-MM-DD. */
export function hospitalToday(now = Date.now()) {
  return new Date(now + 6 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** The hospital's calendar date for a stored timestamp. */
export function hospitalDateOf(iso) {
  const time = new Date(iso).getTime();
  return Number.isNaN(time) ? hospitalToday() : hospitalToday(time);
}

/**
 * Timestamp for a chosen publication date. Today means "now" and other days start at
 * midnight in Bangladesh. An unchanged date keeps its original time.
 */
export function publishTimestamp(date, previousIso = '', now = Date.now()) {
  if (previousIso && hospitalDateOf(previousIso) === date) return previousIso;
  if (!date || date === hospitalToday(now)) return new Date(now).toISOString();
  return new Date(`${date}T00:00:00+06:00`).toISOString();
}
