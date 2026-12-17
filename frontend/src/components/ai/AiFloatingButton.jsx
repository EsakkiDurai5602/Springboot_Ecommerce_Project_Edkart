import React from 'react';
import { Sparkles, MessageSquare } from 'lucide-react';

export const AiFloatingButton = ({ onClick, isOpen }) => {
  if (isOpen) return null;

  return (
    <button
      onClick={onClick}
      aria-label="Open AI Shopping Assistant"
      className="fixed bottom-6 right-6 z-40 flex items-center gap-2.5 px-4 py-3 rounded-full bg-gradient-to-r from-brand-600 via-indigo-600 to-purple-600 text-white shadow-xl hover:shadow-2xl hover:scale-105 active:scale-95 transition-all duration-200 group"
    >
      <div className="relative">
        <Sparkles className="w-5 h-5 animate-spin-slow group-hover:rotate-12 transition-transform" />
        <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-white dark:ring-slate-900 animate-pulse"></span>
      </div>
      <span className="font-bold text-xs sm:text-sm tracking-tight pr-1 hidden sm:inline">
        AI Assistant
      </span>
    </button>
  );
};
