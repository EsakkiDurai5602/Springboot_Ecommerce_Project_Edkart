import React, { useState } from 'react';

export const EDZIA_FACES = [
  { id: 'classic', label: 'Classic' },
  { id: 'visor', label: 'Visor' },
  { id: 'pulse', label: 'Pulse' },
  { id: 'orbit', label: 'Orbit' },
];

const STATE_META = {
  idle: { color: '#38BDF8', ring: 'rgba(56,189,248,0.28)', label: 'Online' },
  listening: { color: '#60A5FA', ring: 'rgba(96,165,250,0.4)', label: 'Listening' },
  thinking: { color: '#818CF8', ring: 'rgba(129,140,248,0.45)', label: 'Thinking...' },
  searching: { color: '#22D3EE', ring: 'rgba(34,211,238,0.45)', label: 'Searching...' },
  working: { color: '#06B6D4', ring: 'rgba(6,182,212,0.5)', label: 'Working...' },
  responding: { color: '#38BDF8', ring: 'rgba(56,189,248,0.4)', label: 'Replying...' },
  success: { color: '#34D399', ring: 'rgba(52,211,153,0.45)', label: 'Done' },
  error: { color: '#FB7185', ring: 'rgba(251,113,133,0.45)', label: 'Retry' },
  sleeping: { color: '#64748B', ring: 'rgba(100,116,139,0.22)', label: 'Standby' },
};

const STORAGE_KEY = 'edzia_face_variant';

function getInitialFace() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (EDZIA_FACES.some((f) => f.id === saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'classic';
}

/**
 * Compact, futuristic animated EDZIA mascot.
 * Click or scroll wheel to cycle face styles; reacts automatically to real AI/MCP state.
 */
export const EdziaMascot = ({
  state = 'idle',
  size = 42,
  interactive = false,
  className = '',
  showLabel = false,
}) => {
  const [face, setFace] = useState(getInitialFace);
  const meta = STATE_META[state] || STATE_META.idle;
  const accent = meta.color;

  const cycleFace = (dir = 1) => {
    if (!interactive) return;
    setFace((prev) => {
      const idx = EDZIA_FACES.findIndex((f) => f.id === prev);
      const next = EDZIA_FACES[(idx + dir + EDZIA_FACES.length) % EDZIA_FACES.length].id;
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const isBusy = state === 'thinking' || state === 'searching' || state === 'working';

  const renderEyes = () => {
    if (state === 'success') {
      return (
        <>
          <path d="M18 28 Q21 24 24 28" stroke={accent} strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <path d="M32 28 Q35 24 38 28" stroke={accent} strokeWidth="2.4" fill="none" strokeLinecap="round" />
        </>
      );
    }
    if (state === 'error') {
      return (
        <>
          <line x1="18" y1="25" x2="23" y2="29" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="23" y1="25" x2="18" y2="29" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="33" y1="25" x2="38" y2="29" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="38" y1="25" x2="33" y2="29" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
        </>
      );
    }
    if (state === 'sleeping') {
      return (
        <>
          <line x1="18" y1="27" x2="24" y2="27" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="32" y1="27" x2="38" y2="27" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
        </>
      );
    }
    if (face === 'visor') {
      return (
        <rect
          x="16"
          y="23.5"
          width="24"
          height="7"
          rx="3.5"
          fill={accent}
          opacity={isBusy ? 0.95 : 0.85}
          className={isBusy ? 'animate-pulse' : ''}
        />
      );
    }
    if (face === 'pulse') {
      return (
        <>
          <circle cx="21" cy="27" r={state === 'listening' ? 4 : 3.2} fill={accent} className={isBusy ? 'animate-ping' : ''} />
          <circle cx="21" cy="27" r="2.6" fill={accent} />
          <circle cx="35" cy="27" r={state === 'listening' ? 4 : 3.2} fill={accent} className={isBusy ? 'animate-ping' : ''} />
          <circle cx="35" cy="27" r="2.6" fill={accent} />
        </>
      );
    }
    if (face === 'orbit') {
      return (
        <>
          <rect x="17.5" y="24" width="7" height="6" rx="2.5" fill={accent} />
          <rect x="31.5" y="24" width="7" height="6" rx="2.5" fill={accent} />
          <circle cx="28" cy="34" r="1.4" fill={accent} opacity="0.85" />
        </>
      );
    }
    return (
      <>
        <ellipse cx="21" cy="27" rx="3.4" ry={state === 'listening' ? 4.4 : 3.8} fill={accent} />
        <ellipse cx="35" cy="27" rx="3.4" ry={state === 'listening' ? 4.4 : 3.8} fill={accent} />
        <circle cx="20" cy="25.6" r="1.1" fill="#E0F2FE" />
        <circle cx="34" cy="25.6" r="1.1" fill="#E0F2FE" />
      </>
    );
  };

  return (
    <div
      className={`inline-flex items-center gap-2 select-none ${interactive ? 'cursor-pointer' : ''} ${className}`}
      onClick={() => cycleFace(1)}
      onWheel={(e) => {
        if (!interactive) return;
        e.preventDefault();
        cycleFace(e.deltaY > 0 ? 1 : -1);
      }}
      title={interactive ? `EDZIA (${face} face) — click or scroll to switch face` : `EDZIA · ${meta.label}`}
    >
      <div
        style={{
          width: size,
          height: size,
          boxShadow: `0 0 14px ${meta.ring}`,
          borderRadius: '14px',
        }}
        className={`relative flex items-center justify-center bg-slate-950 border border-slate-700/80 transition-transform duration-300 ${
          isBusy ? 'scale-105' : 'hover:scale-105'
        }`}
      >
        <svg viewBox="0 0 56 56" width={size} height={size} className="overflow-visible">
          {/* Subtle top antenna */}
          <line x1="28" y1="6" x2="28" y2="12" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="28" cy="5.5" r="2.6" fill={accent} className={isBusy ? 'animate-pulse' : ''} />
          {/* Rounded geometric head/body */}
          <rect x="8" y="12" width="40" height="32" rx="13" fill="#0B1220" stroke={accent} strokeWidth="1.6" strokeOpacity="0.65" />
          {/* Dark glossy face screen */}
          <rect x="12.5" y="17.5" width="31" height="21" rx="8" fill="#020617" stroke="#1E293B" strokeWidth="1" />
          {/* Expressive eyes */}
          {renderEyes()}
          {/* Friendly mouth curve on normal/success states */}
          {state === 'success' ? (
            <path d="M23 33 Q28 36.5 33 33" stroke={accent} strokeWidth="1.8" fill="none" strokeLinecap="round" />
          ) : state === 'error' ? (
            <path d="M24 34.5 Q28 32 32 34.5" stroke={accent} strokeWidth="1.6" fill="none" strokeLinecap="round" />
          ) : face !== 'orbit' ? (
            <path d="M24.5 33.5 Q28 35.5 31.5 33.5" stroke={accent} strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.7" />
          ) : null}
          {/* Subtle floating hover base */}
          <ellipse cx="28" cy="49" rx="11" ry="2.2" fill={accent} opacity={isBusy ? 0.45 : 0.22} />
        </svg>
      </div>
      {showLabel && (
        <div className="leading-tight">
          <div className="text-[11px] font-bold text-slate-900 dark:text-white tracking-tight">EDZIA</div>
          <div className="text-[10px] font-medium" style={{ color: accent }}>
            {meta.label}
          </div>
        </div>
      )}
    </div>
  );
};
