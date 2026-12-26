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

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
