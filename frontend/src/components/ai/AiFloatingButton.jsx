import React from 'react';
import { EdziaMascot } from './EdziaMascot';

export const AiFloatingButton = ({ onClick, isOpen }) => {
  if (isOpen) return null;

  return (
    <button
      onClick={onClick}
      aria-label="Open EDZIA Assistant"
      className="fixed bottom-6 right-6 z-40 flex items-center gap-2.5 pl-2 pr-4 py-2 rounded-2xl bg-gradient-to-r from-[#0B1220] via-[#1E1B4B] to-[#0B1E3D] hover:from-brand-700 hover:to-violet-700 text-white border border-sky-400/40 shadow-xl shadow-violet-950/30 hover:scale-[1.03] active:scale-[0.98] transition-all duration-200 backdrop-blur-md group"
    >
      <EdziaMascot state="idle" size={32} />
      <div className="hidden sm:flex flex-col items-start leading-tight pr-0.5">
        <span className="font-extrabold text-xs tracking-wider text-white">EDZIA</span>
        <span className="text-[10px] font-medium text-sky-400">Online</span>
      </div>
    </button>
  );
};
