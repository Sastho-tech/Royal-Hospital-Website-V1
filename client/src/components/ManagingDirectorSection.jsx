import { useLanguage } from '../context/LanguageContext.jsx';
import { FALLBACK_SITE_CONTENT, pickSiteText, useSiteContent } from '../context/SiteContentContext.jsx';
import Img from './Img.jsx';

function renderLicenseIcon(id, variant) {
  if (id === 'baera' || variant === 'berry') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="2" />
        <path d="M16.24 7.76a6 6 0 0 1 0 8.49" />
        <path d="M7.76 16.24a6 6 0 0 1 0-8.49" />
        <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
        <path d="M4.93 19.07a10 10 0 0 1 0-14.14" />
      </svg>
    );
  }
  if (id === 'diagnostic') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <path d="M12 8v6" />
        <path d="M9 11h6" />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 21h18" />
      <path d="M5 21V7l8-4v18" />
      <path d="M19 21V11l-6-4" />
      <path d="M9 9v.01" />
      <path d="M9 12v.01" />
      <path d="M9 15v.01" />
      <path d="M9 18v.01" />
    </svg>
  );
}

export default function ManagingDirectorSection() {
  const { lang } = useLanguage();
  const { content } = useSiteContent();
  const fallbackMd = FALLBACK_SITE_CONTENT.aboutPage.managingDirector;
  const md = content?.aboutPage?.managingDirector || fallbackMd;

  const portraitUrl = md.portraitImage || fallbackMd.portraitImage;
  const mdName = pickSiteText(lang, md.name, md.nameBn, fallbackMd.name);
  const mdRole = pickSiteText(lang, md.role, md.roleBn, fallbackMd.role);
  const hospitalName = pickSiteText(lang, md.organization, md.organizationBn, fallbackMd.organization);
  const eyebrow = pickSiteText(lang, md.eyebrow, md.eyebrowBn, fallbackMd.eyebrow);
  const headline = pickSiteText(lang, md.headline, md.headlineBn, fallbackMd.headline);
  const locationLine = pickSiteText(lang, md.locationLine, md.locationLineBn, fallbackMd.locationLine);
  const licensesHeading = pickSiteText(
    lang,
    md.licensesHeading,
    md.licensesHeadingBn,
    fallbackMd.licensesHeading
  );

  const paragraphs = [
    pickSiteText(lang, md.paragraph1, md.paragraph1Bn, fallbackMd.paragraph1),
    pickSiteText(lang, md.paragraph2, md.paragraph2Bn, fallbackMd.paragraph2),
    pickSiteText(lang, md.paragraph3, md.paragraph3Bn, fallbackMd.paragraph3),
  ].filter(Boolean);

  const licenses =
    Array.isArray(md.licenses) && md.licenses.length > 0 ? md.licenses : fallbackMd.licenses;

  return (
    <article className="md-message-card" aria-labelledby="md-message-heading">
      {/* Left Profile Column */}
      <aside className="md-profile-pane">
        <div className="md-portrait-wrap">
          <div className="md-portrait-frame">
            <Img
              src={portraitUrl}
              alt={`${mdName}, ${mdRole}`}
              className="md-portrait-img"
            />
          </div>
          <span className="md-portrait-corner" aria-hidden="true" />
        </div>

        <div className="md-profile-meta">
          <h3 className="md-profile-name">{mdName}</h3>
          <p className="md-profile-role">{mdRole}</p>
          <p className="md-profile-org">{hospitalName}</p>
        </div>
      </aside>

      {/* Right Message & Regulatory Accreditations Column */}
      <div className="md-content-pane">
        <span className="md-quote-mark" aria-hidden="true">
          <svg width="58" height="44" viewBox="0 0 58 44" fill="currentColor">
            <path d="M24.2 0v19.2c0 11.4-6.4 19.4-19.2 24.1L0 34.9c6.8-2.6 10.6-6.9 11.3-13H2.4V0h21.8zm33.8 0v19.2c0 11.4-6.4 19.4-19.2 24.1l-5-8.4c6.8-2.6 10.6-6.9 11.3-13h-8.9V0H58z" />
          </svg>
        </span>

        <div className="md-eyebrow">
          <span className="md-eyebrow-rule" aria-hidden="true" />
          <span>{eyebrow}</span>
        </div>

        <h2 id="md-message-heading" className="md-headline">
          {headline}
        </h2>

        <div className="md-body">
          {paragraphs.map((text, idx) => (
            <p key={idx}>{text}</p>
          ))}
        </div>

        <div className="md-signature">
          <strong className="md-signature-name">{mdName}</strong>
          <span className="md-signature-role">{mdRole}</span>
          <span className="md-signature-org">{locationLine}</span>
        </div>

        <div className="md-licenses-block">
          <div className="md-licenses-heading">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
            <span>{licensesHeading}</span>
          </div>

          <div className="md-licenses-grid">
            {licenses.map((item, idx) => {
              const variant = item.variant === 'berry' ? 'berry' : 'cerulean';
              return (
                <div
                  key={item.id || idx}
                  className={`md-license-card md-license-${variant}`}
                >
                  <div className="md-license-top">
                    <span className="md-license-icon">{renderLicenseIcon(item.id, variant)}</span>
                    <span className="md-license-label">
                      {pickSiteText(lang, item.label, item.labelBn, item.label)}
                    </span>
                  </div>

                  <div className="md-license-number tabular-nums">{item.number}</div>

                  <div className="md-license-badge">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                      <polyline points="22 4 12 14.01 9 11.01" />
                    </svg>
                    <span>{pickSiteText(lang, item.badge, item.badgeBn, item.badge)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </article>
  );
}
