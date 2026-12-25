import { useState } from 'react';

const LOGO = '/assets/optimized/royal-logo-400.webp';

/**
 * Animated Royal Ultrasound & Hospital logo.
 * Splits the authentic brand mark into its 4 visual components—
 * the "রয়্যাল" wordmark, ultrasound transducer probe, acoustic waves,
 * and "আল্ট্রাসাউন্ড এন্ড হসপিটাল" subtitle—so they converge smoothly
 * into one unified emblem on load and gently replay on hover.
 */
export default function RoyalLogo({ height = 44, className = '', interactive = true, loop = false }) {
  const [playKey, setPlayKey] = useState(0);

  const handleMouseEnter = () => {
    if (interactive) {
      setPlayKey((k) => k + 1);
    }
  };

  return (
    <span
      key={playKey}
      className={`royal-logo-animated ${loop ? 'royal-logo-loop' : ''} ${interactive ? 'is-interactive' : ''} ${className}`.trim()}
      style={{ height, width: Math.round(height * 2.05) }}
      onMouseEnter={handleMouseEnter}
      data-logo-loop={loop ? 'true' : 'false'}
      aria-label="Royal Ultrasound & Hospital"
    >
      {/* Unified crisp base fades in right as pieces lock together to prevent subpixel seams */}
      <img
        src={LOGO}
        alt="Royal Ultrasound & Hospital"
        className="royal-logo-layer royal-logo-unified"
        draggable="false"
      />
      {/* Piece 1: "রয়্যাল" cyan wordmark glides from left */}
      <img
        src={LOGO}
        alt=""
        aria-hidden="true"
        className="royal-logo-layer royal-logo-wordmark"
        draggable="false"
      />
      {/* Piece 2: Ultrasound transducer probe descends from above */}
      <img
        src={LOGO}
        alt=""
        aria-hidden="true"
        className="royal-logo-layer royal-logo-probe"
        draggable="false"
      />
      {/* Piece 3: Acoustic ultrasound waves bloom from probe & pulse subtly */}
      <img
        src={LOGO}
        alt=""
        aria-hidden="true"
        className="royal-logo-layer royal-logo-waves"
        draggable="false"
      />
      {/* Piece 4: "আল্ট্রাসাউন্ড এন্ড হসপিটাল" magenta subtitle rises from below */}
      <img
        src={LOGO}
        alt=""
        aria-hidden="true"
        className="royal-logo-layer royal-logo-subtitle"
        draggable="false"
      />
      {/* Subtle luminous lock-in sheen sweep */}
      <span className="royal-logo-sheen" aria-hidden="true" />
    </span>
  );
}
