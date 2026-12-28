import React, { useEffect, useState } from 'react';

export const EDZIA_STYLES = [
  { id: 'aperture', label: 'Aperture' },
  { id: 'wave', label: 'Wave' },
  { id: 'prism', label: 'Prism' },
  { id: 'aurora', label: 'Aurora' },
];

const STATE_PALETTE = {
  idle: { primary: '#38BDF8', secondary: '#2563EB', glow: 'rgba(56,189,248,0.32)', label: 'Ready' },
  listening: { primary: '#60A5FA', secondary: '#3B82F6', glow: 'rgba(96,165,250,0.48)', label: 'Listening' },
  thinking: { primary: '#818CF8', secondary: '#38BDF8', glow: 'rgba(129,140,248,0.52)', label: 'Thinking' },
  searching: { primary: '#22D3EE', secondary: '#2563EB', glow: 'rgba(34,211,238,0.52)', label: 'Searching' },
  working: { primary: '#06B6D4', secondary: '#6366F1', glow: 'rgba(6,182,212,0.56)', label: 'Executing' },
  responding: { primary: '#38BDF8', secondary: '#818CF8', glow: 'rgba(56,189,248,0.44)', label: 'Responding' },
  success: { primary: '#34D399', secondary: '#06B6D4', glow: 'rgba(52,211,153,0.48)', label: 'Complete' },
  error: { primary: '#FB7185', secondary: '#F43F5E', glow: 'rgba(251,113,133,0.48)', label: 'Issue' },
  sleeping: { primary: '#64748B', secondary: '#334155', glow: 'rgba(100,116,139,0.2)', label: 'Standby' },
};

const STORAGE_KEY = 'edzia_core_style';

function loadSavedStyle() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (EDZIA_STYLES.some((s) => s.id === saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'aperture';
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e) => setReduced(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  return reduced;
}

/**
 * EDZIA Luminous Neural Core — sleek futuristic AI identity.
 * No robot head or cartoon face: obsidian glass sphere with dynamic electric-blue/cyan geometry.
 * Click or scroll wheel when `interactive` is true to switch core style (persisted).
 */
export const EdziaMascot = ({
  state = 'idle',
  size = 40,
  interactive = false,
  className = '',
  showLabel = false,
}) => {
  const [styleId, setStyleId] = useState(loadSavedStyle);
  const reducedMotion = useReducedMotion();
  const palette = STATE_PALETTE[state] || STATE_PALETTE.idle;
  const isBusy = state === 'thinking' || state === 'searching' || state === 'working';
  const gradId = `edzia_${styleId}_${size}`;

  const cycleStyle = (dir = 1) => {
    if (!interactive) return;
    setStyleId((prev) => {
      const idx = EDZIA_STYLES.findIndex((s) => s.id === prev);
      const next = EDZIA_STYLES[(idx + dir + EDZIA_STYLES.length) % EDZIA_STYLES.length].id;
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const renderCore = () => {
    if (styleId === 'wave') {
      const bars = isBusy ? [14, 24, 18, 26, 12] : state === 'success' ? [10, 16, 22, 16, 10] : state === 'sleeping' ? [4, 5, 6, 5, 4] : [8, 16, 22, 14, 9];
      return (
        <g>
          {bars.map((h, i) => {
            const x = 15 + i * 6.5;
            const y = 28 - h / 2;
            return (
              <rect
                key={i}
                x={x - 1.7}
                y={y}
                width="3.4"
                height={h}
                rx="1.7"
                fill={`url(#${gradId}_l)`}
                className={!reducedMotion && isBusy ? 'animate-pulse' : ''}
                style={{ animationDelay: `${i * 80}ms`, transition: 'all 260ms ease' }}
              />
            );
          })}
        </g>
      );
    }

    if (styleId === 'prism') {
      return (
        <g className={!reducedMotion && isBusy ? 'origin-center animate-spin' : ''} style={{ animationDuration: '5s' }}>
          <polygon
            points="28,11 43,28 28,45 13,28"
            fill="none"
            stroke={`url(#${gradId}_l)`}
            strokeWidth="1.8"
            opacity="0.9"
          />
          <polygon
            points="28,17 37,28 28,39 19,28"
            fill={`url(#${gradId}_l)`}
            fillOpacity="0.22"
            stroke={palette.primary}
            strokeWidth="1.2"
          />
          <circle cx="28" cy="28" r={state === 'error' ? 3 : 3.8} fill="#E0F2FE" />
        </g>
      );
    }

    if (styleId === 'aurora') {
      return (
        <g>
          <path
            d="M14 31 A15 15 0 0 1 39 17"
            fill="none"
            stroke={`url(#${gradId}_l)`}
            strokeWidth="2.8"
            strokeLinecap="round"
            className={!reducedMotion && isBusy ? 'origin-center animate-spin' : ''}
            style={{ animationDuration: '3.4s' }}
          />
          <path
            d="M42 25 A15 15 0 0 1 17 39"
            fill="none"
            stroke={palette.secondary}
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.85"
          />
          <circle cx="28" cy="28" r={isBusy ? 5.2 : 4.2} fill={palette.primary} opacity="0.9" />
          <circle cx="28" cy="28" r="2" fill="#FFFFFF" />
        </g>
      );
    }

    // Default signature look: Aperture (concentric luminous iris + tilted orbital ring)
    return (
      <g>
        <ellipse
          cx="28"
          cy="28"
          rx="16.5"
          ry="8.5"
          transform="rotate(-24 28 28)"
          fill="none"
          stroke={`url(#${gradId}_l)`}
          strokeWidth="1.5"
          opacity="0.8"
          className={!reducedMotion && isBusy ? 'origin-center animate-spin' : ''}
          style={{ animationDuration: '4.2s' }}
        />
        <circle
          cx="28"
          cy="28"
          r={state === 'listening' ? 11.5 : 10}
          fill="none"
          stroke={palette.primary}
          strokeWidth="1.6"
          strokeDasharray={state === 'working' ? '8 5' : 'none'}
          opacity="0.9"
          style={{ transition: 'all 220ms ease' }}
        />
        <circle cx="28" cy="28" r={state === 'success' ? 6.2 : 5.2} fill={`url(#${gradId}_r)`} />
        <circle cx="26.2" cy="26.2" r="1.6" fill="#FFFFFF" opacity="0.9" />
      </g>
    );
  };

  return (
    <div
      className={`inline-flex items-center gap-2 select-none ${interactive ? 'cursor-pointer' : ''} ${className}`}
      onClick={() => cycleStyle(1)}
      onWheel={(e) => {
        if (!interactive) return;
        e.preventDefault();
        cycleStyle(e.deltaY > 0 ? 1 : -1);
      }}
      role={interactive ? 'button' : 'img'}
      aria-label={`EDZIA ${styleId} core — ${palette.label}`}
      title={interactive ? `EDZIA · ${styleId} — click or scroll to change style` : `EDZIA · ${palette.label}`}
    >
      <div
        style={{
          width: size,
          height: size,
          boxShadow: `0 0 ${isBusy ? 20 : 12}px ${palette.glow}, inset 0 1px 1px rgba(255,255,255,0.18)`,
          borderRadius: '9999px',
        }}
        className={`relative flex items-center justify-center rounded-full bg-gradient-to-br from-slate-900 via-[#050B18] to-black border border-sky-400/35 transition-transform duration-200 ${
          !reducedMotion && isBusy ? 'scale-105' : 'hover:scale-105'
        }`}
      >
        <svg viewBox="0 0 56 56" width={size} height={size} className="overflow-visible">
          <defs>
            <linearGradient id={`${gradId}_l`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={palette.primary} />
              <stop offset="100%" stopColor={palette.secondary} />
            </linearGradient>
            <radialGradient id={`${gradId}_r`} cx="35%" cy="35%" r="70%">
              <stop offset="0%" stopColor="#E0F2FE" />
              <stop offset="45%" stopColor={palette.primary} />
              <stop offset="100%" stopColor={palette.secondary} />
            </radialGradient>
          </defs>
          {/* Subtle top specular glass sheen */}
          <path d="M13 18 A18 18 0 0 1 43 18" fill="none" stroke="#FFFFFF" strokeWidth="1" strokeOpacity="0.16" strokeLinecap="round" />
          {renderCore()}
        </svg>
      </div>
      {showLabel && (
        <div className="leading-tight">
          <div className="text-[11px] font-extrabold text-slate-900 dark:text-white tracking-wider">EDZIA</div>
          <div className="text-[10px] font-semibold" style={{ color: palette.primary }}>
            {palette.label}
          </div>
        </div>
      )}
    </div>
  );
};
