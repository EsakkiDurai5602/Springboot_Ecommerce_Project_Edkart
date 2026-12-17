import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authService } from '../../services/ecommerceServices';
import { getRandomEmailPlaceholder } from '../../utils/constants';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { Card, CardBody } from '../../components/ui/Card';
import {
  Mail,
  KeyRound,
  ShieldCheck,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Lock,
  RefreshCw,
} from 'lucide-react';

export const ForgotPasswordPage = () => {
  const [step, setStep] = useState(1); // 1 = Email, 2 = OTP, 3 = New Password
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState(null);
  const [infoMsg, setInfoMsg] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [emailPlaceholder] = useState(() => getRandomEmailPlaceholder());

  const navigate = useNavigate();

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const handleSendResetOtp = async (e) => {
    if (e) e.preventDefault();
    setError(null);
    setInfoMsg(null);

    if (!email.trim()) {
      setError('Please enter your registered email address.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await authService.sendForgotPasswordOtp(email);
      setStep(2);
      setCooldown(30);
      setInfoMsg(res.message || 'If your email exists in EdKart, a 6-digit OTP has been sent via Amazon SES.');
    } catch (err) {
      setError(err.message || 'Failed to send reset OTP.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError(null);

    if (!otp || otp.trim().length !== 6) {
      setError('Please enter the 6-digit OTP.');
      return;
    }

    setIsLoading(true);
    try {
      await authService.verifyForgotPasswordOtp(email, otp);
      setStep(3);
      setInfoMsg('OTP verified. Create a strong new password below.');
    } catch (err) {
      setError(err.message || 'Invalid or expired OTP.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError(null);

    if (!newPassword || newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsLoading(true);
    try {
      await authService.resetPassword({ email, otp, newPassword });
      navigate('/login', {
        replace: true,
        state: { resetSuccess: 'Password updated successfully! Sign in with your new password.' },
      });
    } catch (err) {
      setError(err.message || 'Failed to reset password. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-md w-full mx-auto px-4 py-14 sm:py-20">
      <Card variant="elevated" className="border-slate-200/80 dark:border-slate-800 shadow-fintech-lg">
        <CardBody className="p-7 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-indigo-600 to-emerald-500 text-white flex items-center justify-center mx-auto shadow-lg shadow-indigo-500/25">
              <Lock className="w-6 h-6" />
            </div>
            <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              Reset Password
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {step === 1 && 'Receive a 6-digit recovery code on your registered email'}
              {step === 2 && `Verify the OTP sent to ${email}`}
              {step === 3 && 'Set a new strong password for your account'}
            </p>
          </div>

          {/* Progress Steps */}
          <div className="grid grid-cols-3 gap-2">
            {[1, 2, 3].map((num) => (
              <div
                key={num}
                className={`h-1.5 rounded-full transition-all ${
                  step >= num
                    ? 'bg-gradient-to-r from-indigo-600 to-emerald-500'
                    : 'bg-slate-200 dark:bg-slate-800'
                }`}
              />
            ))}
          </div>

          {error && <Alert variant="error" onClose={() => setError(null)}>{error}</Alert>}
          {infoMsg && <Alert variant="success">{infoMsg}</Alert>}

          {step === 1 && (
            <form onSubmit={handleSendResetOtp} className="space-y-4">
              <Input
                label="Registered Email Address"
                type="email"
                placeholder={emailPlaceholder}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                leftIcon={<Mail className="w-4 h-4" />}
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
                Send Recovery OTP
              </Button>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <Input
                label="6-Digit Recovery OTP"
                type="text"
                maxLength={6}
                placeholder="123456"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                leftIcon={<ShieldCheck className="w-4 h-4 text-emerald-500" />}
                className="font-mono tracking-[0.35em] text-center font-bold"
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
                Verify OTP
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
                  onClick={() => handleSendResetOtp()}
                  className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400 disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}</span>
                </button>
              </div>
            </form>
          )}

          {step === 3 && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <Input
                label="New Password"
                type="password"
                placeholder="Minimum 8 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                leftIcon={<KeyRound className="w-4 h-4" />}
                required
              />
              <Input
                label="Confirm New Password"
                type="password"
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                leftIcon={<CheckCircle2 className="w-4 h-4" />}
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
                Save New Password
              </Button>
            </form>
          )}

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-center">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Sign In</span>
            </Link>
          </div>
        </CardBody>
      </Card>
    </div>
  );
};
