import { FormEvent, useState } from 'react';
import { User } from 'firebase/auth';
import { ArrowLeft, KeyRound, Lock, Mail, ShieldCheck } from 'lucide-react';
import {
  sendAdminPasswordReset,
  signInAdminEmailPassword,
  signInAdminGoogle,
} from '../lib/adminAuth';

interface PrivateAdminGateProps {
  onAuthorized: (user: User) => Promise<void>;
  onUnauthorizedRedirect: (message?: string) => void;
}

export function PrivateAdminGate({
  onAuthorized,
  onUnauthorizedRedirect,
}: PrivateAdminGateProps) {
  const [mode, setMode] = useState<'signin' | 'reset'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await signInAdminGoogle();
      if (res.ok && res.user) {
        await onAuthorized(res.user);
      } else if (res.error === 'Access denied. This account is not authorized.') {
        onUnauthorizedRedirect('Access denied. Redirected to home.');
      } else {
        setError(res.error || 'Authentication failed.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await signInAdminEmailPassword(email, password);
      if (res.ok && res.user) {
        setPassword('');
        await onAuthorized(res.user);
      } else if (res.error === 'Access denied. This account is not authorized.') {
        setPassword('');
        onUnauthorizedRedirect('Access denied. Redirected to home.');
      } else {
        setError(res.error || 'Invalid credentials or unauthorized account.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await sendAdminPasswordReset(email);
      if (res.ok) {
        setNotice(res.message);
      } else {
        setError(res.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-4">
        <button
          type="button"
          onClick={() => onUnauthorizedRedirect()}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0B1F3A] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Return to Store
        </button>

        <div className="bg-white border border-slate-200 rounded-2xl p-7 shadow-sm space-y-5">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 mx-auto rounded-xl bg-[#0B1F3A] text-[#14B8A6] flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h1 className="font-display text-xl font-bold text-[#0B1F3A]">
              Restricted Access
            </h1>
            <p className="text-xs text-slate-500 leading-relaxed">
              Sign in with an authorized account provisioned by the marketplace owner. Public
              registration is disabled.
            </p>
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {notice && (
            <div className="px-3.5 py-2.5 rounded-lg bg-[#F0FDFA] border border-teal-200 text-xs font-medium text-[#0F766E]">
              {notice}
            </div>
          )}

          {mode === 'signin' ? (
            <div className="space-y-4">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogleSignIn()}
                className="w-full py-2.5 px-4 rounded-lg bg-[#0B1F3A] hover:bg-[#0D9488] disabled:opacity-60 text-white font-display font-semibold text-sm transition-colors cursor-pointer"
              >
                {busy ? 'Verifying...' : 'Continue with Google'}
              </button>

              <div className="flex items-center gap-3 text-[11px] text-slate-400">
                <span className="h-px flex-1 bg-slate-200" />
                <span>OR</span>
                <span className="h-px flex-1 bg-slate-200" />
              </div>

              <form onSubmit={handleEmailSignIn} className="space-y-3" autoComplete="off">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="username"
                      placeholder="name@example.com"
                      className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      placeholder="Enter password"
                      className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-[#0B1F3A] font-semibold text-sm transition-colors cursor-pointer"
                >
                  {busy ? 'Verifying...' : 'Sign In'}
                </button>
              </form>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setNotice('');
                    setMode('reset');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0D9488] hover:text-[#0F766E] cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Forgot password?
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleReset} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Account email address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 px-4 rounded-lg bg-[#0B1F3A] hover:bg-[#0D9488] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
              >
                {busy ? 'Sending...' : 'Send Password Reset Link'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setError('');
                  setNotice('');
                  setMode('signin');
                }}
                className="w-full py-2 text-xs font-medium text-slate-600 hover:text-[#0B1F3A] cursor-pointer"
              >
                Back to sign in
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
