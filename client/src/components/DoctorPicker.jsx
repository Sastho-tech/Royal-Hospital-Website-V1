import { useState } from 'react';
import { useLanguage } from '../context/LanguageContext.jsx';
import { getDoctorInitials } from '../utils/doctorSchedule.js';
import Img from './Img.jsx';

export function DoctorFace({ doctor }) {
  return (
    <span className="booking-face" aria-hidden="true">
      {doctor.portrait ? <Img src={doctor.portrait} alt="" /> : getDoctorInitials(doctor.name)}
    </span>
  );
}

/** Searchable doctor cards. The chosen doctor stays visible as one card. */
export default function DoctorPicker({ doctors, value, onChange }) {
  const { L } = useLanguage();
  const [search, setSearch] = useState('');
  const chosen = doctors?.find((doctor) => doctor.doctorId === value);

  if (chosen) {
    return (
      <div className="booking-doctor is-chosen">
        <DoctorFace doctor={chosen} />
        <span className="booking-doctor-text">
          <strong>{chosen.name}</strong>
          <span>{chosen.detail}</span>
        </span>
        <button
          type="button"
          className="booking-change"
          onClick={() => {
            setSearch('');
            onChange('');
          }}
        >
          {L('Change', 'পরিবর্তন')}
        </button>
      </div>
    );
  }

  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const found = (doctors || []).filter((doctor) => words.every((word) => doctor.searchText.includes(word)));

  return (
    <div className="booking-block">
      <input
        type="search"
        className="input-control"
        aria-label={L('Search doctors', 'ডাক্তার খুঁজুন')}
        placeholder={L('Search by name or specialty', 'নাম বা বিশেষজ্ঞতা দিয়ে খুঁজুন')}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <div className="booking-doctor-list">
        {!doctors && Array.from({ length: 6 }, (_, i) => <span key={i} className="booking-doctor booking-skeleton" />)}
        {found.map((doctor) => (
          <button
            key={doctor.doctorId}
            type="button"
            className="booking-doctor"
            onClick={() => onChange(doctor.doctorId)}
          >
            <DoctorFace doctor={doctor} />
            <span className="booking-doctor-text">
              <strong>{doctor.name}</strong>
              <span>{doctor.detail}</span>
            </span>
          </button>
        ))}
      </div>
      {doctors && found.length === 0 && (
        <p className="booking-hint">{L('No doctor found with this name.', 'এই নামে কোনো ডাক্তার পাওয়া যায়নি।')}</p>
      )}
    </div>
  );
}
