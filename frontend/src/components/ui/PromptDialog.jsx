import React, { useState, useEffect, useRef } from 'react';
import { AlertTriangle, CheckCircle2, Info, ShieldBan, Ban } from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './Button';

const TONE_META = {
  danger: {
    icon: ShieldBan,
    iconBox: 'bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900',
    buttonVariant: 'danger',
  },
  warning: {
    icon: Ban,
    iconBox: 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900',
    buttonVariant: 'warning',
  },
  success: {
    icon: CheckCircle2,
    iconBox: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900',
    buttonVariant: 'success',
  },
  info: {
    icon: Info,
    iconBox: 'bg-cyan-100 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-400 border border-cyan-200 dark:border-cyan-900',
    buttonVariant: 'primary',
  },
  primary: {
    icon: AlertTriangle,
    iconBox: 'bg-brand-100 dark:bg-brand-950/60 text-brand-600 dark:text-cyan-400 border border-brand-200 dark:border-brand-900',
    buttonVariant: 'primary',
  },
};

export const PromptDialog = ({
  isOpen,
  onClose,
  onSubmit,
  title = 'Provide Details',
  subtitle = '',
  targetLabel = '',
  label = 'Reason / Note',
  placeholder = 'Write a clear reason for this action...',
  defaultValue = '',
  presets = [],
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  tone = 'primary',
  required = true,
  maxLength = 400,
  isLoading = false,
}) => {
  const [value, setValue] = useState(defaultValue);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setValue(defaultValue || '');
      setError('');
      const id = setTimeout(() => inputRef.current?.focus(), 60);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [isOpen, defaultValue]);

  const meta = TONE_META[tone] || TONE_META.primary;
  const Icon = meta.icon;

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    const trimmed = value.trim();
    if (required && !trimmed) {
      setError('Please enter a short reason before continuing.');
      return;
    }
    setError('');
    onSubmit(trimmed);
  };

  return (
    <Modal isOpen={isOpen} onClose={isLoading ? () => {} : onClose} maxWidth="max-w-lg" showClose={!isLoading}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="flex items-start gap-3.5">
          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 ${meta.iconBox}`}>
            <Icon className="w-6 h-6" />
          </div>
          <div className="min-w-0 flex-1 pt-0.5">
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white leading-snug">
              {title}
            </h3>
            {targetLabel && (
              <span className="inline-flex items-center mt-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 whitespace-nowrap">
                {targetLabel}
              </span>
            )}
            {subtitle && (
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {presets.length > 0 && (
          <div className="space-y-1.5">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Quick Reasons
            </span>
            <div className="flex flex-wrap gap-1.5">
              {presets.map((preset) => {
                const active = value.trim() === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setValue(preset);
                      setError('');
                    }}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-brand-600 text-white border-brand-600'
                        : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-200">{label}</label>
            <span className="text-[10px] font-mono text-slate-400">
              {value.length}/{maxLength}
            </span>
          </div>
          <textarea
            ref={inputRef}
            rows={3}
            maxLength={maxLength}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              if (error) setError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                handleSubmit();
              }
            }}
            placeholder={placeholder}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
          />
          {error && <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
            {cancelText}
          </Button>
          <Button type="submit" variant={meta.buttonVariant} isLoading={isLoading}>
            {confirmText}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
