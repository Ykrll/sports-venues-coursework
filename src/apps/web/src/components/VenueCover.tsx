import type { VenueType } from '../types/api.types';

const COVER_COLORS: Record<VenueType, { from: string; to: string; accent: string }> = {
  FOOTBALL: { from: '#0f766e', to: '#115e59', accent: '#5eead4' },
  BASKETBALL: { from: '#c2410c', to: '#9a3412', accent: '#fed7aa' },
  TENNIS: { from: '#15803d', to: '#166534', accent: '#bbf7d0' },
  VOLLEYBALL: { from: '#1d4ed8', to: '#1e3a8a', accent: '#bfdbfe' },
  BADMINTON: { from: '#7e22ce', to: '#581c87', accent: '#e9d5ff' },
  TABLE_TENNIS: { from: '#be123c', to: '#881337', accent: '#fecdd3' },
  OTHER: { from: '#334155', to: '#1e293b', accent: '#cbd5e1' },
};

function CoverGlyph({ type }: { type: VenueType }) {
  switch (type) {
    case 'FOOTBALL':
      return (
        <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="18" y="24" width="92" height="60" rx="4" />
          <line x1="64" y1="24" x2="64" y2="84" />
          <circle cx="64" cy="54" r="12" />
          <rect x="18" y="40" width="14" height="28" />
          <rect x="96" y="40" width="14" height="28" />
        </g>
      );
    case 'BASKETBALL':
      return (
        <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="16" y="22" width="96" height="64" rx="4" />
          <line x1="64" y1="22" x2="64" y2="86" />
          <circle cx="64" cy="54" r="11" />
          <path d="M16 38 H36 V70 H16" />
          <path d="M112 38 H92 V70 H112" />
          <path d="M40 22 V86 M88 22 V86" />
        </g>
      );
    case 'TENNIS':
    case 'BADMINTON':
      return (
        <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="22" y="28" width="84" height="52" rx="4" />
          <line x1="64" y1="28" x2="64" y2="80" />
          <line x1="22" y1="44" x2="106" y2="44" />
          <line x1="22" y1="64" x2="106" y2="64" />
          <line x1="40" y1="28" x2="40" y2="80" />
          <line x1="88" y1="28" x2="88" y2="80" />
          <circle cx="94" cy="24" r="6" />
        </g>
      );
    case 'VOLLEYBALL':
      return (
        <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="16" y="22" width="96" height="64" rx="4" />
          <line x1="64" y1="22" x2="64" y2="86" />
          <path d="M32 30 C40 48 40 60 32 78" />
          <path d="M96 30 C88 48 88 60 96 78" />
          <path d="M22 54 H106" />
        </g>
      );
    case 'TABLE_TENNIS':
      return (
        <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="24" y="34" width="80" height="42" rx="3" />
          <line x1="24" y1="55" x2="104" y2="55" />
          <line x1="64" y1="28" x2="64" y2="82" />
          <circle cx="94" cy="26" r="5" />
        </g>
      );
    default:
      return (
        <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="64" cy="54" r="28" />
          <path d="M64 26 V82 M36 54 H92" />
        </g>
      );
  }
}

interface VenueCoverProps {
  type: VenueType;
  imageUrl?: string | null;
  name: string;
  className?: string;
}

export function VenueCover({ type, imageUrl, name, className = '' }: VenueCoverProps) {
  const palette = COVER_COLORS[type];
  const hasRemoteImage = Boolean(imageUrl && /^https?:\/\//.test(imageUrl));
  const hasLocalImage = Boolean(imageUrl && imageUrl.startsWith('/') && imageUrl !== '/');

  if (hasRemoteImage || hasLocalImage) {
    return (
      <div className={`venue-cover venue-cover--image ${className}`}>
        <img src={imageUrl ?? ''} alt={name} loading="lazy" />
      </div>
    );
  }

  return (
    <div
      className={`venue-cover ${className}`}
      style={{ background: `linear-gradient(135deg, ${palette.from}, ${palette.to})` }}
      role="img"
      aria-label={name}
    >
      <svg viewBox="0 0 128 108" className="venue-cover__glyph" style={{ color: palette.accent }}>
        <CoverGlyph type={type} />
      </svg>
      <span className="venue-cover__shine" style={{ background: palette.accent }} />
    </div>
  );
}
