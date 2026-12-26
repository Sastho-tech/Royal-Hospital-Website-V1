import { useEffect, useState } from 'react';
import { useLanguage } from '../context/LanguageContext.jsx';
import { formatDhakaTime, formatHospitalDate, groupByHour } from '../utils/sastho.js';

const number = (value, lang) => value.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US');
const ALL_AT_ONCE = 24;

/** Days as cards. "days" holds each date's serials: undefined while loading, null when unknown. */
export function DayPicker({ dates, days, value, today, onChange }) {
  const { lang, L } = useLanguage();
  return (
    <div className="booking-days" role="radiogroup" aria-label={L('Date', 'তারিখ')}>
      {dates.map((date) => {
        const serials = days[date];
        const free = serials?.filter((serial) => serial.free).length;
        const closed = free === 0;
        let note = L('Check', 'দেখুন');
        if (serials === undefined) note = '…';
        else if (closed) note = serials.length ? L('Full', 'পূর্ণ') : L('No chamber', 'বসবেন না');
        else if (free) note = L(`${free} free`, `${number(free, lang)}টি খালি`);
        return (
          <label key={date} className={`booking-day${closed ? ' is-closed' : ''}`}>
            <input
              type="radio"
              name="booking-day"
              className="sr-only"
              value={date}
              checked={value === date}
              disabled={closed}
              onChange={() => onChange(date)}
            />
            <span>{date === today ? L('Today', 'আজ') : formatHospitalDate(date, lang, { weekday: 'short' })}</span>
            <strong>{formatHospitalDate(date, lang, { day: 'numeric' })}</strong>
            <span>{formatHospitalDate(date, lang, { month: 'short' })}</span>
            <em>{note}</em>
          </label>
        );
      })}
    </div>
  );
}

/** Every serial of the day as a button. Long days are split by hour. */
export function TimePicker({ serials, value, onChange }) {
  const { lang, L } = useLanguage();
  const hours = groupByHour(serials);
  const byHour = serials.length > ALL_AT_ONCE;
  const [openHour, setOpenHour] = useState('');
  const chosenHour = hours.find((hour) => hour.serials.some((serial) => serial.id === value))?.key;

  // Another day or a new first choice opens its own hour
  useEffect(() => setOpenHour(''), [serials]);

  const shown = hours.find((hour) => hour.key === (openHour || chosenHour)) || hours[0];
  const visible = byHour ? shown.serials : serials;

  return (
    <div className="booking-block">
      {byHour && (
        <div className="booking-hours" role="group" aria-label={L('Hour', 'ঘণ্টা')}>
          {hours.map((hour) => (
            <button
              key={hour.key}
              type="button"
              className="booking-hour"
              aria-pressed={hour.key === shown.key}
              disabled={hour.free === 0}
              onClick={() => setOpenHour(hour.key)}
            >
              <strong>{formatDhakaTime(hour.start, lang, { hour: 'numeric' })}</strong>
              <span>{hour.free ? L(`${hour.free} free`, `${number(hour.free, lang)}টি খালি`) : L('Full', 'পূর্ণ')}</span>
            </button>
          ))}
        </div>
      )}
      <div className="booking-times" role="radiogroup" aria-label={L('Time', 'সময়')}>
        {visible.map((serial) => (
          <label key={serial.id} className={`booking-time${serial.free ? '' : ' is-closed'}`}>
            <input
              type="radio"
              name="booking-time"
              className="sr-only"
              value={serial.id}
              checked={value === serial.id}
              disabled={!serial.free}
              onChange={() => onChange(serial.id)}
            />
            <span>{formatDhakaTime(serial.time, lang)}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
