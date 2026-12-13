import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Trophy, UserPlus, Loader2, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import type { PrepCategory } from '../types/database';

export function RegisterPage() {
  const { signUp } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [prepCategory, setPrepCategory] = useState<PrepCategory>('full_time');
  const [dailyTargetHours, setDailyTargetHours] = useState('8.0');
  const [targetExam, setTargetExam] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [registeredPendingEmail, setRegisteredPendingEmail] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsedTarget = Number(dailyTargetHours);
    if (Number.isNaN(parsedTarget) || parsedTarget <= 0 || parsedTarget > 24) {
      setErrorMsg('Please enter a daily study target between 0.5 and 24 hours.');
      return;
    }

    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const { needsEmailConfirmation } = await signUp({
        fullName,
        email,
        password,
        prepCategory,
        dailyTargetHours: Math.round(parsedTarget * 100) / 100,
        targetExam,
      });

      if (needsEmailConfirmation) {
        setRegisteredPendingEmail(true);
      } else {
        pushToast({
          title: 'Registration submitted',
          message: 'Your account is pending administrator approval.',
          variant: 'info',
        });
        navigate('/status');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (registeredPendingEmail) {
    return (
      <div className="min-h-screen bg-[#070B14] flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-emerald-500/30 bg-[#0D1424] p-8 text-center shadow-2xl">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-400" />
          <h2 className="mt-4 font-display text-xl font-bold text-white">Verify your email</h2>
          <p className="mt-2 text-sm text-slate-300">
            We sent a verification link to <strong>{email}</strong>. Once verified, your account will await administrator approval before accessing the cohort.
          </p>
          <Link
            to="/login"
            className="mt-6 inline-flex items-center justify-center rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
          >
            Go to Sign In
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#09090B] flex flex-col justify-center px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-lg animate-fade-in-up">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-zinc-950 shadow-lg shadow-emerald-500/20">
            <Trophy className="h-5 w-5" />
          </div>
          <h1 className="font-display text-3xl font-bold text-white">Join Study League</h1>
          <p className="mt-1 text-sm text-zinc-400">
            New registrations start as PENDING until approved by the group administrator.
          </p>
        </div>

        <div className="glass-card rounded-2xl p-6 sm:p-8 shadow-2xl">
          {errorMsg && (
            <div className="mb-4 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="reg-name" className="block text-xs font-medium text-slate-300">
                  Full Name
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Rahul Sharma"
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#070B14] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                />
              </div>

              <div>
                <label htmlFor="reg-email" className="block text-xs font-medium text-slate-300">
                  Email Address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="rahul@example.com"
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#070B14] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                />
              </div>

              <div>
                <label htmlFor="reg-password" className="block text-xs font-medium text-slate-300">
                  Password
                </label>
                <input
                  id="reg-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#070B14] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                />
              </div>

              <div>
                <label htmlFor="reg-category" className="block text-xs font-medium text-slate-300">
                  Preparation Category
                </label>
                <select
                  id="reg-category"
                  value={prepCategory}
                  onChange={(e) => setPrepCategory(e.target.value as PrepCategory)}
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#070B14] px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                >
                  <option value="full_time">Full-time Preparation</option>
                  <option value="job_prep">Job + Preparation</option>
                </select>
              </div>

              <div>
                <label htmlFor="reg-target" className="block text-xs font-medium text-slate-300">
                  Daily Study Target (hours)
                </label>
                <input
                  id="reg-target"
                  type="number"
                  step="0.25"
                  min="0.5"
                  max="24"
                  required
                  value={dailyTargetHours}
                  onChange={(e) => setDailyTargetHours(e.target.value)}
                  placeholder="8.5"
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#070B14] px-3.5 py-2.5 text-sm font-mono-num text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="reg-exam" className="block text-xs font-medium text-slate-300">
                  Target Examination
                </label>
                <input
                  id="reg-exam"
                  type="text"
                  required
                  value={targetExam}
                  onChange={(e) => setTargetExam(e.target.value)}
                  placeholder="e.g. AAI ATC, GATE, SSC CGL, UPSC"
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#070B14] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-60 transition-all"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
              <span>{submitting ? 'Creating account...' : 'Submit Registration'}</span>
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-400">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-violet-300 hover:text-violet-200">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
