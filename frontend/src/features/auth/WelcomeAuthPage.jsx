import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, RefreshCw, ShieldCheck, ShoppingBag, Sparkles } from 'lucide-react';
import { Button } from '../../components/ui/Button';

export const WelcomeAuthPage = () => {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
        {/* Brand & Value Proposition */}
        <div className="space-y-6">
          <div className="inline-flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-brand-600 text-white flex items-center justify-center shadow-lg">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <div>
              <p className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">EdKart</p>
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                Multi-Category E-Commerce
              </p>
            </div>
          </div>

          <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-slate-900 dark:text-white leading-tight">
            Sign in to start shopping across every device.
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-lg">
            One EdKart account keeps your shopping cart, saved wishlist, orders, and AI shopping assistant synchronized live across Web, Android, and iOS.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
              <RefreshCw className="w-4 h-4 text-brand-600 dark:text-brand-400" />
              <p className="text-xs font-bold text-slate-900 dark:text-white">Live Sync</p>
              <p className="text-[11px] text-slate-500">Web & mobile stay in sync automatically.</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
              <Sparkles className="w-4 h-4 text-brand-600 dark:text-brand-400" />
              <p className="text-xs font-bold text-slate-900 dark:text-white">AI & MCP</p>
              <p className="text-[11px] text-slate-500">Smart search, cart, wishlist & checkout.</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <p className="text-xs font-bold text-slate-900 dark:text-white">Secure</p>
              <p className="text-[11px] text-slate-500">OTP verification & server-side pricing.</p>
            </div>
          </div>
        </div>

        {/* Auth Action Card */}
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-8 space-y-6">
          <div className="space-y-2 text-center">
            <h2 className="text-2xl font-black text-slate-900 dark:text-white">Welcome to EdKart</h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Sign in with your account or create a new one to continue.
            </p>
          </div>

          <div className="space-y-3">
            <Link to="/login" className="block">
              <Button variant="primary" size="lg" fullWidth rightIcon={<ArrowRight className="w-4 h-4" />}>
                Sign In to Your Account
              </Button>
            </Link>
            <Link to="/register" className="block">
              <Button variant="secondary" size="lg" fullWidth>
                Create a New Account
              </Button>
            </Link>
          </div>

          <div className="text-center pt-2 border-t border-slate-100 dark:border-slate-800">
            <Link
              to="/forgot-password"
              className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
            >
              Forgot your password?
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
