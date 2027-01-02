import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  User,
  Save,
  Loader2,
  ShieldCheck,
  Sparkles,
  Flame,
  Clock,
  ArrowUpRight,
  Palette,
  Mail,
  Target,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { updateOwnProfile } from '../lib/api';
import {
  formatHoursToHrMin,
  formatIstDateLabel,
  getTodayIst,
  shiftIstDate,
} from '../lib/dateIst';
import { formatPrepCategory, formatSparks } from '../lib/gamification';
import { Avatar } from '../components/Avatar';
import type { PrepCategory } from '../types/database';

export function ProfilePage() {
  const { profile, scheduledTarget, refreshProfile } = useAuth();
  const { pushToast } = useToast();

  const todayIst = getTodayIst();
  const activeTarget = Number(profile?.daily_target_hours ?? 0);

  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [prepCategory, setPrepCategory] = useState<PrepCategory>(
    profile?.prep_category ?? 'full_time'
  );
  const [dailyTarget, setDailyTarget] = useState(String(activeTarget || 6));
  const [targetExam, setTargetExam] = useState(profile?.target_exam ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name);
    setPrepCategory(profile.prep_category);
    setTargetExam(profile.target_exam);
    setDailyTarget(
      scheduledTarget ? String(Number(scheduledTarget.daily_target_hours)) : String(activeTarget)
    );
  }, [profile, activeTarget, scheduledTarget]);

  if (!profile) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.trim();
    const cleanExam = targetExam.trim();
    const targetNum = Number(dailyTarget);

    if (cleanName.length < 2) {
      pushToast({
        title: 'Invalid name',
        message: 'Full name must be at least 2 characters.',
        variant: 'error',
      });
      return;
    }

    if (!cleanExam) {
      pushToast({
        title: 'Target exam required',
        message: 'Enter your target examination.',
        variant: 'error',
      });
      return;
    }

    if (!Number.isFinite(targetNum) || targetNum < 2 || targetNum > 18) {
      pushToast({
        title: 'Invalid daily target',
        message: 'Daily study target must be between 2 and 18 hours.',
        variant: 'error',
      });
      return;
    }

    setSaving(true);
    try {
      await updateOwnProfile({
        fullName: cleanName,
        prepCategory,
        dailyTargetHours: targetNum,
        targetExam: cleanExam,
      });
      await refreshProfile();

      const targetChanged = Math.abs(targetNum - activeTarget) > 0.001;
      pushToast({
        title: 'Profile updated',
        message: targetChanged
          ? 'Profile saved. Your new daily target takes effect tomorrow at 3:00 AM IST.'
          : 'Your profile details have been saved.',
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Could not update profile',
        message: err instanceof Error ? err.message : 'Unable to save changes.',
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="animate-fade-in-up flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/25 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">
            <User className="h-3.5 w-3.5" />
            Account Settings
          </div>
          <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white">
            My Profile
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-400">
            Update your name, preparation category, target exam, and daily study target.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to={`/students/${profile.id}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/[0.08] transition-colors"
          >
            <span>Public Profile</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            to="/sparks"
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 transition-colors"
          >
            <Palette className="h-3.5 w-3.5" />
            <span>Avatar Studio</span>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Edit Profile Form */}
        <form
          onSubmit={handleSave}
          className="glass-card animate-fade-in-up rounded-2xl p-5 sm:p-6 space-y-5 lg:col-span-2"
        >
          <div className="flex items-center gap-4 pb-4 border-b border-white/[0.07]">
            <Avatar
              name={profile.full_name}
              avatarUrl={profile.avatar_url}
              color={profile.avatar_color}
              frame={profile.equipped_frame}
              size="lg"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-bold text-white">
                  {profile.full_name}
                </h2>
                {profile.equipped_flair && (
                  <span className="rounded-full border border-violet-400/30 bg-violet-500/15 px-2 py-0.5 text-[11px] font-semibold text-violet-200">
                    {profile.equipped_flair}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                {formatPrepCategory(profile.prep_category)} · {profile.target_exam}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="prof-name" className="block text-xs font-medium text-slate-300">
                Full Name
              </label>
              <input
                id="prof-name"
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="prof-cat" className="block text-xs font-medium text-slate-300">
                Preparation Category
              </label>
              <select
                id="prof-cat"
                value={prepCategory}
                onChange={(e) => setPrepCategory(e.target.value as PrepCategory)}
                className="mt-1.5 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
              >
                <option value="full_time">Full-time Preparation</option>
                <option value="job_prep">Job + Preparation</option>
              </select>
            </div>

            <div>
              <label htmlFor="prof-exam" className="block text-xs font-medium text-slate-300">
                Target Examination
              </label>
              <input
                id="prof-exam"
                type="text"
                required
                maxLength={80}
                value={targetExam}
                onChange={(e) => setTargetExam(e.target.value)}
                placeholder="e.g. AAI ATC, GATE, SSC CGL"
                className="mt-1.5 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="prof-target" className="block text-xs font-medium text-slate-300">
                Daily Study Target (hours)
              </label>
              <div className="mt-1.5 flex flex-wrap items-center gap-3">
                <input
                  id="prof-target"
                  type="number"
                  step="0.25"
                  min="2"
                  max="18"
                  required
                  value={dailyTarget}
                  onChange={(e) => setDailyTarget(e.target.value)}
                  className="w-36 rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3.5 py-2.5 text-sm font-mono-num text-white focus:border-blue-500 focus:outline-none"
                />
                <span className="text-xs text-slate-400">
                  Active today:{' '}
                  <span className="font-mono-num font-semibold text-white">
                    {formatHoursToHrMin(activeTarget)}
                  </span>
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-400">
                Min 2h · Max 18h. Target changes take effect tomorrow at 3:00 AM IST so today&apos;s leaderboard stays fair.
              </p>
              {scheduledTarget && (
                <p className="mt-1 text-[11px] font-medium text-blue-300">
                  Scheduled: {formatHoursToHrMin(Number(scheduledTarget.daily_target_hours))} starting{' '}
                  {scheduledTarget.effective_from === shiftIstDate(todayIst, 1)
                    ? 'tomorrow'
                    : formatIstDateLabel(scheduledTarget.effective_from)}{' '}
                  at 3:00 AM IST
                </p>
              )}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-400 disabled:opacity-60 transition-colors"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>Save Changes</span>
            </button>
          </div>
        </form>

        {/* Read-Only Account & Stats Summary (Admin-Controlled) */}
        <div className="glass-card animate-fade-in-up rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <h2 className="font-display text-base font-semibold text-white">
              Account &amp; Progress
            </h2>
          </div>

          <div className="space-y-3 text-xs">
            <div className="rounded-xl border border-white/[0.06] bg-[#0A0D14]/60 p-3 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <Mail className="h-3.5 w-3.5" /> Email
              </span>
              <span className="font-medium text-slate-200 truncate max-w-[180px]">
                {profile.email}
              </span>
            </div>

            <div className="rounded-xl border border-white/[0.06] bg-[#0A0D14]/60 p-3 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <Target className="h-3.5 w-3.5" /> Role &amp; Status
              </span>
              <span className="font-semibold text-emerald-300 capitalize">
                {profile.role} · {profile.status}
              </span>
            </div>

            <div className="rounded-xl border border-white/[0.06] bg-[#0A0D14]/60 p-3 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <Clock className="h-3.5 w-3.5 text-blue-400" /> All-Time Hours
              </span>
              <span className="font-mono-num font-bold text-white">
                {formatHoursToHrMin(Number(profile.total_study_hours))}
              </span>
            </div>

            <div className="rounded-xl border border-white/[0.06] bg-[#0A0D14]/60 p-3 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <Flame className="h-3.5 w-3.5 text-amber-400" /> Current / Best Streak
              </span>
              <span className="font-mono-num font-bold text-amber-300">
                {profile.current_streak}d / {profile.longest_streak}d
              </span>
            </div>

            <div className="rounded-xl border border-white/[0.06] bg-[#0A0D14]/60 p-3 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <Sparkles className="h-3.5 w-3.5 text-emerald-400" /> SPARKS Balance
              </span>
              <span className="font-mono-num font-bold text-emerald-300">
                {formatSparks(profile.sparks_balance)}
              </span>
            </div>
          </div>

          <p className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-[11px] leading-relaxed text-slate-400">
            Account role, approval status, SPARKS balance, and streaks are protected and managed by the administrator.
          </p>
        </div>
      </div>
    </div>
  );
}
