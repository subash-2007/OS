import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, Mail, AlertCircle } from 'lucide-react';
import { apiClient, tokenStorage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { getHomePathForRole } from '../../routes/ProtectedRoute';

export const LoginPage: React.FC = () => {
  const { login, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  useEffect(() => {
    const oauthError = searchParams.get('oauthError');
    const accessToken = searchParams.get('accessToken');

    if (oauthError) {
      setError(oauthError);
      return;
    }

    if (accessToken) {
      tokenStorage.setTokens(accessToken);
      void refreshUser().then(() => {
        navigate('/', { replace: true });
      });
    }
  }, [searchParams, refreshUser, navigate]);

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      const res = await apiClient.get<{ success: boolean; data: { url: string; configured: boolean } }>(
        '/oauth/google/login-url'
      );
      window.location.href = res.data.data.url;
    } catch (err: unknown) {
      const resp = (err as { response?: { status?: number; data?: { code?: string; message?: string } } })
        ?.response;
      const msg =
        resp?.data?.message ||
        (resp?.status && resp.status >= 500
          ? 'Unable to reach the authentication server. Please ensure the backend is running.'
          : 'Google Sign-In is not configured. Please use your institutional credentials.');
      setError(msg);
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(email, password);
      navigate(getHomePathForRole(user.role), { replace: true });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Sign in failed. Please verify your credentials.';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-white">
      {/* Left Hero Panel — Sri Eshwar Royal Navy Gradient */}
      <div className="relative lg:col-span-6 flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#06184c] via-[#0b2b7a] to-[#081f5b] px-8 py-12 sm:px-14 lg:px-16 text-white">
        {/* Subtle Warm Amber Radial Glow */}
        <div className="pointer-events-none absolute -bottom-28 right-6 h-80 w-80 rounded-full bg-amber-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-blue-400/10 blur-3xl" />

        {/* Brand Lockup */}
        <div className="relative z-10">
          <p className="text-[11px] font-semibold tracking-[0.22em] text-blue-200/90 uppercase">
            Sri Eshwar
          </p>
          <div className="mt-1">
            <span className="text-2xl font-extrabold tracking-tight text-white">FacultyOS</span>
          </div>
          <p className="mt-0.5 text-xs italic text-amber-300/90 font-medium">
            Academic Workspace
          </p>
        </div>

        {/* Main Copy */}
        <div className="relative z-10 my-12 lg:my-0 max-w-lg">
          <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold leading-[1.15] tracking-tight">
            Where academic circulars become{' '}
            <span className="text-amber-300">organized action.</span>
          </h1>
          <p className="mt-5 text-sm sm:text-base leading-relaxed text-blue-100/85">
            The official multi-agent workflow platform for faculty — automatically extract
            deadlines from institutional emails and circulars, prioritize responsibilities, sync
            your calendar, and receive timely WhatsApp and email reminders.
          </p>

          {/* Key Stats */}
          <div className="mt-10 grid grid-cols-3 gap-6 max-w-md">
            <div>
              <div className="text-2xl font-extrabold text-amber-300">5</div>
              <div className="mt-0.5 text-xs text-blue-100/80">Specialized AI agents</div>
            </div>
            <div>
              <div className="text-2xl font-extrabold text-amber-300">24/7</div>
              <div className="mt-0.5 text-xs text-blue-100/80">Deadline reminders</div>
            </div>
            <div>
              <div className="text-2xl font-extrabold text-amber-300">100%</div>
              <div className="mt-0.5 text-xs text-blue-100/80">Approval controlled</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-[11px] text-blue-200/60">
          Receive Once. Understand Automatically. Organize Intelligently. Remind on Time.
        </div>
      </div>

      {/* Right Sign-In Panel */}
      <div className="lg:col-span-6 flex items-center justify-center bg-[#f8fafc] px-6 py-12 sm:px-12">
        <div className="w-full max-w-md space-y-6">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Sign in</h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Use your Sri Eshwar college account to continue. This portal is for SECE faculty and
              department admins.
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Primary Google Sign-In Button */}
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={googleLoading}
              onClick={() => void handleGoogleSignIn()}
              className="w-full flex items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-[#1d4ed8] to-[#2563eb] py-3 px-4 text-sm font-semibold text-white shadow-sm hover:from-[#1e40af] hover:to-[#1d4ed8] transition-all disabled:opacity-60 cursor-pointer"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white">
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
              </span>
              {googleLoading ? 'Redirecting to Google...' : 'Sign in with Google'}
            </button>
            <p className="text-xs text-slate-500">
              Only <span className="font-semibold text-slate-700">@sece.ac.in</span> accounts can
              sign in with Google.
            </p>
          </div>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-200" />
            <span className="mx-3 shrink text-xs font-medium text-slate-400">
              or sign in with credentials
            </span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          {/* Institutional Email + Password Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Institutional Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@sece.ac.in"
                  className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
