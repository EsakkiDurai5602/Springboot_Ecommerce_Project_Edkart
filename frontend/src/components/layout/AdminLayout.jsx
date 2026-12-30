import React, { useState } from 'react';
import { Outlet, NavLink, Link, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  Store,
  Users,
  Flag,
  Sun,
  Moon,
  LogOut,
  ArrowLeft,
  Menu,
  ChevronRight,
  ShieldCheck,
  History,
  Tag,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { Drawer } from '../../components/ui/Drawer';
import { Badge } from '../../components/ui/Badge';

export const AdminLayout = () => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const navigate = useNavigate();

  const navItems = [
    { name: 'Store overview', path: '/admin/dashboard', icon: LayoutDashboard },
    { name: 'EDZIA Admin', path: '/admin/ai-assistant', icon: Sparkles },
    { name: 'Customers', path: '/admin/customers', icon: Users },
    { name: 'Sellers', path: '/admin/sellers', icon: Store },
    { name: 'Reports & Disputes', path: '/admin/reports', icon: Flag },
    { name: 'Catalog & inventory', path: '/admin/products', icon: Package },
    { name: 'Catalog activity', path: '/admin/product-logs', icon: History },
    { name: 'Coupons & Promos', path: '/admin/coupons', icon: Tag },
  ];

  return (
    <div className="min-h-screen flex coastal-admin-bg text-[#0E2438] dark:text-slate-100 antialiased">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 bg-gradient-to-b from-[#EAF4FC] via-[#F2FAF8] to-[#FAF4E8] dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 text-slate-600 dark:text-slate-300 border-r border-coastal-line dark:border-slate-800 h-screen sticky top-0 flex-shrink-0 z-30 select-none">
        {/* Brand */}
        <div className="p-6 border-b border-coastal-line/80 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <img
              src="/assets/edkart-logo.png"
              alt="EdKart"
              className="h-10 w-10 rounded-xl object-cover shadow-lg shadow-brand-500/20 flex-shrink-0"
            />
            <div>
              <span className="font-extrabold text-sm text-[#0E2438] dark:text-white tracking-tight block">EdKart Store Admin</span>
              <span className="text-[10px] uppercase font-bold text-amber-700 dark:text-amber-400 tracking-wider">Store management</span>
            </div>
          </div>
        </div>

        {/* Nav */}
        <div className="flex-1 overflow-y-auto px-4 py-5 space-y-1">
          <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">Operations</p>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) => `
                  flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all
                  ${isActive
                    ? 'bg-gradient-to-r from-brand-600 to-cyan-600 text-white dark:from-amber-500 dark:to-amber-500 dark:text-slate-950 font-bold shadow-md shadow-brand-600/20 dark:shadow-amber-500/20'
                    : 'text-slate-600 dark:text-slate-400 hover:text-[#0E2438] dark:hover:text-white hover:bg-white/80 dark:hover:bg-slate-800'
                  }
                `}
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span>{item.name}</span>
              </NavLink>
            );
          })}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-coastal-line/80 dark:border-slate-800 bg-white/55 dark:bg-slate-950/60 space-y-3">
          <Link
            to="/"
            className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-[#0E2438] dark:hover:text-white hover:bg-white/90 dark:hover:bg-slate-800 transition-colors"
          >
            <div className="flex items-center gap-2">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Visit storefront</span>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-600" />
          </Link>

          <div className="flex items-center justify-between pt-2 border-t border-coastal-line/80 dark:border-slate-800">
            <div className="overflow-hidden">
              <p className="text-xs font-bold text-[#0E2438] dark:text-white truncate">{user?.fullName || 'Store Admin'}</p>
              <p className="text-[10px] font-semibold text-amber-700 dark:text-amber-400">Store administrator</p>
            </div>
            <button
              onClick={async () => {
                await logout();
                navigate('/signed-out', { replace: true });
              }}
              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 rounded-lg hover:bg-white/90 dark:hover:bg-slate-800"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
        <header className="h-16 bg-white/80 dark:bg-slate-900 backdrop-blur-md border-b border-coastal-line dark:border-slate-800 px-4 sm:px-8 flex items-center justify-between sticky top-0 z-20 shadow-[0_2px_14px_-4px_rgba(14,36,56,0.06)] dark:shadow-sm">
          <div className="flex items-center space-x-3">
            <button
              onClick={() => setIsMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <Badge variant="warning" size="sm">
              STORE OPERATIONS
            </Badge>
          </div>

          <div className="flex items-center space-x-4">
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="Toggle Theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 md:p-8 max-w-7xl w-full min-w-0 mx-auto animate-fade-in">
          <Outlet />
        </main>
      </div>

      {/* Mobile Drawer */}
      <Drawer
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
        title="Store navigation"
      >
        <div className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setIsMobileMenuOpen(false)}
                className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Icon className="w-5 h-5 text-amber-500" />
                <span>{item.name}</span>
              </Link>
            );
          })}
        </div>
      </Drawer>
    </div>
  );
};
