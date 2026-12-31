import React from 'react';

/**
 * Original abstract Ahaar companion avatar combining Netra (vision/third eye),
 * energy pulse, and reactive voice geometry.
 *
 * States: 'idle' | 'listening' | 'thinking' | 'speaking' | 'success' | 'error'
 */
export default function AhaarAvatar({
  state = 'idle',
  audioLevel = 0,
  size = 64,
  reducedMotion = false,
  className = '',
}) {
  const clampedLevel = Math.max(0, Math.min(1, Number(audioLevel) || 0));
  const pulseScale = state === 'speaking' && !reducedMotion ? 1 + clampedLevel * 0.14 : 1;
  const ringStroke =
    state === 'listening'
      ? '#34D399'
      : state === 'speaking'
      ? '#F5A23A'
      : state === 'thinking'
      ? '#E8B04B'
      : state === 'success'
      ? '#2FBF71'
      : state === 'error'
      ? '#F0444F'
      : '#E11D2E';

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
      aria-label={`Ahaar companion is ${state}`}
      role="img"
    >
      {/* Ambient aura */}
      {!reducedMotion && (state === 'listening' || state === 'speaking' || state === 'thinking') && (
        <span
          className="absolute inset-0 rounded-full opacity-30 transition-transform duration-150"
          style={{
            background: `radial-gradient(circle, ${ringStroke} 0%, transparent 70%)`,
            transform: `scale(${state === 'speaking' ? 1.15 + clampedLevel * 0.25 : 1.18})`,
          }}
        />
      )}

      <svg
        viewBox="0 0 120 120"
        width={size}
        height={size}
        className="relative z-10 overflow-visible"
        style={{
          transform: `scale(${pulseScale})`,
          transition: reducedMotion ? 'none' : 'transform 120ms ease-out',
        }}
      >
        <defs>
          <radialGradient id="ahaarCoreGrad" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="#262632" />
            <stop offset="100%" stopColor="#121217" />
          </radialGradient>
        </defs>

        {/* Outer circular orbital ring */}
        <circle
          cx="60"
          cy="60"
          r="54"
          fill="url(#ahaarCoreGrad)"
          stroke={ringStroke}
          strokeWidth="2.5"
          strokeDasharray={state === 'thinking' ? '14 8' : undefined}
        >
          {state === 'thinking' && !reducedMotion && (
            <animateTransform
              attributeName="transform"
              type="rotate"
              from="0 60 60"
              to="360 60 60"
              dur="4s"
              repeatCount="indefinite"
            />
          )}
        </circle>

        {/* Subtle geometric leaf/horizon arc */}
        <path
          d="M28 76 Q60 95 92 76"
          fill="none"
          stroke="#2C2C38"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Netra almond outline */}
        <path
          d="M22 60 Q60 28 98 60 Q60 92 22 60 Z"
          fill="#181820"
          stroke="#E3E4EC"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />

        {/* Iris ring */}
        <circle cx="60" cy="60" r="16" fill="none" stroke={ringStroke} strokeWidth="2.2" />

        {/* Dynamic center pupil / voice equalizer */}
        {state === 'speaking' ? (
          <g fill={ringStroke}>
            {[
              { x: 49, base: 10 },
              { x: 56, base: 18 },
              { x: 64, base: 14 },
              { x: 71, base: 9 },
            ].map((bar, idx) => {
              const h = Math.max(6, Math.round(bar.base * (0.65 + clampedLevel * 0.9)));
              return (
                <rect
                  key={idx}
                  x={bar.x - 2}
                  y={60 - h / 2}
                  width="4"
                  height={h}
                  rx="2"
                />
              );
            })}
          </g>
        ) : state === 'success' ? (
          <path
            d="M52 60 L58 66 L70 53"
            fill="none"
            stroke="#2FBF71"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <circle
            cx="60"
            cy="60"
            r={state === 'listening' ? 8.5 : 7}
            fill={ringStroke}
          />
        )}

        {/* Small crown spark representing awareness */}
        <path
          d="M60 15 L63 22 L60 25 L57 22 Z"
          fill="#E8B04B"
          opacity={state === 'idle' ? 0.7 : 1}
        />
      </svg>
    </div>
  );
}
