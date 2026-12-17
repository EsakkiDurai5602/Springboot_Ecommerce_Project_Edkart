import React from 'react';
import { Link } from 'react-router-dom';
import { Card, CardBody } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { LogOut, LogIn, UserPlus, ShoppingBag, ShieldCheck } from 'lucide-react';

export const SignedOutPage = () => {
  return (
    <div className="max-w-lg w-full mx-auto px-4 py-14 sm:py-20">
      <Card variant="elevated" className="border-slate-200/80 dark:border-slate-800 shadow-fintech-lg">
        <CardBody className="p-7 sm:p-9 text-center space-y-6">
          <div className="h-14 w-14 rounded-2xl bg-gradient-to-tr from-indigo-600 to-emerald-500 text-white flex items-center justify-center mx-auto shadow-lg shadow-indigo-500/25">
            <LogOut className="w-7 h-7" />
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              You Have Signed Out
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              Your session, shopping cart, saved addresses, and order history have been cleared.
              Sign in or create a new account to add items to your cart and place orders.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <Link to="/login" className="w-full">
              <Button
                variant="primary"
                size="lg"
                fullWidth
                leftIcon={<LogIn className="w-4 h-4" />}
              >
                Sign In
              </Button>
            </Link>

            <Link to="/register" className="w-full">
              <Button
                variant="secondary"
                size="lg"
                fullWidth
                leftIcon={<UserPlus className="w-4 h-4 text-emerald-500" />}
              >
                Sign Up
              </Button>
            </Link>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <Link
              to="/shop"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Browse Storefront Catalog as Guest</span>
            </Link>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>Account required for cart &amp; checkout protection</span>
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );
};
