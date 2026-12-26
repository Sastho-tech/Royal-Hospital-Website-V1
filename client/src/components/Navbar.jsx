import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext.jsx';
import { pickSiteText, useSiteContent } from '../context/SiteContentContext.jsx';
import RoyalLogo from './RoyalLogo.jsx';
import {
  IDLE_HIDE_DELAY_MS,
  TOP_ZONE_THRESHOLD,
  computeScrollProgress,
  createNavbarActivityController,
} from '../utils/navbarVisibility.js';

const NAV_ITEMS = [
  { to: '/', en: 'Home', bn: 'হোম', exact: true },
  { to: '/doctors', en: 'Find a Doctor', bn: 'ডাক্তার খুঁজুন' },
  { to: '/services', en: 'Care & Services', bn: 'সেবা ও চিকিৎসা' },
  { to: '/gallery', en: 'Gallery', bn: 'গ্যালারি' },
  { to: '/blog', en: 'Blog & News', bn: 'ব্লগ ও সংবাদ' },
  { to: '/patient-guide', en: 'Patient Guide', bn: 'রোগীর নির্দেশিকা' },
  { to: '/about', en: 'About Royal', bn: 'আমাদের সম্পর্কে' },
];

export default function Navbar() {
  const { lang, toggleLang, L } = useLanguage();
  const { content } = useSiteContent();
  const location = useLocation();
  const phoneAppointments = content?.contactPage?.phoneAppointments || '+880 1780-800071';
  const telHref = `tel:${String(phoneAppointments).replace(/[^+\d]/g, '')}`;
  const utilityNotice = pickSiteText(
    lang,
    content?.header?.utilityNotice,
    content?.header?.utilityNoticeBn,
    '24/7 Hospital, Emergency & Pharmacy · Taherpur, Bagmara'
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [navState, setNavState] = useState({
    isScrolled: false,
    isHidden: false,
  });
  const [scrollProgress, setScrollProgress] = useState(0);

  // Sliding fluid indicator inside the center nav rail
  const railRef = useRef(null);
  const linkRefs = useRef({});
  const [hoveredPath, setHoveredPath] = useState(null);
  const [indicator, setIndicator] = useState({ left: 0, width: 0, visible: false, instant: true });

  const controllerRef = useRef(null);

  const activePath =
    NAV_ITEMS.find((item) =>
      item.exact
        ? location.pathname === item.to
        : location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)
    )?.to ||
    (location.pathname.startsWith('/journal') ? '/blog' : null);

  const targetPath = hoveredPath || activePath;

  const updateIndicator = useCallback(() => {
    const railEl = railRef.current;
    const targetEl = targetPath ? linkRefs.current[targetPath] : null;
    if (!railEl || !targetEl) {
      setIndicator((prev) => (prev.visible ? { ...prev, visible: false, instant: true } : prev));
      return;
    }
    setIndicator((prev) => ({
      left: targetEl.offsetLeft,
      width: targetEl.offsetWidth,
      visible: true,
      instant: !prev.visible,
    }));
  }, [targetPath]);

  useEffect(() => {
    updateIndicator();
    window.addEventListener('resize', updateIndicator);
    return () => window.removeEventListener('resize', updateIndicator);
  }, [updateIndicator, lang]);

  // Dynamic scroll visibility + inactivity auto-hide controller
  useEffect(() => {
    const ctrl = createNavbarActivityController({
      delayMs: IDLE_HIDE_DELAY_MS,
      topThreshold: TOP_ZONE_THRESHOLD,
      onChange: (next) => {
        setNavState((prev) =>
          prev.isScrolled === next.isScrolled && prev.isHidden === next.isHidden
            ? prev
            : { isScrolled: next.isScrolled, isHidden: next.isHidden }
        );
      },
    });
    controllerRef.current = ctrl;

    const syncScroll = () => {
      const y = window.scrollY || window.pageYOffset || 0;
      ctrl.handleScroll(y);
      setScrollProgress(
        computeScrollProgress(
          y,
          document.documentElement.scrollHeight,
          window.innerHeight
        )
      );
    };

    syncScroll();
    window.addEventListener('scroll', syncScroll, { passive: true });
    window.addEventListener('resize', syncScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', syncScroll);
      window.removeEventListener('resize', syncScroll);
      ctrl.destroy();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.setInteraction({ menuOpen });
  }, [menuOpen]);

  useEffect(() => {
    setMenuOpen(false);
    setHoveredPath(null);
    controllerRef.current?.resetToTop();
    setScrollProgress(0);
  }, [location.pathname]);

  const handleHomeAction = () => {
    setMenuOpen(false);
    if (location.pathname === '/') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleMouseEnter = () => {
    controllerRef.current?.setInteraction({ isHovered: true });
  };

  const handleMouseLeave = () => {
    controllerRef.current?.setInteraction({ isHovered: false });
  };

  const handleFocus = () => {
    controllerRef.current?.setInteraction({ isFocusedWithin: true });
  };

  const handleBlur = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      controllerRef.current?.setInteraction({ isFocusedWithin: false });
    }
  };

  const headerClasses = [
    'nav-wrapper',
    navState.isScrolled ? 'scrolled' : '',
    navState.isHidden ? 'nav-hidden' : 'nav-visible',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <>
      <div className="utility-bar">
        <div className="utility-bar-inner">
          <span className="utility-bar-left">{utilityNotice}</span>
          <div className="utility-right">
            <span className="utility-appointments">
              <span className="utility-appointments-label">
                {L('Appointments', 'অ্যাপয়েন্টমেন্ট')}
              </span>{' '}
              <a href={telHref} className="utility-phone tabular-nums">
                {phoneAppointments}
              </a>
            </span>
            <span className="utility-sep" aria-hidden="true" />
            <Link to="/appointments/manage" className="utility-link utility-track">
              {L('Track Appointment', 'অ্যাপয়েন্টমেন্ট ট্র্যাক করুন')}
            </Link>
            <span className="utility-sep" aria-hidden="true" />
            <Link to="/contact" className="utility-link utility-contact">
              {L('Contact & Visit', 'যোগাযোগ ও অবস্থান')}
            </Link>
            <span className="utility-sep" aria-hidden="true" />
            <button
              type="button"
              className="lang-toggle"
              onClick={toggleLang}
              aria-label={L('Switch to Bangla', 'Switch to English')}
            >
              {lang === 'bn' ? 'EN' : 'বাংলা'}
            </button>
          </div>
        </div>
      </div>

      <header
        className={headerClasses}
        data-nav-state={navState.isHidden ? 'hidden' : 'visible'}
        data-nav-floating={navState.isScrolled ? 'true' : 'false'}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onFocus={handleFocus}
        onBlur={handleBlur}
      >
        <div className="nav-shell">
          <nav className="primary-nav" aria-label={L('Main navigation', 'প্রধান নেভিগেশন')}>
            <Link
              to="/"
              className="nav-brand-link"
              onClick={handleHomeAction}
              aria-label={L('Royal Ultrasound & Hospital Home', 'রয়্যাল আল্ট্রাসাউন্ড এন্ড হসপিটাল হোম')}
            >
              <RoyalLogo height={44} />
            </Link>

            <div
              className="nav-rail"
              ref={railRef}
              onMouseLeave={() => setHoveredPath(null)}
            >
              <span
                className={`nav-rail-indicator ${indicator.visible ? 'is-active' : ''} ${
                  indicator.instant ? 'is-instant' : ''
                }`}
                aria-hidden="true"
                style={{
                  transform: `translate3d(${indicator.left}px, 0, 0)`,
                  width: `${indicator.width}px`,
                }}
              />
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={Boolean(item.exact)}
                  ref={(el) => {
                    if (el) linkRefs.current[item.to] = el;
                  }}
                  className={({ isActive }) =>
                    `nav-rail-link ${
                      isActive || (item.to === '/blog' && location.pathname.startsWith('/journal'))
                        ? 'active'
                        : ''
                    }`
                  }
                  onClick={item.exact ? handleHomeAction : undefined}
                  onMouseEnter={() => setHoveredPath(item.to)}
                  onFocus={() => setHoveredPath(item.to)}
                >
                  {lang === 'bn' ? item.bn : item.en}
                </NavLink>
              ))}
            </div>

            <div className="nav-cta-desktop">
              <span className="cta-glow-wrap">
                <Link to="/appointments" className="cta-glow-btn">
                  <span>{L('Book an Appointment', 'অ্যাপয়েন্টমেন্ট নিন')}</span>
                  <span className="btn-arrow" aria-hidden="true">↗</span>
                </Link>
              </span>
            </div>

            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-label={
                menuOpen
                  ? L('Close navigation menu', 'মেনু বন্ধ করুন')
                  : L('Open navigation menu', 'মেনু খুলুন')
              }
            >
              <span className={`mobile-menu-bars ${menuOpen ? 'open' : ''}`} aria-hidden="true">
                <span />
                <span />
              </span>
              <span>{menuOpen ? L('Close', 'বন্ধ') : L('Menu', 'মেনু')}</span>
            </button>
          </nav>

          {/* Subtle scroll reading progress hairline */}
          <div className="nav-progress-track" aria-hidden="true">
            <span
              className="nav-progress-bar"
              style={{ transform: `scaleX(${scrollProgress})` }}
            />
          </div>
        </div>

        {menuOpen && (
          <div className="mobile-nav-drawer">
            <div className="mobile-nav-links">
              {NAV_ITEMS.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="mobile-nav-link"
                  onClick={item.exact ? handleHomeAction : () => setMenuOpen(false)}
                >
                  <span>{lang === 'bn' ? item.bn : item.en}</span>
                  <span aria-hidden="true">↗</span>
                </Link>
              ))}
              <Link
                to="/contact"
                className="mobile-nav-link"
                onClick={() => setMenuOpen(false)}
              >
                <span>{L('Contact & Visit', 'যোগাযোগ ও অবস্থান')}</span>
                <span aria-hidden="true">↗</span>
              </Link>
            </div>
            <Link
              to="/appointments"
              className="btn btn-primary"
              style={{ width: '100%' }}
              onClick={() => setMenuOpen(false)}
            >
              <span>{L('Book an Appointment', 'অ্যাপয়েন্টমেন্ট নিন')}</span>
              <span className="btn-arrow" aria-hidden="true">↗</span>
            </Link>
            <Link
              to="/appointments/manage"
              className="btn btn-outline"
              style={{ width: '100%', marginTop: 10 }}
              onClick={() => setMenuOpen(false)}
            >
              {L('Track Appointment', 'অ্যাপয়েন্টমেন্ট ট্র্যাক করুন')}
            </Link>
          </div>
        )}
      </header>
    </>
  );
}
