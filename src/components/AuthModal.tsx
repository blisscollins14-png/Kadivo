import React, { useState } from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api';
import type { CountryOption, PublicUser } from '../types';

export type AuthMode = 'login' | 'register' | 'forgot' | 'reset' | 'admin-setup';

interface AuthScreenProps {
  initialMode: AuthMode;
  needsAdminSetup: boolean;
  countries: CountryOption[];
  selectedCountry: string;
  contextMessage?: string;
  onSuccess: (user: PublicUser) => void;
  onCancel: () => void;
}

export function AuthScreen({
  initialMode,
  needsAdminSetup,
  countries,
  selectedCountry,
  contextMessage,
  onSuccess,
  onCancel,
}: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [reg, setReg] = useState({
    fullName: '',
    email: '',
    phone: '',
    countryCode: selectedCountry || countries[0]?.isoCode || 'US',
    stateRegion: '',
    city: '',
    address: '',
    password: '',
    confirmPassword: '',
  });

  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [adminSetup, setAdminSetup] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
  });

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch<{ user: PublicUser; token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      setAuthToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (reg.password !== reg.confirmPassword) {
      setError('Password and password confirmation do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ user: PublicUser; token: string }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(reg),
      });
      setAuthToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string; emailConfigured: boolean }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: resetEmail }),
      });
      setNotice(res.message);
      if (res.emailConfigured) setMode('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not request password reset.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email: resetEmail, code: resetCode, newPassword }),
      });
      setNotice(res.message);
      setMode('login');
      setLoginEmail(resetEmail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAdminSetup(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (adminSetup.password !== adminSetup.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ user: PublicUser; token: string }>('/api/auth/admin/setup', {
        method: 'POST',
        body: JSON.stringify(adminSetup),
      });
      setAuthToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Administrator setup failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-slate-50 py-12 px-4 sm:px-6">
      <div className="max-w-xl mx-auto">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900 mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        {contextMessage && (
          <div className="mb-5 p-4 bg-white border border-slate-300 text-sm text-slate-700">
            {contextMessage}
          </div>
        )}

        <div className="bg-white border border-slate-200 p-6 sm:p-10">
          <div className="flex flex-wrap gap-1 p-1 bg-slate-100 mb-8">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); setNotice(''); }}
              className={`flex-1 py-2 px-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(''); setNotice(''); }}
              className={`flex-1 py-2 px-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Register Account
            </button>
            {needsAdminSetup && (
              <button
                type="button"
                onClick={() => { setMode('admin-setup'); setError(''); setNotice(''); }}
                className={`flex-1 py-2 px-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'admin-setup' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                First-Run Admin
              </button>
            )}
          </div>

          {error && (
            <div className="mb-5 p-3.5 bg-red-50 border border-red-200 text-sm text-red-800">{error}</div>
          )}
          {notice && (
            <div className="mb-5 p-3.5 bg-slate-100 border border-slate-300 text-sm text-slate-800">{notice}</div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <h1 className="font-display text-2xl font-semibold text-slate-900">Sign in to KARDIVO</h1>
                <p className="mt-1 text-sm text-slate-600">Access your orders, delivered gift cards, or administrator portal.</p>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Email Address</label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                  placeholder="you@example.com"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Password</label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                  placeholder="Enter your password"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 bg-[#0B1220] text-white text-sm font-medium hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Signing in...' : 'Sign In'}
              </button>
              <div className="pt-2 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => { setMode('forgot'); setResetEmail(loginEmail); setError(''); setNotice(''); }}
                  className="text-slate-600 hover:text-slate-900 underline cursor-pointer"
                >
                  Forgot password?
                </button>
                <button
                  type="button"
                  onClick={() => setMode('register')}
                  className="text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Need an account? Register
                </button>
              </div>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <h1 className="font-display text-2xl font-semibold text-slate-900">Create Customer Account</h1>
                <p className="mt-1 text-sm text-slate-600">
                  Required prior to checkout. Supported international countries only (Nigeria is excluded).
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Full Name</label>
                  <input
                    type="text"
                    required
                    value={reg.fullName}
                    onChange={(e) => setReg({ ...reg, fullName: e.target.value })}
                    className="w-full border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                    placeholder="Full legal name"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Email Address</label>
                  <input
                    type="email"
                    required
                    value={reg.email}
                    onChange={(e) => setReg({ ...reg, email: e.target.value })}
                    className="w-full border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                    placeholder="you@example.com"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Phone Number</label>
                  <input
                    type="tel"
                    required
                    value={reg.phone}
                    onChange={(e) => setReg({ ...reg, phone: e.target.value })}
                    className="w-full border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                    placeholder="+1 555 0100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Country (Nigeria excluded)</label>
                  <select
                    required
                    value={reg.countryCode}
                    onChange={(e) => setReg({ ...reg, countryCode: e.target.value })}
                    className="w-full border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                  >
                    {countries.map((c) => (
                      <option key={c.isoCode} value={c.isoCode}>
                        {c.name} ({c.currencyCode})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">State / Region</label>
                  <input
                    type="text"
                    required
                    value={reg.stateRegion}
                    onChange={(e) => setReg({ ...reg, stateRegion: e.target.value })}
                    className="w-full border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                    placeholder="State or province"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">City</label>
                  <input
                    type="text"
                    required
                    value={reg.city}
                    onChange={(e) => setReg({ ...reg, city: e.target.value })}
                    className="w-full border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                    placeholder="City"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Address (optional where not required)</label>
                  <input
                    type="text"
                    value={reg.address}
                    onChange={(e) => setReg({ ...reg, address: e.target.value })}
                    className="w-full border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                    placeholder="Street address"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Password (8+ chars)</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={reg.password}
                    onChange={(e) => setReg({ ...reg, password: e.target.value })}
                    className="w-full border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Confirm Password</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={reg.confirmPassword}
                    onChange={(e) => setReg({ ...reg, confirmPassword: e.target.value })}
                    className="w-full border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 bg-[#0B1220] text-white text-sm font-medium hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Creating Account...' : 'Create Account'}
              </button>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleForgot} className="space-y-4">
              <h1 className="font-display text-2xl font-semibold text-slate-900">Forgot Password</h1>
              <p className="text-sm text-slate-600">Enter your account email to request a 30-minute reset code.</p>
              <input
                type="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                className="w-full border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                placeholder="you@example.com"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 bg-[#0B1220] text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
              >
                {busy ? 'Sending...' : 'Request Reset Code'}
              </button>
              <button
                type="button"
                onClick={() => setMode('reset')}
                className="text-xs text-slate-600 underline cursor-pointer"
              >
                I already have a reset code
              </button>
            </form>
          )}

          {mode === 'reset' && (
            <form onSubmit={handleReset} className="space-y-4">
              <h1 className="font-display text-2xl font-semibold text-slate-900">Reset Password</h1>
              <input
                type="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                className="w-full border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                placeholder="Account email"
              />
              <input
                type="text"
                required
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value)}
                className="w-full border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:border-slate-900 focus:outline-none"
                placeholder="Reset code"
              />
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                placeholder="New password (8+ characters)"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 bg-[#0B1220] text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
              >
                {busy ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          )}

          {mode === 'admin-setup' && needsAdminSetup && (
            <form onSubmit={handleAdminSetup} className="space-y-4">
              <div className="flex items-center gap-2 text-[#9A6F2E]">
                <ShieldCheck className="w-5 h-5" />
                <span className="text-xs font-semibold uppercase tracking-wider">One-Time Setup</span>
              </div>
              <h1 className="font-display text-2xl font-semibold text-slate-900">Initialize Administrator Account</h1>
              <p className="text-sm text-slate-600">
                No administrator has been configured yet. Create the primary operator account below. This form locks permanently once claimed.
              </p>
              <input
                type="text"
                required
                value={adminSetup.fullName}
                onChange={(e) => setAdminSetup({ ...adminSetup, fullName: e.target.value })}
                className="w-full border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                placeholder="Administrator full name"
              />
              <input
                type="email"
                required
                value={adminSetup.email}
                onChange={(e) => setAdminSetup({ ...adminSetup, email: e.target.value })}
                className="w-full border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                placeholder="admin@yourdomain.com"
              />
              <input
                type="password"
                required
                minLength={8}
                value={adminSetup.password}
                onChange={(e) => setAdminSetup({ ...adminSetup, password: e.target.value })}
                className="w-full border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                placeholder="Strong password (8+ characters)"
              />
              <input
                type="password"
                required
                minLength={8}
                value={adminSetup.confirmPassword}
                onChange={(e) => setAdminSetup({ ...adminSetup, confirmPassword: e.target.value })}
                className="w-full border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                placeholder="Confirm password"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 bg-[#0B1220] text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
              >
                {busy ? 'Creating Administrator...' : 'Claim Administrator Account'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
