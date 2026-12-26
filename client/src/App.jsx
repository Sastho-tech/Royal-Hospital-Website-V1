import { lazy, Suspense, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { api } from './api.js';
import Footer from './components/Footer.jsx';
import Navbar from './components/Navbar.jsx';
import PublicVisitTracker from './components/PublicVisitTracker.jsx';
import { LanguageProvider, useLanguage } from './context/LanguageContext.jsx';
import { SiteContentProvider } from './context/SiteContentContext.jsx';
import HomePage from './pages/HomePage.jsx';
import { openPage } from './utils/openPage.jsx';

// Each page is a separate download. Visitors never download the admin portal.
const loadPage = {
  doctors: () => import('./pages/DoctorsPage.jsx'),
  doctorProfile: () => import('./pages/DoctorProfilePage.jsx'),
  services: () => import('./pages/ServicesPage.jsx'),
  serviceDetail: () => import('./pages/ServiceDetailPage.jsx'),
  book: () => import('./pages/AppointmentPage.jsx'),
  manage: () => import('./pages/ManageAppointmentPage.jsx'),
  guide: () => import('./pages/PatientGuidePage.jsx'),
  about: () => import('./pages/AboutPage.jsx'),
  journal: () => import('./pages/JournalPage.jsx'),
  gallery: () => import('./pages/GalleryPage.jsx'),
  contact: () => import('./pages/ContactPage.jsx'),
};
/** Asks for the page's data together with its code, instead of one after the other. */
function lazyWithData(load, fetchData) {
  return lazy(() => {
    fetchData().catch(() => {}); // The page itself reports a failed request
    return openPage(load);
  });
}

const lazyPage = (load) => lazy(() => openPage(load));

const DoctorsPage = lazyPage(loadPage.doctors);
const DoctorProfilePage = lazyPage(loadPage.doctorProfile);
const ServicesPage = lazyWithData(loadPage.services, api.getServices);
const ServiceDetailPage = lazyPage(loadPage.serviceDetail);
const BookAppointmentPage = lazyPage(loadPage.book);
const ManageAppointmentPage = lazyPage(loadPage.manage);
const PatientGuidePage = lazyPage(loadPage.guide);
const AboutPage = lazyPage(loadPage.about);
const JournalPage = lazyWithData(loadPage.journal, api.getJournal);
const GalleryPage = lazyWithData(loadPage.gallery, api.getGallery);
const ContactPage = lazyPage(loadPage.contact);
const NotFoundPage = lazyPage(() => import('./pages/NotFoundPage.jsx'));
const AdminPortalRoutes = lazyPage(() => import('./routes/AdminPortalRoutes.jsx'));

const HOSPITAL_NAME = { en: 'Royal Ultrasound & Hospital', bn: 'রয়্যাল আল্ট্রাসাউন্ড এন্ড হসপিটাল' };
const PAGE_TITLES = [
  ['/doctors', 'Find a Doctor', 'ডাক্তার খুঁজুন'],
  ['/services', 'Care & Services', 'সেবা ও চিকিৎসা'],
  ['/appointments/manage', 'Track Appointment', 'অ্যাপয়েন্টমেন্ট ট্র্যাক করুন'],
  ['/appointments', 'Book an Appointment', 'অ্যাপয়েন্টমেন্ট নিন'],
  ['/patient-guide', 'Patient Guide', 'রোগীর নির্দেশিকা'],
  ['/about', 'About Us', 'আমাদের সম্পর্কে'],
  ['/blog', 'Blog & News', 'ব্লগ ও সংবাদ'],
  ['/journal', 'Blog & News', 'ব্লগ ও সংবাদ'],
  ['/gallery', 'Gallery', 'গ্যালারি'],
  ['/contact', 'Contact & Visit', 'যোগাযোগ ও অবস্থান'],
  ['/admin', 'Admin Portal', 'অ্যাডমিন পোর্টাল'],
];

function usePageTitle(pathname) {
  const { lang, L } = useLanguage();
  useEffect(() => {
    const page = PAGE_TITLES.find(([path]) => pathname === path || pathname.startsWith(`${path}/`));
    const name = HOSPITAL_NAME[lang] || HOSPITAL_NAME.en;
    document.title = page
      ? `${L(page[1], page[2])} · ${name}`
      : `${name} · ${L('Care that feels close to home', 'আপনার সুস্থতায়, আপনার পাশে')}`;
  }, [pathname, lang, L]);
}

function useScrollOnNavigation({ pathname, hash }) {
  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      return undefined;
    }
    // The section may appear only after its page has downloaded
    const id = decodeURIComponent(hash.slice(1));
    let tries = 0;
    const timer = window.setInterval(() => {
      const target = document.getElementById(id);
      tries += 1;
      if (target) target.scrollIntoView();
      if (target || tries > 50) window.clearInterval(timer);
    }, 100);
    return () => window.clearInterval(timer);
  }, [pathname, hash]);
}

/** Downloads the other pages while the browser is idle, so that later clicks are instant. */
function usePagePreloading(enabled) {
  useEffect(() => {
    if (!enabled || navigator.connection?.saveData) return undefined;
    const preload = () => Object.values(loadPage).forEach((load) => load().catch(() => {}));
    const timer = window.setTimeout(() => {
      if (window.requestIdleCallback) window.requestIdleCallback(preload);
      else preload();
    }, 6000); // After the photos, also on a slow connection
    return () => window.clearTimeout(timer);
  }, [enabled]);
}

function AppShell() {
  const location = useLocation();
  const isAdminRoute =
    location.pathname === '/admin' || location.pathname.startsWith('/admin/');

  usePageTitle(location.pathname);
  useScrollOnNavigation(location);
  usePagePreloading(!isAdminRoute);

  // Completely isolated Admin Portal shell — inherits zero public website chrome
  if (isAdminRoute) {
    return (
      <Suspense fallback={null}>
        <Routes>
          <Route path="/admin/*" element={<AdminPortalRoutes />} />
        </Routes>
      </Suspense>
    );
  }

  return (
    <SiteContentProvider>
      <PublicVisitTracker />
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <Navbar />
        <main key={location.pathname} className="page-transition" style={{ flex: 1 }}>
          <Suspense fallback={<div className="page-loading" />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/doctors" element={<DoctorsPage />} />
              <Route path="/doctors/:slug" element={<DoctorProfilePage />} />
              <Route path="/services" element={<ServicesPage />} />
              <Route path="/services/:slug" element={<ServiceDetailPage />} />
              <Route path="/appointments" element={<BookAppointmentPage />} />
              <Route path="/appointments/manage" element={<ManageAppointmentPage />} />
              <Route path="/patient-guide" element={<PatientGuidePage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/blog" element={<JournalPage />} />
              <Route path="/blog/:slug" element={<JournalPage />} />
              <Route path="/journal" element={<JournalPage />} />
              <Route path="/journal/:slug" element={<JournalPage />} />
              <Route path="/gallery" element={<GalleryPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </main>
        <Footer />
      </div>
    </SiteContentProvider>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AppShell />
    </LanguageProvider>
  );
}
