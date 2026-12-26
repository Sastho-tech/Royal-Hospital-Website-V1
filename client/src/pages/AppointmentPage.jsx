import { useEffect, useState } from 'react';
import { sasthoApi, sasthoEnabled } from '../sasthoApi.js';
import BookAppointmentPage from './BookAppointmentPage.jsx';
import SasthoBookingPage from './SasthoBookingPage.jsx';

/** Books through Sastho when it is available, and with the website's own form otherwise. */
export default function AppointmentPage() {
  const [options, setOptions] = useState(null);
  const [checked, setChecked] = useState(!sasthoEnabled);

  useEffect(() => {
    if (!sasthoEnabled) return;
    sasthoApi
      .getOptions()
      .then(setOptions)
      .catch(() => {})
      .finally(() => setChecked(true));
  }, []);

  if (!checked) return <div className="page-loading" />;
  if (options?.guestBooking) return <SasthoBookingPage initialOptions={options} />;
  return <BookAppointmentPage />;
}
