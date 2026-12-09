import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { authService } from '../../services/ecommerceServices';
import { getRandomEmailPlaceholder } from '../../utils/constants';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { Card, CardBody } from '../../components/ui/Card';
import {
  ShoppingBag,
  User,
  Mail,
  KeyRound,
  Phone,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  Store,
  RefreshCw,
} from 'lucide-react';

export const RegisterPage = () => {
  const [step, setStep] = useState(1); // 1 = Details, 2 = Email OTP Verification
  const [accountRole, setAccountRole] = useState('USER');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [otp, setOtp] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [infoMsg, setInfoMsg] = useState(null);
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [emailPlaceholder] = useState(() => getRandomEmailPlaceholder());

  const { register } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleSendOtp = async (e) => {
    if (e) e.preventDefault();
    setError(null);
    setInfoMsg(null);

    if (!fullName.trim() || !email.trim() || !password) {
      setError('Please fill in your full name, email, and password.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long for account security.');
      return;
    }
    if (accountRole === 'SELLER' && !businessName.trim()) {
      setError('Please provide your store/business name for Seller registration.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await authService.sendSignupOtp(email);
      setStep(2);
      setCooldown(30);
      setInfoMsg(res.message || `A 6-digit verification code has been sent to ${email}.`);
    } catch (err) {
      setError(err.message || 'Could not send verification OTP. Please check your email.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyAndRegister = async (e) => {
    e.preventDefault();
    setError(null);

    if (!otp || otp.trim().length !== 6) {
      setError('Please enter the 6-digit verification code sent to your email.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await register({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
        phone: phone.trim(),
        role: accountRole,
        businessName: accountRole === 'SELLER' ? businessName.trim() : undefined,
        otp: otp.trim(),
      });
      if (res.user?.role === 'SELLER') {
        navigate('/seller/dashboard', { replace: true });
      } else {
        navigate('/', { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Verification failed. Please double-check the OTP.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-md w-full mx-auto px-4 py-12 sm:py-16">
      <Card variant="elevated" className="border-slate-200/80 dark:border-slate-800 shadow-fintech-lg">
        <CardBody className="p-7 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-indigo-600 to-emerald-500 text-white flex items-center justify-center mx-auto shadow-lg shadow-indigo-500/25">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              {step === 1 ? 'Create Verified Account' : 'Verify Your Email'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {step === 1
                ? 'Protected with Email OTP verification'
                : `Enter the 6-digit code sent to ${email}`}
            </p>
          </div>

          {error && <Alert variant="error" onClose={() => setError(null)}>{error}</Alert>}
          {infoMsg && <Alert variant="success">{infoMsg}</Alert>}

          {step === 1 ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              {/* Role Selector */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                <button
                  type="button"
                  onClick={() => setAccountRole('USER')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all ${
                    accountRole === 'USER'
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>Customer</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAccountRole('SELLER')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all ${
                    accountRole === 'SELLER'
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Store className="w-3.5 h-3.5" />
                  <span>Seller</span>
                </button>
              </div>

              <Input
                label="Full Name"
                placeholder="e.g. Alex Carter"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                leftIcon={<User className="w-4 h-4" />}
                required
              />

              {accountRole === 'SELLER' && (
                <Input
                  label="Store / Business Name"
                  placeholder="e.g. Zenith Tech Store"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  leftIcon={<Store className="w-4 h-4" />}
                  required
                />
              )}

              <Input
                label="Email Address"
                type="email"
                placeholder={emailPlaceholder}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                leftIcon={<Mail className="w-4 h-4" />}
                required
              />

              <Input
                label="Mobile Phone Number"
                type="tel"
                placeholder="+91 98765 43210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                leftIcon={<Phone className="w-4 h-4" />}
              />

              <Input
                label="Choose Password"
                type="password"
                placeholder="Minimum 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                leftIcon={<KeyRound className="w-4 h-4" />}
                required
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                isLoading={isLoading}
                rightIcon={<ArrowRight className="w-4 h-4" />}
              >
                Send Verification OTP
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyAndRegister} className="space-y-4">
              <Input
                label="6-Digit Email OTP"
                type="text"
                maxLength={6}
                placeholder="Enter 6-digit OTP"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                leftIcon={<ShieldCheck className="w-4 h-4 text-emerald-500" />}
                className="font-mono tracking-[0.35em] text-center font-bold"
                required
              />

              <Button
                type="submit"
                variant="success"
                size="lg"
                fullWidth
                isLoading={isLoading}
                leftIcon={<CheckCircle2 className="w-4 h-4" />}
              >
                Verify Email & Create Account
              </Button>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setOtp('');
                    setError(null);
                  }}
                  className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-semibold"
                >
                  Change Email
                </button>

                <button
                  type="button"
                  disabled={cooldown > 0 || isLoading}
                  onClick={() => handleSendOtp()}
                  className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400 disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}</span>
                </button>
              </div>
            </form>
          )}

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-center space-y-2">
            <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>Amazon SES Verified Email Registration</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Already have an account?{' '}
              <Link to="/login" className="text-indigo-600 dark:text-indigo-400 font-bold hover:underline">
                Sign In
              </Link>
            </p>
          </div>
        </CardBody>
      </Card>
    </div>
  );
};
