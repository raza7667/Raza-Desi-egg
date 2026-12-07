import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'light' | 'dark';
  showTagline?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  variant = 'light',
  showTagline = false,
}) => {
  const iconDim = size === 'sm' ? 'w-9 h-9' : size === 'lg' ? 'w-14 h-14' : 'w-10 h-10';
  const titleClass =
    size === 'sm'
      ? 'text-base font-bold'
      : size === 'lg'
        ? 'text-2xl sm:text-3xl font-bold'
        : 'text-lg sm:text-xl font-bold';
  const textColor = variant === 'light' ? 'text-[#FAF7F0]' : 'text-[#0E291D]';
  const accentColor = variant === 'light' ? 'text-[#F0B941]' : 'text-[#A67010]';

  return (
    <div className="inline-flex items-center gap-3 shrink-0">
      <svg
        viewBox="0 0 120 120"
        fill="none"
        className={`${iconDim} shrink-0 drop-shadow-sm`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="radLogoGold" x1="20" y1="14" x2="100" y2="106" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F8D26A" />
            <stop offset="55%" stopColor="#E5A93C" />
            <stop offset="100%" stopColor="#B87A14" />
          </linearGradient>
        </defs>
        <rect width="120" height="120" rx="26" fill="#0E291D" />
        <rect x="4" y="4" width="112" height="112" rx="22" stroke="url(#radLogoGold)" strokeWidth="2.5" strokeOpacity="0.7" />
        {/* Royal Crown */}
        <path
          d="M34 44L29 25L46 34L60 19L74 34L91 25L86 44H34Z"
          fill="url(#radLogoGold)"
          stroke="#FFF6D6"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <rect x="33" y="46" width="54" height="5.5" rx="2.75" fill="url(#radLogoGold)" />
        <circle cx="29" cy="24" r="3" fill="#F8D26A" />
        <circle cx="60" cy="18" r="3.5" fill="#F8D26A" />
        <circle cx="91" cy="24" r="3" fill="#F8D26A" />
        <circle cx="60" cy="37" r="3.2" fill="#B91C1C" stroke="#FFF6D6" strokeWidth="1" />
        {/* Egg Symbol */}
        <path
          d="M60 55C47.5 55 39 72 39 84.5C39 98 48.2 105.5 60 105.5C71.8 105.5 81 98 81 84.5C81 72 72.5 55 60 55Z"
          fill="#FAF7F0"
          stroke="url(#radLogoGold)"
          strokeWidth="2.5"
        />
        <circle cx="60" cy="85" r="11" fill="url(#radLogoGold)" />
        <ellipse cx="56.5" cy="81" rx="3" ry="1.8" transform="rotate(-30 56.5 81)" fill="#FFFDF7" fillOpacity="0.75" />
      </svg>

      <div className="min-w-0">
        <span className={`font-display tracking-tight whitespace-nowrap block leading-tight ${titleClass} ${textColor}`}>
          Raja Anda Dukaan
        </span>
        {showTagline && (
          <span className={`text-xs font-medium block mt-0.5 whitespace-nowrap ${accentColor}`}>
            स्वाद ऐसा कि बार-बार खाने का मन करे!
          </span>
        )}
      </div>
    </div>
  );
};
