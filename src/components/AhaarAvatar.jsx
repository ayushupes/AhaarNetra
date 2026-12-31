import React from 'react';

/**
 * Living animated Ahaar companion orb combining Netra vision geometry,
 * organic breathing aurora waves, reactive acoustic ripples, and human-like
 * audio-driven waveform response.
 *
 * States: 'idle' | 'listening' | 'thinking' | 'speaking' | 'success' | 'error'
 */
export default function AhaarAvatar({
  state = 'idle',
  audioLevel = 0,
  size = 64,
  reducedMotion = false,
  onClick,
  ariaLabel,
  className = '',
}) {
  const level = Math.max(0, Math.min(1, Number(audioLevel) || 0));
  const isSpeaking = state === 'speaking';
  const isListening = state === 'listening';
  const isThinking = state === 'thinking';
  const isLarge = size >= 96;

  const palette = isListening
    ? { core: '#34D399', secondary: '#06B6D4', ring: '#34D399' }
    : isSpeaking
      ? { core: '#FF5A64', secondary: '#F5A23A', ring: '#F5A23A' }
      : isThinking
        ? { core: '#E8B04B', secondary: '#E11D2E', ring: '#E8B04B' }
        : state === 'success'
          ? { core: '#2FBF71', secondary: '#34D399', ring: '#2FBF71' }
          : state === 'error'
            ? { core: '#F0444F', secondary: '#B91C1C', ring: '#F0444F' }
            : { core: '#E11D2E', secondary: '#E8B04B', ring: '#E11D2E' };

  const dynamicScale = reducedMotion
    ? 1
    : isSpeaking
      ? 1 + level * 0.14
      : isListening
        ? 1 + level * 0.1
        : 1;

  const barMultipliers = [0.42, 0.72, 0.95, 1.0, 0.85, 0.65, 0.38];

  const inner = (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
      aria-label={ariaLabel || `Ahaar companion is ${state}`}
      role={onClick ? undefined : 'img'}
    >
      {/* Inline scoped keyframes for organic breathing, blinking & aurora motion */}
      <style>{`
        @keyframes ahaarBreathe {
          0%, 100% { transform: scale(1) rotate(0deg); opacity: 0.45; }
          50% { transform: scale(1.12) rotate(12deg); opacity: 0.75; }
        }
        @keyframes ahaarRipple {
          0% { transform: scale(0.88); opacity: 0.65; }
          100% { transform: scale(1.42); opacity: 0; }
        }
        @keyframes ahaarBlink {
          0%, 92%, 100% { transform: scaleY(1); }
          96% { transform: scaleY(0.12); }
        }
      `}</style>

      {/* Outer plasma ambient halo */}
      {!reducedMotion && (
        <span
          className="absolute inset-0 rounded-full blur-md pointer-events-none transition-colors duration-300"
          style={{
            background: `radial-gradient(circle at 35% 35%, ${palette.secondary}55 0%, ${palette.core}44 48%, transparent 74%)`,
            animation:
              isListening || isSpeaking
                ? undefined
                : 'ahaarBreathe 4.2s ease-in-out infinite',
            transform:
              isListening || isSpeaking
                ? `scale(${1.14 + level * 0.34})`
                : undefined,
            transition: 'transform 90ms ease-out',
          }}
        />
      )}

      {/* Expanding sonar ripple while listening or speaking */}
      {!reducedMotion && (isListening || isSpeaking) && (
        <>
          <span
            className="absolute inset-0 rounded-full border pointer-events-none"
            style={{
              borderColor: palette.ring,
              animation: 'ahaarRipple 1.6s cubic-bezier(0.22, 1, 0.36, 1) infinite',
            }}
          />
          {isLarge && (
            <span
              className="absolute inset-0 rounded-full border pointer-events-none"
              style={{
                borderColor: palette.secondary,
                animation: 'ahaarRipple 1.6s cubic-bezier(0.22, 1, 0.36, 1) 0.75s infinite',
              }}
            />
          )}
        </>
      )}

      <svg
        viewBox="0 0 120 120"
        width={size}
        height={size}
        className="relative z-10 overflow-visible"
        style={{
          transform: `scale(${dynamicScale})`,
          transition: reducedMotion ? 'none' : 'transform 100ms ease-out',
        }}
      >
        <defs>
          <radialGradient id="ahaarOrbBg" cx="38%" cy="32%" r="70%">
            <stop offset="0%" stopColor="#2B2B3A" />
            <stop offset="55%" stopColor="#171720" />
            <stop offset="100%" stopColor="#0C0C10" />
          </radialGradient>
          <linearGradient id="ahaarAuraRing" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.core} />
            <stop offset="50%" stopColor={palette.secondary} />
            <stop offset="100%" stopColor={palette.ring} />
          </linearGradient>
          <radialGradient id="ahaarIrisGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={palette.secondary} stopOpacity="0.95" />
            <stop offset="60%" stopColor={palette.core} stopOpacity="0.85" />
            <stop offset="100%" stopColor={palette.core} stopOpacity="0.1" />
          </radialGradient>
        </defs>

        {/* Glassy sphere shell */}
        <circle
          cx="60"
          cy="60"
          r="53"
          fill="url(#ahaarOrbBg)"
          stroke="url(#ahaarAuraRing)"
          strokeWidth={isListening || isSpeaking ? 3 : 2.2}
        />

        {/* Rotating sacred orbital filaments */}
        <circle
          cx="60"
          cy="60"
          r="46"
          fill="none"
          stroke={palette.secondary}
          strokeOpacity={isThinking ? 0.8 : 0.35}
          strokeWidth={isThinking ? 2.4 : 1.3}
          strokeDasharray={isThinking ? '18 9 6 9' : '24 14'}
        >
          {!reducedMotion && (
            <animateTransform
              attributeName="transform"
              type="rotate"
              from="0 60 60"
              to="360 60 60"
              dur={isThinking ? '2.2s' : isSpeaking ? '5s' : '12s'}
              repeatCount="indefinite"
            />
          )}
        </circle>

        <circle
          cx="60"
          cy="60"
          r="41"
          fill="none"
          stroke={palette.core}
          strokeOpacity={0.28}
          strokeWidth="1"
          strokeDasharray="10 18"
        >
          {!reducedMotion && (
            <animateTransform
              attributeName="transform"
              type="rotate"
              from="360 60 60"
              to="0 60 60"
              dur="9s"
              repeatCount="indefinite"
            />
          )}
        </circle>

        {/* Organic Netra almond aperture with gentle blink in idle */}
        <g
          style={
            !reducedMotion && state === 'idle'
              ? { transformOrigin: '60px 60px', animation: 'ahaarBlink 5.4s ease-in-out infinite' }
              : undefined
          }
        >
          <path
            d="M22 60 Q60 27 98 60 Q60 93 22 60 Z"
            fill="#121218"
            stroke="#ECECF2"
            strokeOpacity="0.92"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />

          {/* Soft ambient iris glow inside eye */}
          <circle cx="60" cy="60" r={isSpeaking || isListening ? 17 + level * 4 : 16} fill="url(#ahaarIrisGlow)" fillOpacity="0.32" />
          <circle cx="60" cy="60" r="15.5" fill="none" stroke={palette.ring} strokeWidth="1.8" />

          {/* Fluid equalizer bars when speaking OR listening loudly */}
          {isSpeaking || (isListening && level > 0.08) ? (
            <g fill={isListening ? '#34D399' : '#F8FAFC'}>
              {barMultipliers.map((mult, idx) => {
                const x = 42 + idx * 6;
                const activeEnergy = Math.max(0.18, level);
                const barH = Math.max(5, Math.min(26, Math.round(7 + mult * activeEnergy * 21)));
                return (
                  <rect
                    key={idx}
                    x={x - 1.8}
                    y={60 - barH / 2}
                    width="3.6"
                    height={barH}
                    rx="1.8"
                    style={{ transition: 'height 80ms ease-out, y 80ms ease-out' }}
                  />
                );
              })}
            </g>
          ) : state === 'success' ? (
            <path
              d="M51 60 L57.5 66.5 L70 53"
              fill="none"
              stroke="#2FBF71"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : (
            <g>
              <circle
                cx="60"
                cy="60"
                r={isListening ? 8.5 + level * 3 : 7.5}
                fill={palette.core}
              />
              {/* Specular reflection highlight for lifelike eye depth */}
              <circle cx="57" cy="56.5" r="2.2" fill="#FFFFFF" fillOpacity="0.88" />
              <circle cx="63.5" cy="63" r="1.1" fill="#FFFFFF" fillOpacity="0.5" />
            </g>
          )}
        </g>

        {/* Crown awareness diamond */}
        <path
          d="M60 13 L63.2 21 L60 24.5 L56.8 21 Z"
          fill="#E8B04B"
          opacity={state === 'idle' ? 0.78 : 1}
        />
      </svg>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel || `Ahaar companion (${state})`}
        className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A64] transition-transform active:scale-95 cursor-pointer"
      >
        {inner}
      </button>
    );
  }

  return inner;
}
