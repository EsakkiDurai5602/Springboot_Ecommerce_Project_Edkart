import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  Layers,
  ShoppingBag,
  Sparkles,
  LogOut,
  ArrowLeft,
  ChevronRight,
  Sun,
  Moon,
  Tag,
  Menu,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { AccountStatusBanner } from '../ui/AccountStatusBanner';
import { Drawer } from '../ui/Drawer';

export const SellerLayout = () => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const currentSection = (location.pathname.split('/').pop() || 'dashboard').replace(/-/g, ' ');

  const navLinks = [
    { to: '/seller/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/seller/ai-assistant', label: 'EDZIA Seller', icon: Sparkles, badge: 'AI' },
    { to: '/seller/products', label: 'My Products', icon: Package },
    { to: '/seller/discounts', label: 'Discounts & Promos', icon: Tag },
    { to: '/seller/inventory', label: 'Inventory & Stock', icon: Layers },
    { to: '/seller/orders', label: 'Seller Orders', icon: ShoppingBag },
  ];

  return (
    <div className="min-h-screen flex coastal-seller-bg text-[#0E2438] dark:text-slate-100">
      {/* Sidebar */}
      <aside className="w-64 border-r border-coastal-line dark:border-slate-800 bg-gradient-to-b from-[#EDF9F6] via-[#F6FBFD] to-[#FAF5EB] dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 flex flex-col justify-between hidden md:flex">
        <div className="p-6 space-y-6">
          <div className="flex items-center gap-3">
            <img
              src="/assets/edkart-logo.png"
              alt="EdKart"
              className="w-10 h-10 rounded-2xl object-cover shadow-md shadow-brand-500/20 flex-shrink-0"
            />
            <div className="min-w-0">
              <h2 className="font-bold text-sm tracking-tight text-slate-900 dark:text-white truncate">
                {user?.businessName || 'Seller Portal'}
              </h2>
              <p className="text-[11px] text-slate-500 capitalize truncate">{user?.fullName || 'Verified Merchant'}</p>
            </div>
          </div>

          <nav className="space-y-1.5">
            {navLinks.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                      isActive
                        ? 'bg-gradient-to-r from-brand-600 to-teal-500 text-white shadow-md shadow-teal-500/20 dark:from-brand-950/60 dark:to-brand-950/60 dark:text-cyan-400 font-bold'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-white/80 dark:hover:bg-slate-800/60 hover:text-[#0E2438] dark:hover:text-white'
                    }`
                  }
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span className="px-1.5 py-0.5 text-[10px] font-black rounded-md bg-gradient-to-r from-brand-600 to-cyan-500 text-white">
                      {item.badge}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="p-6 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <Link
            to="/"
            className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Storefront View</span>
          </Link>
          <button
            onClick={async () => {
              await logout();
              navigate('/signed-out', { replace: true });
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Pane */}
      <main className="flex-1 flex flex-col min-w-0 overflow-x-hidden overflow-y-auto">
        <header className="h-16 border-b border-coastal-line dark:border-slate-800 bg-white/80 dark:bg-slate-900 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="Open seller menu"
              className="md:hidden p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex-shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="truncate">Seller Hub</span>
            <ChevronRight className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="text-slate-900 dark:text-white capitalize font-bold truncate">
              {currentSection}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
            <button
              onClick={toggleTheme}
              aria-label="Toggle Day or Night Mode"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors text-xs font-bold whitespace-nowrap"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-brand-600" />}
              <span className="hidden sm:inline">{theme === 'dark' ? 'Day' : 'Night'}</span>
            </button>
            <span className="hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap flex-shrink-0 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Verified Merchant
            </span>
          </div>
        </header>

        <div className="flex-1 p-4 sm:p-6 md:p-8 max-w-7xl w-full min-w-0 mx-auto">
          <AccountStatusBanner className="mb-4" />
          <Outlet />
        </div>
      </main>

      {/* Mobile Navigation Drawer */}
      <Drawer
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
        title={user?.businessName || 'Seller Hub'}
      >
        <div className="space-y-1">
          {navLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setIsMobileMenuOpen(false)}
                className="flex items-center justify-between px-4 py-3 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-5 h-5 text-brand-600 dark:text-cyan-400" />
                  <span>{item.label}</span>
                </span>
                {item.badge && (
                  <span className="px-1.5 py-0.5 text-[10px] font-black rounded-md bg-gradient-to-r from-brand-600 to-cyan-500 text-white">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
          <div className="pt-3 mt-3 border-t border-slate-200 dark:border-slate-800 space-y-1">
            <Link
              to="/"
              onClick={() => setIsMobileMenuOpen(false)}
              className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="w-5 h-5" />
              <span>Storefront View</span>
            </Link>
            <button
              onClick={async () => {
                setIsMobileMenuOpen(false);
                await logout();
                navigate('/signed-out', { replace: true });
              }}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
            >
              <LogOut className="w-5 h-5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </Drawer>
    </div>
  );
};
