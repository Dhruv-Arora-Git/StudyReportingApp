import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Flame,
  Sparkles,
  Trophy,
  Clock,
  PlusCircle,
  Target,
  TrendingUp,
  Award,
  Settings2,
  Loader2,
  Thermometer,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  fetchLeaderboard,
  fetchMyReportsInRange,
  fetchMySickDays,
  updateOwnProfile,
} from '../lib/api';
import {
  formatHours,
  formatIstDateLabel,
  formatMinutesToHrMin,
  formatShortDayLabel,
  getTodayIst,
  getWeekRangeIst,
  shiftIstDate,
} from '../lib/dateIst';
import {
  formatPrepCategory,
  formatSparks,
  getPerformanceTheme,
  getStreakMilestoneProgress,
  STREAK_MILESTONES,
} from '../lib/gamification';
import type { PrepCategory, SickDay, StudyReport } from '../types/database';

export function DashboardPage() {
  const { profile, refreshProfile } = useAuth();
  const { pushToast } = useToast();

  const todayIst = getTodayIst();
  const weekRange = useMemo(() => getWeekRangeIst(todayIst), [todayIst]);

  const [weekReports, setWeekReports] = useState<StudyReport[]>([]);
  const [sickDays, setSickDays] = useState<SickDay[]>([]);
  const [currentRank, setCurrentRank] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [editingProfile, setEditingProfile] = useState(false);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<PrepCategory>('full_time');
  const [editTarget, setEditTarget] = useState('');
  const [editExam, setEditExam] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const loadDashboard = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [reports, sick, lb] = await Promise.all([
        fetchMyReportsInRange(profile.id, weekRange.start, weekRange.end),
        fetchMySickDays(profile.id),
        fetchLeaderboard({ mode: 'daily', category: 'all' }),
      ]);
      setWeekReports(reports);
      setSickDays(sick);
      const myRow = lb.find((r) => r.user_id === profile.id);
      setCurrentRank(myRow ? myRow.rank : null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, [profile, weekRange.start, weekRange.end]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (!profile) return null;

  const todayReports = weekReports.filter((r) => r.study_date === todayIst);
  const todayMinutes = todayReports.reduce((acc, r) => acc + r.duration_minutes, 0);
  const todayHours = Math.round((todayMinutes / 60) * 100) / 100;
  const dailyTarget = Number(profile.daily_target_hours);
  const completionPct = dailyTarget > 0 ? Math.round((todayHours / dailyTarget) * 1000) / 10 : 0;
  const theme = getPerformanceTheme(todayHours, dailyTarget);
  const isSickToday = sickDays.some((sd) => sd.sick_date === todayIst && sd.status === 'approved');

  const ringRadius = 40;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - Math.min(100, completionPct) / 100);
  const ringStroke =
    theme.tone === 'green'
      ? '#34D399'
      : theme.tone === 'blue'
        ? '#38BDF8'
        : theme.tone === 'yellow'
          ? '#FBBF24'
          : theme.tone === 'red'
            ? '#FB7185'
            : '#52525B';

  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const date = shiftIstDate(weekRange.start, i);
    const mins = weekReports
      .filter((r) => r.study_date === date)
      .reduce((sum, r) => sum + r.duration_minutes, 0);
    const hrs = Math.round((mins / 60) * 100) / 100;
    const isSick = sickDays.some((sd) => sd.sick_date === date && sd.status === 'approved');
    return {
      date,
      label: formatShortDayLabel(date),
      hours: hrs,
      isToday: date === todayIst,
      isSick,
    };
  });

  const weekTotalHours = Math.round(weekDays.reduce((s, d) => s + d.hours, 0) * 100) / 100;
  const maxBarHours = Math.max(dailyTarget, ...weekDays.map((d) => d.hours), 1);
  const streakInfo = getStreakMilestoneProgress(profile.current_streak);

  const openProfileEditor = () => {
    setEditName(profile.full_name);
    setEditCategory(profile.prep_category);
    setEditTarget(String(profile.daily_target_hours));
    setEditExam(profile.target_exam);
    setEditingProfile(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetVal = Number(editTarget);
    if (Number.isNaN(targetVal) || targetVal <= 0 || targetVal > 24) {
      pushToast({ title: 'Invalid target', message: 'Enter between 0.25 and 24 hours.', variant: 'error' });
      return;
    }
    setSavingProfile(true);
    try {
      await updateOwnProfile({
        fullName: editName,
        prepCategory: editCategory,
        dailyTargetHours: targetVal,
        targetExam: editExam,
      });
      await refreshProfile();
      await loadDashboard();
      setEditingProfile(false);
      pushToast({
        title: 'Profile updated',
        message: 'Your new daily target applies from today (IST) without altering historical records.',
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Failed to update profile',
        message: err instanceof Error ? err.message : 'Unknown error',
        variant: 'error',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="animate-fade-in-up flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-400">
            <span>{formatIstDateLabel(todayIst)}</span>
            <span className="text-zinc-600">·</span>
            <span>{formatPrepCategory(profile.prep_category)}</span>
            <span className="text-zinc-600">·</span>
            <span className="text-white font-medium">{profile.target_exam}</span>
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold text-white sm:text-4xl">
            Welcome back, {profile.full_name.split(' ')[0]}
          </h1>
          <p className="mt-1.5 text-sm text-zinc-400">
            {isSickToday
              ? 'Sick Day active — your streak is preserved.'
              : todayHours >= dailyTarget
                ? 'Daily target achieved. Strong work today.'
                : `Log ${formatHours(Math.max(0, dailyTarget * 0.5 - todayHours))}h more to secure today’s streak.`}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={openProfileEditor}
            className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#111114] px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800 transition-colors"
          >
            <Settings2 className="h-4 w-4 text-zinc-400" />
            <span>Edit Target</span>
          </button>
          <Link
            to="/reports"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 transition-all active:scale-[0.98]"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Log Study</span>
          </Link>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-sm text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Bento KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div
          className="glass-card glass-card-interactive animate-fade-in-up rounded-2xl p-6 sm:col-span-2 flex items-center justify-between gap-5"
          style={{ animationDelay: '40ms' }}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2.5">
              <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                Today&apos;s Progress
              </p>
              {isSickToday ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/35 bg-sky-500/10 px-2.5 py-0.5 text-xs font-semibold text-sky-300">
                  <Thermometer className="h-3.5 w-3.5" /> Sick Day
                </span>
              ) : (
                <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${theme.badgeClass}`}>
                  {theme.label}
                </span>
              )}
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className={`font-mono-num text-4xl font-bold ${theme.textClass}`}>
                {formatHours(todayHours)}
              </span>
              <span className="font-mono-num text-lg text-zinc-500">
                / {formatHours(dailyTarget)} hrs
              </span>
            </div>
            <p className="mt-3 text-sm text-zinc-400">
              Streak minimum: <span className="font-mono-num text-zinc-200">{formatHours(dailyTarget * 0.5)}h</span>
            </p>
          </div>

          <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
            <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r={ringRadius}
                fill="none"
                stroke="rgba(255,255,255,0.07)"
                strokeWidth="7"
              />
              <circle
                cx="50"
                cy="50"
                r={ringRadius}
                fill="none"
                stroke={ringStroke}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className="transition-all duration-700 ease-out"
              />
            </svg>
            <span className={`absolute font-mono-num text-base font-bold ${theme.textClass}`}>
              {completionPct}%
            </span>
          </div>
        </div>

        <Link
          to="/leaderboard"
          className="glass-card glass-card-interactive animate-fade-in-up group rounded-2xl p-6"
          style={{ animationDelay: '80ms' }}
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">Current Rank</p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
              <Trophy className="h-4 w-4 transition-transform duration-200 group-hover:scale-110" />
            </div>
          </div>
          <p className="mt-3 font-mono-num text-4xl font-bold text-white">
            {loading ? '—' : currentRank ? `#${currentRank}` : '—'}
          </p>
          <p className="mt-3 text-sm text-zinc-400 group-hover:text-amber-300 transition-colors">
            View leaderboard →
          </p>
        </Link>

        <Link
          to="/sparks"
          className="glass-card glass-card-interactive animate-fade-in-up group rounded-2xl p-6"
          style={{ animationDelay: '120ms' }}
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">SPARKS</p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
              <Sparkles className="h-4 w-4 transition-transform duration-200 group-hover:scale-110" />
            </div>
          </div>
          <p className="mt-3 font-mono-num text-2xl font-bold text-emerald-300">
            {formatSparks(profile.sparks_balance)}
          </p>
          <p className="mt-3 text-sm text-zinc-400 group-hover:text-emerald-300 transition-colors">
            Transaction history →
          </p>
        </Link>
      </div>

      {/* Secondary Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div
          className="glass-card glass-card-interactive animate-fade-in-up rounded-2xl p-6"
          style={{ animationDelay: '150ms' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">
              Current Streak
            </span>
            <Flame className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 font-mono-num text-3xl font-bold text-white">
            {profile.current_streak} {profile.current_streak === 1 ? 'day' : 'days'}
          </p>
          <p className="mt-1.5 text-sm text-zinc-400">
            Longest: <span className="font-mono-num text-zinc-200">{profile.longest_streak} days</span>
          </p>
        </div>

        <div
          className="glass-card glass-card-interactive animate-fade-in-up rounded-2xl p-6"
          style={{ animationDelay: '180ms' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">
              Total Study Hours
            </span>
            <Clock className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 font-mono-num text-3xl font-bold text-white">
            {formatHours(Number(profile.total_study_hours))} hours
          </p>
          <p className="mt-1.5 text-sm text-zinc-400">Verified cumulative logs</p>
        </div>

        <div
          className="glass-card glass-card-interactive animate-fade-in-up rounded-2xl p-6"
          style={{ animationDelay: '210ms' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">
              This Week (Mon–Sun)
            </span>
            <TrendingUp className="h-4 w-4 text-zinc-300" />
          </div>
          <p className="mt-2 font-mono-num text-3xl font-bold text-white">
            {formatHours(weekTotalHours)} hours
          </p>
          <p className="mt-1.5 text-sm text-zinc-400">
            {formatIstDateLabel(weekRange.start)} – {formatIstDateLabel(weekRange.end)}
          </p>
        </div>
      </div>

      {/* Weekly Chart + Streak Milestones */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div
          className="glass-card animate-fade-in-up rounded-2xl p-6 lg:col-span-2"
          style={{ animationDelay: '240ms' }}
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">Weekly Summary</h2>
              <p className="text-sm text-zinc-400">Hours logged vs {formatHours(dailyTarget)}h daily target</p>
            </div>
            <span className="font-mono-num text-sm font-semibold text-white">
              {formatHours(weekTotalHours)}h
            </span>
          </div>

          {loading ? (
            <div className="flex h-48 items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-zinc-500" />
            </div>
          ) : (
            <div className="mt-6">
              <div className="relative flex h-48 items-end justify-between gap-2 sm:gap-4 pt-6">
                <div
                  className="pointer-events-none absolute inset-x-0 border-t border-dashed border-zinc-500/40"
                  style={{ bottom: `${Math.min(100, (dailyTarget / maxBarHours) * 100)}%` }}
                >
                  <span className="absolute -top-5 right-0 text-xs font-mono-num text-zinc-400">
                    {formatHours(dailyTarget)}h
                  </span>
                </div>

                {weekDays.map((day, idx) => {
                  const pctHeight = Math.min(100, Math.round((day.hours / maxBarHours) * 100));
                  const barTheme = getPerformanceTheme(day.hours, dailyTarget);
                  return (
                    <div key={day.date} className="flex flex-1 flex-col items-center gap-2 h-full justify-end">
                      <span className="font-mono-num text-xs text-zinc-300">
                        {day.isSick ? 'Sick' : day.hours > 0 ? `${formatHours(day.hours)}h` : '—'}
                      </span>
                      <div className="relative flex w-full max-w-[40px] flex-1 items-end rounded-xl bg-zinc-900 p-1 border border-white/[0.05]">
                        {day.isSick ? (
                          <div className="w-full h-3 rounded-lg bg-sky-500/40" title="Sick Day" />
                        ) : (
                          <div
                            className={`animate-bar-grow w-full rounded-lg ${
                              day.hours > 0 ? barTheme.barClass : 'bg-zinc-800/60'
                            }`}
                            style={{
                              height: `${Math.max(day.hours > 0 ? 8 : 4, pctHeight)}%`,
                              animationDelay: `${idx * 55}ms`,
                            }}
                          />
                        )}
                      </div>
                      <span
                        className={`text-xs font-medium ${
                          day.isToday ? 'text-white font-semibold' : 'text-zinc-500'
                        }`}
                      >
                        {day.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div
          className="glass-card animate-fade-in-up rounded-2xl p-6 flex flex-col justify-between"
          style={{ animationDelay: '270ms' }}
        >
          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">Streak Milestones</h2>
              <Award className="h-4 w-4 text-amber-400" />
            </div>
            <p className="mt-1 text-sm text-zinc-400">50%+ of daily target keeps your streak alive.</p>

            <div className="mt-5 grid grid-cols-2 gap-3">
              {STREAK_MILESTONES.map((m) => {
                const hit = profile.longest_streak >= m || profile.current_streak >= m;
                return (
                  <div
                    key={m}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      hit
                        ? 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                        : 'border-white/[0.06] bg-zinc-900/60 text-zinc-500'
                    }`}
                  >
                    <p className="font-mono-num text-base font-bold">{m} Days</p>
                    <p className="text-xs opacity-80">{hit ? 'Unlocked' : 'Locked'}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-white/[0.06]">
            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-400">
                {streakInfo.nextMilestone ? `Next: ${streakInfo.nextMilestone} days` : 'All milestones hit'}
              </span>
              <span className="font-mono-num font-semibold text-amber-300">{streakInfo.progressPct}%</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full rounded-full bg-amber-400 transition-all duration-700"
                style={{ width: `${streakInfo.progressPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Today's Sessions */}
      <div
        className="glass-card animate-fade-in-up rounded-2xl p-6"
        style={{ animationDelay: '300ms' }}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Today&apos;s Sessions</h2>
            <p className="text-sm text-zinc-400">
              Total: <span className="font-mono-num text-zinc-200">{formatMinutesToHrMin(todayMinutes)}</span>
            </p>
          </div>
          <Link to="/reports" className="text-sm font-semibold text-white hover:text-zinc-300">
            Manage reports →
          </Link>
        </div>

        {todayReports.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-white/[0.08] bg-zinc-900/40 p-6 text-center">
            <Target className="mx-auto h-6 w-6 text-zinc-500" />
            <p className="mt-2 text-sm font-medium text-zinc-300">No sessions logged today</p>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-white/[0.06]">
            {todayReports.map((r) => (
              <div key={r.id} className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-semibold text-base text-white">{r.subject}</span>
                    <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-xs font-mono-num text-zinc-300">
                      {r.session_time.slice(0, 5)} IST
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-zinc-400 line-clamp-2">{r.description}</p>
                </div>
                <span className="shrink-0 font-mono-num text-sm font-semibold text-emerald-300">
                  {formatMinutesToHrMin(r.duration_minutes)} ({r.duration_hours}h)
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Edit Profile & Target Modal */}
      {editingProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="glass-card animate-modal-pop w-full max-w-md rounded-2xl p-6">
            <h3 className="font-display text-xl font-bold text-white">Update Study Target</h3>
            <p className="mt-1 text-sm text-zinc-400">
              Applies from today onward; historical completion percentages stay preserved.
            </p>
            <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-zinc-300">Full Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/10 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-white/30 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-zinc-300">Category</label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as PrepCategory)}
                    className="mt-1.5 w-full rounded-xl border border-white/10 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-white/30 focus:outline-none"
                  >
                    <option value="full_time">Full-time Preparation</option>
                    <option value="job_prep">Job + Preparation</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-zinc-300">Daily Target (hrs)</label>
                  <input
                    type="number"
                    step="0.25"
                    min="0.25"
                    max="24"
                    required
                    value={editTarget}
                    onChange={(e) => setEditTarget(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-white/10 bg-zinc-950 px-3.5 py-2.5 text-sm font-mono-num text-white focus:border-white/30 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-300">Target Examination</label>
                <input
                  type="text"
                  required
                  value={editExam}
                  onChange={(e) => setEditExam(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/10 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-white/30 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingProfile(false)}
                  className="rounded-xl border border-white/10 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-60"
                >
                  {savingProfile && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Save</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
