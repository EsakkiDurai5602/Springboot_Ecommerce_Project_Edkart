import React, { useEffect, useState } from 'react';

export const EDZIA_STYLES = [
  { id: 'bloom', label: 'Bloom' },
  { id: 'starlight', label: 'Starlight' },
  { id: 'aurora', label: 'Aurora' },
  { id: 'minimal', label: 'Minimal' },
];

const STATE_PALETTE = {
  idle: { a: '#38BDF8', b: '#6366F1', c: '#A855F7', label: 'Ready' },
  happy: { a: '#22D3EE', b: '#3B82F6', c: '#8B5CF6', label: 'Happy' },
  listening: { a: '#60A5FA', b: '#6366F1', c: '#C084FC', label: 'Listening' },
  thinking: { a: '#818CF8', b: '#8B5CF6', c: '#38BDF8', label: 'Thinking' },
  curious: { a: '#22D3EE', b: '#3B82F6', c: '#A855F7', label: 'Curious' },
  searching: { a: '#22D3EE', b: '#2563EB', c: '#7C3AED', label: 'Searching' },
  working: { a: '#06B6D4', b: '#6366F1', c: '#EC4899', label: 'Working' },
  responding: { a: '#38BDF8', b: '#4F46E5', c: '#A855F7', label: 'Replying' },
  surprised: { a: '#F59E0B', b: '#3B82F6', c: '#A855F7', label: 'Whoa!' },
  success: { a: '#34D399', b: '#06B6D4', c: '#3B82F6', label: 'Done' },
  concerned: { a: '#FB7185', b: '#F59E0B', c: '#6366F1', label: 'Here to help' },
  error: { a: '#FB7185', b: '#F43F5E', c: '#8B5CF6', label: 'Issue' },
  sleeping: { a: '#64748B', b: '#475569', c: '#6366F1', label: 'Standby' },
};

const STORAGE_KEY = 'edzia_face_style';

function loadSavedStyle() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (EDZIA_STYLES.some((s) => s.id === saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'bloom';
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
 * EDZIA Cute AI Face Avatar (face only — no body).
 * Minimal, expressive, stylish, with vibrant blue / cyan / violet gradients.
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
  const p = STATE_PALETTE[state] || STATE_PALETTE.idle;
  const isBusy = state === 'thinking' || state === 'searching' || state === 'working';
  const uid = `edzia_face_${styleId}_${size}`;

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

  const renderEyes = () => {
    if (state === 'success' || state === 'happy') {
      return (
        <>
          <path d="M16.5 26.5 Q20.5 21.5 24.5 26.5" stroke="#E0F2FE" strokeWidth="2.8" fill="none" strokeLinecap="round" />
          <path d="M31.5 26.5 Q35.5 21.5 39.5 26.5" stroke="#E0F2FE" strokeWidth="2.8" fill="none" strokeLinecap="round" />
        </>
      );
    }
    if (state === 'sleeping') {
      return (
        <>
          <path d="M17 26.5 Q20.5 28.5 24 26.5" stroke="#CBD5E1" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <path d="M32 26.5 Q35.5 28.5 39 26.5" stroke="#CBD5E1" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        </>
      );
    }
    if (state === 'surprised') {
      return (
        <>
          <circle cx="20.5" cy="25.5" r="4.4" fill="#F8FAFC" />
          <circle cx="20.5" cy="25.5" r="2.1" fill={p.b} />
          <circle cx="35.5" cy="25.5" r="4.4" fill="#F8FAFC" />
          <circle cx="35.5" cy="25.5" r="2.1" fill={p.b} />
        </>
      );
    }
    if (state === 'concerned' || state === 'error') {
      return (
        <>
          <ellipse cx="20.5" cy="26.5" rx="3.4" ry="3.8" fill="#F8FAFC" />
          <circle cx="21.4" cy="25.2" r="1.2" fill={p.a} />
          <ellipse cx="35.5" cy="26.5" rx="3.4" ry="3.8" fill="#F8FAFC" />
          <circle cx="36.4" cy="25.2" r="1.2" fill={p.a} />
          <path d="M16.5 20.5 L22.5 22" stroke="#FDE68A" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
          <path d="M39.5 20.5 L33.5 22" stroke="#FDE68A" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
        </>
      );
    }
    if (state === 'thinking' || state === 'curious') {
      return (
        <>
          <ellipse cx="20.5" cy="24.5" rx="3.6" ry="4.4" fill="#F8FAFC" />
          <circle cx="21.6" cy="23.2" r="1.5" fill="#38BDF8" />
          <ellipse cx="35.5" cy="25.5" rx="3.2" ry="3.5" fill="#F8FAFC" />
          <circle cx="36.4" cy="24.3" r="1.3" fill="#A855F7" />
        </>
      );
    }
    if (styleId === 'minimal') {
      return (
        <>
          <rect x="17" y="23" width="7" height="6.5" rx="3.2" fill="#E0F2FE" />
          <rect x="32" y="23" width="7" height="6.5" rx="3.2" fill="#E0F2FE" />
        </>
      );
    }
    // Cute expressive signature eyes
    return (
      <>
        <ellipse cx="20.5" cy="26" rx="3.9" ry={isBusy ? 3.2 : 4.6} fill="#FFFFFF" className={!reducedMotion && isBusy ? 'animate-pulse' : ''} />
        <ellipse cx="35.5" cy="26" rx="3.9" ry={isBusy ? 3.2 : 4.6} fill="#FFFFFF" className={!reducedMotion && isBusy ? 'animate-pulse' : ''} />
        <circle cx="21.6" cy="24.5" r="1.5" fill={p.a} />
        <circle cx="36.6" cy="24.5" r="1.5" fill={p.a} />
        <circle cx="19.3" cy="27.3" r="0.8" fill={p.c} opacity="0.85" />
        <circle cx="34.3" cy="27.3" r="0.8" fill={p.c} opacity="0.85" />
      </>
    );
  };

  const renderMouth = () => {
    if (state === 'surprised') {
      return <ellipse cx="28" cy="34.8" rx="2.4" ry="2.8" fill="#E0F2FE" opacity="0.9" />;
    }
    if (state === 'concerned' || state === 'error') {
      return <path d="M23.5 35.5 Q28 32.8 32.5 35.5" stroke="#E0F2FE" strokeWidth="2.1" fill="none" strokeLinecap="round" />;
    }
    if (state === 'thinking') {
      return <path d="M24.5 34.5 Q28 34.5 31.5 33.4" stroke="#E0F2FE" strokeWidth="2.1" fill="none" strokeLinecap="round" />;
    }
    if (state === 'success' || state === 'happy') {
      return <path d="M22.5 33.2 Q28 38.6 33.5 33.2" stroke="#FFFFFF" strokeWidth="2.3" fill="none" strokeLinecap="round" />;
    }
    return <path d="M23.8 33.6 Q28 37.2 32.2 33.6" stroke="#E0F2FE" strokeWidth="2.1" fill="none" strokeLinecap="round" />;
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
      aria-label={`EDZIA face — ${p.label}`}
      title={interactive ? `EDZIA (${styleId}) — click or scroll to switch style` : `EDZIA · ${p.label}`}
    >
      <div
        style={{
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.36),
          background: `linear-gradient(135deg, ${p.a} 0%, ${p.b} 52%, ${p.c} 100%)`,
          padding: 2,
          boxShadow: `0 6px 18px -4px ${p.b}66`,
        }}
        className={`relative flex items-center justify-center transition-transform duration-200 ${
          !reducedMotion && isBusy ? 'scale-105' : 'hover:scale-105'
        }`}
      >
        <div
          style={{ borderRadius: Math.round(size * 0.31) }}
          className="w-full h-full bg-[#090F22] flex items-center justify-center overflow-hidden"
        >
          <svg viewBox="0 0 56 56" width={size - 4} height={size - 4}>
            <defs>
              <radialGradient id={`${uid}_glow`} cx="50%" cy="22%" r="72%">
                <stop offset="0%" stopColor={p.a} stopOpacity="0.28" />
                <stop offset="65%" stopColor={p.c} stopOpacity="0.1" />
                <stop offset="100%" stopColor="#090F22" stopOpacity="0" />
              </radialGradient>
            </defs>
            <rect width="56" height="56" fill={`url(#${uid}_glow)`} />
            {/* Subtle rosy/violet cheek tints for cute approachable charm */}
            <ellipse cx="14.5" cy="31.5" rx="3.4" ry="1.9" fill="#F472B6" opacity={state === 'happy' || state === 'success' ? 0.55 : 0.3} />
            <ellipse cx="41.5" cy="31.5" rx="3.4" ry="1.9" fill="#F472B6" opacity={state === 'happy' || state === 'success' ? 0.55 : 0.3} />
            {styleId === 'starlight' && (
              <circle cx="44" cy="14" r="1.5" fill="#FDE68A" opacity="0.9" />
            )}
            {renderEyes()}
            {renderMouth()}
          </svg>
        </div>
      </div>
      {showLabel && (
        <div className="leading-tight">
          <div className="text-[11px] font-extrabold text-slate-900 dark:text-white tracking-wider">EDZIA</div>
          <div className="text-[10px] font-semibold" style={{ color: p.a }}>
            {p.label}
          </div>
        </div>
      )}
    </div>
  );
};
