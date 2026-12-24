import React from 'react';
import { Loader2 } from 'lucide-react';

/**
 * EdKart shared button design system.
 * Consistent heights, borders, focus rings, icon spacing, and single-line labels.
 */
export const Button = ({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  disabled = false,
  fullWidth = false,
  className = '',
  leftIcon,
  rightIcon,
  type = 'button',
  onClick,
  ...props
}) => {
  const baseStyles =
    'inline-flex items-center justify-center whitespace-nowrap font-semibold rounded-lg transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-950 disabled:opacity-50 disabled:cursor-not-allowed select-none active:scale-[0.98] shrink-0';

  const variants = {
    primary:
      'bg-brand-600 hover:bg-brand-700 text-white shadow-sm shadow-brand-600/20 focus-visible:ring-brand-500 border border-brand-600',
    navy:
      'bg-fintech-navy hover:bg-fintech-navyDark text-white shadow-sm shadow-fintech-navy/25 focus-visible:ring-fintech-cyan border border-slate-700',
    secondary:
      'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 focus-visible:ring-slate-400 border border-slate-200 dark:border-slate-700 shadow-sm shadow-slate-900/5',
    outline:
      'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 focus-visible:ring-brand-500 shadow-sm shadow-slate-900/5',
    ghost:
      'bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 focus-visible:ring-slate-400 border border-transparent',
    danger:
      'bg-rose-600 hover:bg-rose-700 text-white shadow-sm shadow-rose-600/20 focus-visible:ring-rose-500 border border-rose-600',
    destructive:
      'bg-rose-600 hover:bg-rose-700 text-white shadow-sm shadow-rose-600/20 focus-visible:ring-rose-500 border border-rose-600',
    destructiveSoft:
      'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 focus-visible:ring-rose-500 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800',
    warning:
      'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 focus-visible:ring-amber-500 dark:bg-amber-950/40 dark:hover:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800',
    success:
      'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm shadow-emerald-600/20 focus-visible:ring-emerald-500 border border-emerald-600',
    successSoft:
      'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 focus-visible:ring-emerald-500 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800',
    cyan:
      'bg-cyan-500 hover:bg-cyan-600 text-slate-950 font-semibold shadow-sm shadow-cyan-500/20 focus-visible:ring-cyan-400 border border-cyan-500',
  };

  const sizes = {
    xs: 'h-7 px-2.5 text-[11px] gap-1.5',
    sm: 'h-8 px-3 text-xs gap-1.5',
    md: 'h-10 px-4 text-sm gap-2',
    lg: 'h-11 px-6 text-sm gap-2',
  };

  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      onClick={onClick}
      className={`
        ${baseStyles}
        ${variants[variant] || variants.primary}
        ${sizes[size] || sizes.md}
        ${fullWidth ? 'w-full' : ''}
        ${className}
      `}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin flex-shrink-0" />
      ) : (
        leftIcon && <span className="flex-shrink-0 inline-flex items-center">{leftIcon}</span>
      )}
      <span className="inline-flex items-center">{children}</span>
      {!isLoading && rightIcon && (
        <span className="flex-shrink-0 inline-flex items-center">{rightIcon}</span>
      )}
    </button>
  );
};
