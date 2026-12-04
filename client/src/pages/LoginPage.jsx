import {
  ArrowLeft,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Landmark,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { authApi } from '../services/api';

export default function LoginPage() {
  const { admin, login, register } = useAuth();
  const navigate = useNavigate();

  // 'login' | 'register' | 'forgot' | 'reset'
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [demoResetUrl, setDemoResetUrl] = useState('');
  const [loginFailed, setLoginFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (admin) {
    return <Navigate to="/" replace />;
  }

  const passwordRules = [
    { label: 'At least 8 characters', met: password.length >= 8 },
    { label: '1 uppercase letter (A-Z)', met: /[A-Z]/.test(password) },
    { label: '1 lowercase letter (a-z)', met: /[a-z]/.test(password) },
    { label: '1 number (0-9)', met: /\d/.test(password) },
    { label: '1 special character (!@#$...)', met: /[^A-Za-z0-9]/.test(password) },
  ];

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setInfoMsg('');
    setDemoResetUrl('');
    setLoginFailed(false);
    setPassword('');
    setConfirmPassword('');
    setResetCode('');
    if (nextMode === 'register') {
      setEmail('');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    if (mode === 'login') {
      setLoginFailed(false);
    }

    if (mode === 'register') {
      if (!name.trim()) {
        setError('Please enter your full name.');
        return;
      }
      const unmet = passwordRules.filter((r) => !r.met);
      if (unmet.length > 0) {
        setError(`Password must include: ${unmet.map((r) => r.label).join(', ')}.`);
        return;
      }
    }

    if (mode === 'reset') {
      if (!resetCode.trim()) {
        setError('Please enter the 6-digit reset code.');
        return;
      }
      const unmet = passwordRules.filter((r) => !r.met);
      if (unmet.length > 0) {
        setError(`New password must include: ${unmet.map((r) => r.label).join(', ')}.`);
        return;
      }
      if (password !== confirmPassword) {
        setError('New password and confirm password do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        await register(name.trim(), email.trim(), password);
        navigate('/', { replace: true });
      } else if (mode === 'login') {
        await login(email.trim(), password);
        navigate('/', { replace: true });
      } else if (mode === 'forgot') {
        const res = await authApi.forgotPassword({ email: email.trim() });
        setInfoMsg(res.message);
        setDemoResetUrl(res.demoPreviewUrl || '');
        setMode('reset');
      } else if (mode === 'reset') {
        const res = await authApi.resetPassword({
          email: email.trim(),
          code: resetCode.trim(),
          newPassword: password,
        });
        setMode('login');
        setPassword('');
        setConfirmPassword('');
        setResetCode('');
        setDemoResetUrl('');
        setInfoMsg(res.message);
      }
    } catch (err) {
      if (mode === 'login' && err.response?.status === 401) {
        setLoginFailed(true);
      }
      const apiMsg = err.response?.data?.message;
      if (apiMsg) {
        setError(apiMsg);
      } else if (!err.response || typeof err.response.data !== 'object') {
        setError(
          'Cannot reach the LendingPro server. Please open http://localhost:5000 or use the latest active link.'
        );
      } else {
        setError('Request failed. Please verify your details and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isAuthTabs = mode === 'login' || mode === 'register';

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 px-4 py-12">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-white p-8 shadow-2xl">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-900 text-emerald-400 shadow-lg">
            <Landmark className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-navy-900">LendingPro</h1>
          <p className="mt-1 text-sm text-slate-500">
            {mode === 'forgot' || mode === 'reset'
              ? 'Reset your password securely using a 6-digit email code'
              : 'Track borrowers, repayment due dates, and automated alerts'}
          </p>
        </div>

        {/* Mode Switcher */}
        {isAuthTabs ? (
          <div className="mt-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`rounded-lg py-2 text-xs font-bold transition ${
                mode === 'login'
                  ? 'bg-white text-navy-900 shadow-sm'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`rounded-lg py-2 text-xs font-bold transition ${
                mode === 'register'
                  ? 'bg-white text-navy-900 shadow-sm'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              Create Account
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => switchMode('login')}
            className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-navy-800 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Sign In
          </button>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          )}

          {infoMsg && (
            <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
              <p>{infoMsg}</p>
              {demoResetUrl && (
                <a
                  href={demoResetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-emerald-700 shadow-sm hover:bg-emerald-100"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open Demo Reset Code Email
                </a>
              )}
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Your Name
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Suresh Reddy"
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Email Address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20"
              />
            </div>
          </div>

          {mode === 'reset' && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                6-Digit Reset Code
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 6-digit code from email"
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm tracking-widest tabular-nums focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20"
                />
              </div>
            </div>
          )}

          {(mode === 'login' || mode === 'register' || mode === 'reset') && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                {mode === 'reset' ? 'New Password' : 'Password'}
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={mode === 'login' ? 6 : 8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === 'login' ? 'Enter your password' : 'Create a strong password'
                  }
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-10 text-sm focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {mode === 'login' && loginFailed && (
                <div className="mt-1.5 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setError('');
                      setInfoMsg('');
                      setLoginFailed(false);
                      setPassword('');
                    }}
                    className="text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              {(mode === 'register' || mode === 'reset') && (
                <div className="mt-2.5 grid grid-cols-1 gap-1.5 rounded-xl border border-slate-100 bg-slate-50 p-3 sm:grid-cols-2">
                  {passwordRules.map((rule) => (
                    <div
                      key={rule.label}
                      className={`flex items-center gap-1.5 text-[11px] font-medium ${
                        rule.met ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      <Check
                        className={`h-3.5 w-3.5 shrink-0 ${
                          rule.met ? 'text-emerald-600' : 'text-slate-300'
                        }`}
                      />
                      <span>{rule.label}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {mode === 'reset' && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Confirm New Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:opacity-60"
          >
            {submitting
              ? 'Please wait...'
              : mode === 'register'
                ? 'Create My Private Account'
                : mode === 'forgot'
                  ? 'Send 6-Digit Reset Code'
                  : mode === 'reset'
                    ? 'Update Password'
                    : 'Sign In to Dashboard'}
          </button>
        </form>

        {mode === 'login' && (
          <p className="mt-5 text-center text-xs text-slate-600">
            New user?{' '}
            <button
              type="button"
              onClick={() => switchMode('register')}
              className="font-bold text-emerald-700 hover:underline"
            >
              Create a free account
            </button>
          </p>
        )}

        {mode === 'register' && (
          <p className="mt-5 text-center text-xs text-slate-500">
            Already have an account?{' '}
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="font-bold text-emerald-700 hover:underline"
            >
              Sign In
            </button>
          </p>
        )}

        {mode === 'forgot' && (
          <p className="mt-4 text-center text-xs text-slate-500">
            Already have a code?{' '}
            <button
              type="button"
              onClick={() => {
                setMode('reset');
                setError('');
              }}
              className="font-bold text-emerald-700 hover:underline"
            >
              Enter reset code
            </button>
          </p>
        )}
      </div>
    </div>
  );
}
