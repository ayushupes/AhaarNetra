import React from 'react';

export function AaharNetraLogo({ className = 'w-10 h-10', variant = 'color' }) {
  const isMono = variant === 'monochrome';
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      role="img"
      aria-label="Aahar Netra third-eye and trishul logo"
    >
      <rect
        x="1"
        y="1"
        width="62"
        height="62"
        rx="14"
        fill={isMono ? 'transparent' : '#17171C'}
        stroke={isMono ? 'currentColor' : '#2C2C34'}
        strokeWidth="2"
      />
      {/* Subtle silver trishul tip above the third eye */}
      <path
        d="M32 7V17M25.5 11.5C25.5 14.5 28.2 16 32 16C35.8 16 38.5 14.5 38.5 11.5"
        stroke={isMono ? 'currentColor' : '#C9CCD3'}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M32 6L29.6 10.5H34.4L32 6Z"
        fill={isMono ? 'currentColor' : '#C9CCD3'}
      />
      {/* Silver almond third-eye outline */}
      <path
        d="M11 35C17.5 24 24.5 19.5 32 19.5C39.5 19.5 46.5 24 53 35C46.5 46 39.5 50.5 32 50.5C24.5 50.5 17.5 46 11 35Z"
        stroke={isMono ? 'currentColor' : '#C9CCD3'}
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      {/* Brand-red iris & deep pupil */}
      <circle cx="32" cy="35" r="8.5" fill={isMono ? 'currentColor' : '#E11D2E'} />
      <circle cx="32" cy="35" r="3.4" fill={isMono ? '#17171C' : '#0D0D10'} />
      <circle cx="34.6" cy="32.4" r="1.3" fill={isMono ? 'currentColor' : '#F3F3F5'} />
    </svg>
  );
}

export function BrandWordmark() {
  return (
    <div className="flex items-center gap-2.5 sm:gap-3">
      <AaharNetraLogo className="w-11 h-11 shrink-0" />
      <div className="flex flex-col justify-center leading-none">
        <div className="font-display font-bold uppercase text-[24px] sm:text-[26px] tracking-wide leading-[0.9]">
          <span className="text-[#F3F3F5]">AAHAR</span>{' '}
          <span className="text-[#E11D2E]">NETRA</span>
        </div>
        <div className="flex items-center gap-1.5 mt-1 text-[10px] sm:text-[11px] font-bold tracking-wider uppercase leading-none">
          <span className="text-[#8E909B]" aria-hidden="true">×</span>
          <img
            src="/trinetra-tandav-logo.jpg"
            alt=""
            className="w-5 h-5 rounded-full object-cover border border-[#C9CCD3]/60 ring-1 ring-[#E11D2E]/80 shrink-0"
          />
          <span>
            <span className="text-[#C9CCD3]">TRINETRA_</span>
            <span className="text-[#FF5A64]">TANDAV</span>
          </span>
        </div>
      </div>
    </div>
  );
}
