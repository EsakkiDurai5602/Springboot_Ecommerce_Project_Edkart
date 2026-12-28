import React from 'react';
import { EdziaMascot } from './EdziaMascot';

const ARM_POSES = {
  idle: { left: 'rotate(8 26 54)', right: 'rotate(-8 94 54)' },
  happy: { left: 'rotate(14 26 54)', right: 'rotate(-36 94 54)' },
  excited: { left: 'rotate(38 26 54)', right: 'rotate(-38 94 54)' },
  celebrating: { left: 'rotate(52 26 54)', right: 'rotate(-52 94 54)' },
  thinking: { left: 'rotate(10 26 54)', right: 'rotate(-68 94 54)' },
  searching: { left: 'rotate(24 26 54)', right: 'rotate(-24 94 54)' },
  curious: { left: 'rotate(12 26 54)', right: 'rotate(-18 94 54)' },
  listening: { left: 'rotate(6 26 54)', right: 'rotate(-6 94 54)' },
  confident: { left: 'rotate(16 26 54)', right: 'rotate(-16 94 54)' },
  encouraging: { left: 'rotate(18 26 54)', right: 'rotate(-30 94 54)' },
  concerned: { left: 'rotate(-6 26 54)', right: 'rotate(6 94 54)' },
  sad: { left: 'rotate(-10 26 54)', right: 'rotate(10 94 54)' },
  neutral: { left: 'rotate(8 26 54)', right: 'rotate(-8 94 54)' },
};

const ACCENT_BY_STATE = {
  idle: '#38BDF8',
  listening: '#60A5FA',
  thinking: '#818CF8',
  searching: '#22D3EE',
  working: '#06B6D4',
  responding: '#38BDF8',
  success: '#34D399',
  error: '#FB7185',
  sleeping: '#64748B',
};

/**
 * Full-body EDZIA character that strictly preserves the approved Luminous Neural Core orb head.
 * Renders collar, floating shoulders, sculpted armored torso, articulated gesturing arms,
 * and tapered levitating lower silhouette.
 */
export const EdziaFullBody = ({
  state = 'idle',
  emotion = 'neutral',
  scale = 1,
  interactive = true,
  className = '',
}) => {
  const accent = ACCENT_BY_STATE[state] || '#38BDF8';
  const pose = ARM_POSES[emotion] || ARM_POSES[state] || ARM_POSES.idle;
  const headTilt = emotion === 'curious' ? '-6deg' : emotion === 'thinking' ? '5deg' : emotion === 'sad' ? '0deg' : '0deg';
  const headOffsetY = emotion === 'sad' ? '3px' : emotion === 'celebrating' ? '-3px' : '0px';

  return (
    <div
      className={`relative inline-flex flex-col items-center select-none ${className}`}
      style={{ width: 120 * scale, height: 158 * scale }}
      aria-label={`EDZIA full body (${emotion})`}
    >
      {/* Approved Luminous Neural Core head */}
      <div
        className="z-10 transition-transform duration-300"
        style={{
          marginBottom: -4 * scale,
          transform: `translateY(${headOffsetY}) rotate(${headTilt})`,
        }}
      >
        <EdziaMascot state={state} size={Math.round(52 * scale)} interactive={interactive} />
      </div>

      {/* Sculpted futuristic body */}
      <svg
        viewBox="0 0 120 112"
        width={120 * scale}
        height={112 * scale}
        className="overflow-visible -mt-1"
      >
        <defs>
          <linearGradient id="edziaBodyGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1E293B" />
            <stop offset="48%" stopColor="#0B1220" />
            <stop offset="100%" stopColor="#050B18" />
          </linearGradient>
          <linearGradient id="edziaTrimGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={accent} stopOpacity="0.9" />
            <stop offset="100%" stopColor="#2563EB" stopOpacity="0.85" />
          </linearGradient>
        </defs>

        {/* Neck energy ring */}
        <rect x="50" y="2" width="20" height="8" rx="4" fill="#0B1220" stroke={accent} strokeWidth="1.2" strokeOpacity="0.65" />

        {/* Left articulated arm */}
        <g style={{ transform: pose.left, transition: 'transform 350ms cubic-bezier(0.22, 1, 0.36, 1)' }}>
          <rect x="18" y="18" width="13" height="38" rx="6.5" fill="url(#edziaBodyGrad)" stroke={accent} strokeWidth="1.2" strokeOpacity="0.55" />
          <circle cx="24.5" cy="58" r="5" fill="#0B1220" stroke={accent} strokeWidth="1.4" />
        </g>

        {/* Right articulated arm */}
        <g style={{ transform: pose.right, transition: 'transform 350ms cubic-bezier(0.22, 1, 0.36, 1)' }}>
          <rect x="89" y="18" width="13" height="38" rx="6.5" fill="url(#edziaBodyGrad)" stroke={accent} strokeWidth="1.2" strokeOpacity="0.55" />
          <circle cx="95.5" cy="58" r="5" fill="#0B1220" stroke={accent} strokeWidth="1.4" />
        </g>

        {/* Floating shoulder pads */}
        <path d="M24 22 Q36 10 49 12 L49 20 Q36 20 28 28 Z" fill="url(#edziaBodyGrad)" stroke={accent} strokeWidth="1.1" strokeOpacity="0.65" />
        <path d="M96 22 Q84 10 71 12 L71 20 Q84 20 92 28 Z" fill="url(#edziaBodyGrad)" stroke={accent} strokeWidth="1.1" strokeOpacity="0.65" />

        {/* Armored chest / upper torso */}
        <path
          d="M36 14 H84 L90 36 L77 68 H43 L30 36 Z"
          fill="url(#edziaBodyGrad)"
          stroke="url(#edziaTrimGrad)"
          strokeWidth="1.6"
        />

        {/* Luminous chest core node */}
        <circle cx="60" cy="36" r="9" fill="#020617" stroke={accent} strokeWidth="1.5" opacity="0.9" />
        <circle cx="60" cy="36" r="4.2" fill={accent} className={state === 'working' || state === 'searching' ? 'animate-pulse' : ''} />

        {/* Subtle torso seam lines */}
        <path d="M44 24 L51 35 M76 24 L69 35" stroke={accent} strokeWidth="1" strokeOpacity="0.4" strokeLinecap="round" />

        {/* Tapered levitating lower core */}
        <path
          d="M46 70 H74 L67 93 H53 Z"
          fill="url(#edziaBodyGrad)"
          stroke={accent}
          strokeWidth="1.2"
          strokeOpacity="0.6"
        />
        <ellipse cx="60" cy="94" rx="8" ry="2.2" fill={accent} opacity="0.7" />

        {/* Ambient floating shadow / hover ring */}
        <ellipse cx="60" cy="105" rx="26" ry="3.8" fill={accent} opacity="0.2" className="animate-pulse" />
      </svg>
    </div>
  );
};
