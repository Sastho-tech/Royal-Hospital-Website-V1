import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { readLangCookie } from './utils/i18n.js';
import './index.css';

// Sastho accepts bookings only from the https address, and patient details need it anyway
if (window.location.protocol === 'http:' && /(^|\.)royalcarebd\.com$/.test(window.location.hostname)) {
  window.location.protocol = 'https:';
}

// Before the first paint, so that Bangla text does not flash in the wrong font
document.documentElement.lang = readLangCookie(document.cookie || '');

// After an update of the website, an open tab may ask for a page file that no longer exists
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('royal_reloaded_at') || 0);
  if (Date.now() - last < 30_000) return;
  event.preventDefault();
  sessionStorage.setItem('royal_reloaded_at', String(Date.now()));
  // The browser may have kept a wrong copy of the file: replace it first
  const [file] = String(event.payload?.message).match(/https?:\S+\.js/) || [];
  const refreshed = file ? fetch(file, { cache: 'reload' }).catch(() => {}) : Promise.resolve();
  refreshed.finally(() => window.location.reload());
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
