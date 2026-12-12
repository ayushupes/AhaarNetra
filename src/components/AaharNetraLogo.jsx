import React from 'react';

export function AaharNetraLogo({ className = 'w-9 h-9', variant = 'color' }) {
  const isMono = variant === 'monochrome';
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      role="img"
      aria-label="Aahar_Netra Third Eye, Leaf, and Barcode Logo"
    >
      <rect
        width="64"
        height="64"
        rx="16"
        className={isMono ? 'fill-current opacity-10' : 'fill-[#0B1613] dark:fill-[#11221d]'}
      />
      {/* Third Eye outer contour */}
      <path
        d="M10 32C16.5 21 24 16 32 16C40 16 47.5 21 54 32C47.5 43 40 48 32 48C24 48 16.5 43 10 32Z"
        stroke={isMono ? 'currentColor' : '#34D399'}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Botanical Leaf iris */}
      <path
        d="M32 21C27.5 24 25 28.2 25 32.5C25 36.8 28.1 40 32 40C35.9 40 39 36.8 39 32.5C39 28.2 36.5 24 32 21Z"
        fill={isMono ? 'none' : '#064E3B'}
        stroke={isMono ? 'currentColor' : '#D4AF77'}
        strokeWidth="2"
      />
      {/* Subtle barcode elements inside the iris */}
      <rect x="29" y="27" width="1.8" height="9" rx="0.9" fill={isMono ? 'currentColor' : '#F8F5ED'} />
      <rect x="32.2" y="25.5" width="1.3" height="12" rx="0.65" fill={isMono ? 'currentColor' : '#34D399'} />
      <rect x="34.8" y="28" width="1.5" height="8" rx="0.75" fill={isMono ? 'currentColor' : '#D4AF77'} />
      {/* Subtle saffron/gold third-eye bindu */}
      <circle cx="32" cy="11.5" r="2.2" fill={isMono ? 'currentColor' : '#E88B2E'} />
    </svg>
  );
}

export function BrandWordmark({ showTagline = false }) {
  return (
    <div className="flex items-center gap-3">
      <AaharNetraLogo className="w-10 h-10 shrink-0" />
      <div className="leading-tight">
        <div className="flex items-baseline gap-1.5">
          <span className="text-lg sm:text-xl font-extrabold tracking-tight text-[#0B1613] dark:text-[#F8F5ED]">
            Aahar_Netra
          </span>
          <span className="hidden sm:inline-block text-[10px] font-semibold uppercase tracking-widest text-[#B88B4A] dark:text-[#D4AF77]">
            Trinetra Tandav
          </span>
        </div>
        {showTagline && (
          <p className="text-[11px] font-medium text-[#3F4E48] dark:text-[#B7C7C0]">
            The Third Eye for What You Consume.
          </p>
        )}
      </div>
    </div>
  );
}
