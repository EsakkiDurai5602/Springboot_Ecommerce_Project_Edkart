import React, { useState } from 'react';
import { KeyRound, UserRound, Heart, Package, Shield, Store, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { authService } from '../../services/ecommerceServices';
import { Button } from '../../components/ui/Button';
import { AccountStatusBanner } from '../../components/ui/AccountStatusBanner';

export const ProfilePage = () => {
  const { user } = useAuth();
  const [otpRequested, setOtpRequested] = useState(false);
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const sendOtp = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await authService.sendProfilePasswordOtp();
      setOtpRequested(true);
      setMessage(result.message || 'A verification code has been sent to your account email.');
    } catch (requestError) {
      setError(requestError.message || 'Could not send a verification code. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (newPassword !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const result = await authService.changeProfilePassword({ otp, newPassword });
      setMessage(result.message || 'Your password has been updated.');
      setOtp('');
      setNewPassword('');
      setConfirmPassword('');
      setOtpRequested(false);
    } catch (requestError) {
      setError(requestError.message || 'Could not update your password. Check the code and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
      <header>
        <h1 className="text-2xl font-black text-slate-900 dark:text-white">Account profile</h1>
        <p className="text-sm text-slate-500 mt-1">Review your account details and secure your password.</p>
      </header>

      <AccountStatusBanner />

      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Link
          to="/orders"
          className="flex items-center justify-between p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors"
        >
          <span className="flex items-center gap-3 text-sm font-bold text-slate-900 dark:text-white">
            <Package className="w-4 h-4 text-indigo-600" />
            My Orders
          </span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </Link>
        <Link
          to="/wishlist"
          className="flex items-center justify-between p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors"
        >
          <span className="flex items-center gap-3 text-sm font-bold text-slate-900 dark:text-white">
            <Heart className="w-4 h-4 text-rose-500" />
            Saved Wishlist
          </span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </Link>
        {(user?.role === 'SELLER' || user?.role === 'ADMIN') && (
          <Link
            to="/seller/dashboard"
            className="flex items-center justify-between p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors"
          >
            <span className="flex items-center gap-3 text-sm font-bold text-slate-900 dark:text-white">
              <Store className="w-4 h-4 text-amber-500" />
              Seller Dashboard
            </span>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </Link>
        )}
        {user?.role === 'ADMIN' && (
          <Link
            to="/admin/dashboard"
            className="flex items-center justify-between p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors"
          >
            <span className="flex items-center gap-3 text-sm font-bold text-slate-900 dark:text-white">
              <Shield className="w-4 h-4 text-indigo-600" />
              Admin Dashboard
            </span>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </Link>
        )}
      </section>

      <section className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3 mb-5">
          <UserRound className="w-5 h-5 text-indigo-600" />
          <h2 className="font-bold text-slate-900 dark:text-white">Account details</h2>
        </div>
        <dl className="grid gap-4 sm:grid-cols-2 text-sm">
          <div><dt className="text-slate-500">Name</dt><dd className="font-semibold mt-1">{user?.fullName || '—'}</dd></div>
          <div><dt className="text-slate-500">Email</dt><dd className="font-semibold mt-1">{user?.email || '—'}</dd></div>
          <div><dt className="text-slate-500">Account type</dt><dd className="font-semibold mt-1">{user?.role || '—'}</dd></div>
          <div><dt className="text-slate-500">Phone</dt><dd className="font-semibold mt-1">{user?.phone || 'Not added'}</dd></div>
        </dl>
      </section>

      <section className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex items-center gap-3">
          <KeyRound className="w-5 h-5 text-indigo-600" />
          <div>
            <h2 className="font-bold text-slate-900 dark:text-white">Change password</h2>
            <p className="text-xs text-slate-500">We will send a one-time verification code to {user?.email}.</p>
          </div>
        </div>
        {message && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">{message}</p>}
        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
        {!otpRequested ? (
          <Button onClick={sendOtp} disabled={busy}>{busy ? 'Sending code...' : 'Send verification code'}</Button>
        ) : (
          <form onSubmit={changePassword} className="space-y-4 max-w-md">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              6-digit code
              <input
                value={otp}
                onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              New password
              <input
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                minLength={8}
                autoComplete="new-password"
                required
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Confirm new password
              <input
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                minLength={8}
                autoComplete="new-password"
                required
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy || otp.length !== 6}>{busy ? 'Updating...' : 'Update password'}</Button>
              <Button type="button" variant="secondary" disabled={busy} onClick={sendOtp}>Send new code</Button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
};
