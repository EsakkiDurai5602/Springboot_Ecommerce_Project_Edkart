import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { Card, CardBody } from '../../components/ui/Card';
import { ShoppingBag, Mail, KeyRound, ShieldCheck } from 'lucide-react';
import { getRandomEmailPlaceholder } from '../../utils/constants';

export const LoginPage = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [emailPlaceholder] = useState(() => getRandomEmailPlaceholder());

  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const resetSuccess = location.state?.resetSuccess;
  const authNotice = location.state?.authNotice;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!email || !password) {
      setError('Please enter your registered email and password.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await login(email, password);
      if (res.user?.role === 'ADMIN') {
        navigate('/admin/dashboard', { replace: true });
      } else if (res.user?.role === 'SELLER') {
        navigate('/seller/dashboard', { replace: true });
      } else {
        const from = location.state?.from?.pathname || '/';
        navigate(from, { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Login failed. Please verify your credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative overflow-hidden py-14 sm:py-16 px-4">
      <div className="pointer-events-none absolute -top-10 left-1/4 w-80 h-80 rounded-full bg-sky-300/30 dark:bg-blue-500/15 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 right-1/4 w-80 h-80 rounded-full bg-emerald-200/30 dark:bg-violet-500/15 blur-3xl" />
      <div className="pointer-events-none absolute top-1/2 right-12 w-64 h-64 rounded-full bg-amber-200/25 dark:bg-transparent blur-3xl" />
      <div className="relative max-w-md w-full mx-auto">
      <Card variant="elevated" className="border-slate-200/80 dark:border-sky-500/20 shadow-fintech-lg backdrop-blur-sm">
        <CardBody className="p-7 sm:p-8 space-y-6">
          {/* Header */}
          <div className="text-center space-y-2">
            <img
              src="/assets/edkart-logo.png"
              alt="EdKart"
              className="h-14 w-14 rounded-2xl object-cover mx-auto shadow-lg shadow-brand-500/25 ring-2 ring-sky-400/25"
            />
            <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              Sign In to EdKart
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Access your verified account, saved addresses, and EDZIA assistant
            </p>
          </div>

          {resetSuccess && <Alert variant="success">{resetSuccess}</Alert>}
          {authNotice && <Alert variant="info">{authNotice}</Alert>}

          {error && (
            <Alert variant="error" onClose={() => setError(null)}>
              {error}
            </Alert>
          )}

          {/* Unified Login Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Email Address"
              type="text"
              placeholder={emailPlaceholder}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              leftIcon={<Mail className="w-4 h-4" />}
              required
            />

            <div className="space-y-1">
              <Input
                label="Password"
                type="password"
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                leftIcon={<KeyRound className="w-4 h-4" />}
                required
              />
              <div className="flex justify-end">
                <Link
                  to="/forgot-password"
                  className="text-[11px] font-bold text-brand-600 dark:text-cyan-400 hover:underline"
                >
                  Forgot Password?
                </Link>
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              isLoading={isLoading}
              className="mt-2"
            >
              Sign In
            </Button>
          </form>

          {/* Security Guarantee */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-center space-y-3">
            <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>256-Bit SSL &amp; BCrypt Encrypted Authentication</span>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Don't have an account yet?{' '}
              <Link to="/register" className="text-brand-600 dark:text-cyan-400 font-bold hover:underline">
                Create Account with Email OTP
              </Link>
            </p>
          </div>
        </CardBody>
      </Card>
      </div>
    </div>
  );
};
