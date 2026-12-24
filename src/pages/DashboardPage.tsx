import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Flame,
  Sparkles,
  Trophy,
  Clock,
  PlusCircle,
  Target,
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
  formatHoursToHrMin,
  formatIstDateLabel,
  formatMinutesToHrMin,
  formatShortDayLabel,
  getTodayIst,
  shiftIstDate,
} from '../lib/dateIst';
import {
  formatSparks,
  getPerformanceTheme,
  getStreakMilestoneProgress,
} from '../lib/gamification';
import type { PrepCategory, SickDay, StudyReport } from '../types/database';

export function DashboardPage() {
  const { profile, scheduledTarget, refreshProfile } = useAuth();
  const { pushToast } = useToast();

  const todayIst = getTodayIst();
  const last7Range = useMemo(
    () => ({ start: shiftIstDate(todayIst, -6), end: todayIst }),
    [todayIst]
  );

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
        fetchMyReportsInRange(profile.id, last7Range.start, last7Range.end),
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
  }, [profile, last7Range.start, last7Range.end]);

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

  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - Math.min(100, completionPct) / 100);
  const ringStroke =
    theme.tone === 'green'
      ? '#10B981'
      : theme.tone === 'blue'
        ? '#0EA5E9'
        : theme.tone === 'yellow'
          ? '#F59E0B'
          : theme.tone === 'red'
            ? '#F43F5E'
            : '#D4D4D8';

  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const date = shiftIstDate(last7Range.start, i);
    const mins = weekReports
      .filter((r) => r.study_date === date)
      .reduce((sum, r) => sum + r.duration_minutes, 0);
    const hrs = Math.round((mins / 60) * 100) / 100;
    const isSick = sickDays.some((sd) => sd.sick_date === date && sd.status === 'approved');
    return {
      date,
      label: date === todayIst ? 'Today' : formatShortDayLabel(date),
      hours: hrs,
      isToday: date === todayIst,
      isSick,
    };
  });

  const weekTotalHours = Math.round(weekDays.reduce((s, d) => s + d.hours, 0) * 100) / 100;
  const weekAvgHours = Math.round((weekTotalHours / 7) * 100) / 100;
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
    if (Number.isNaN(targetVal) || targetVal < 2 || targetVal > 18) {
      pushToast({ title: 'Invalid target', message: 'Enter between 2 and 18 hours.', variant: 'error' });
      return;
    }
    const targetChanged = Math.abs(targetVal - Number(profile.daily_target_hours)) > 0.001;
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
        message: targetChanged
          ? 'New target takes effect tomorrow at 3:00 AM IST.'
          : 'Your profile details have been saved.',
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
      {/* Compact Header */}
      <div className="animate-fade-in-up flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-slate-400">
            {formatIstDateLabel(todayIst)} · {profile.target_exam}
          </p>
          <h1 className="mt-0.5 font-display text-3xl font-bold text-white">
            Hi, {profile.full_name.split(' ')[0]}
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={openProfileEditor}
            className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3.5 py-2.5 text-sm font-medium text-slate-300 hover:bg-[#0A0D14]/70 transition-colors shadow-2xs"
          >
            <Settings2 className="h-4 w-4 text-slate-400" />
            <span>Target</span>
          </button>
          <Link
            to="/reports"
            className="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 hover:bg-blue-400 transition-all active:scale-[0.98]"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Log Study</span>
          </Link>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/100/10 p-4 text-sm text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* 4 Clean KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div
          className="glass-card glass-card-interactive animate-fade-in-up rounded-2xl p-5 sm:col-span-2 flex items-center justify-between gap-4"
          style={{ animationDelay: '40ms' }}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Today</p>
              {isSickToday ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-xs font-semibold text-sky-300">
                  <Thermometer className="h-3 w-3" /> Sick Day
                </span>
              ) : (
                <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${theme.badgeClass}`}>
                  {theme.label}
                </span>
              )}
            </div>
            <div className="mt-2.5 flex items-baseline gap-2">
              <span className={`font-mono-num text-4xl font-bold ${theme.textClass}`}>
                {formatHoursToHrMin(todayHours)}
              </span>
              <span className="font-mono-num text-base text-slate-400">
                / {formatHoursToHrMin(dailyTarget)}
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-400">
              50% streak minimum: <span className="font-mono-num font-semibold text-slate-200">{formatHoursToHrMin(dailyTarget * 0.5)}</span>
            </p>
            {scheduledTarget && (
              <p className="mt-1.5 text-[11px] font-medium text-blue-300">
                Scheduled: {formatHoursToHrMin(Number(scheduledTarget.daily_target_hours))} starting{' '}
                {scheduledTarget.effective_from === shiftIstDate(todayIst, 1)
                  ? 'tomorrow'
                  : formatIstDateLabel(scheduledTarget.effective_from)}{' '}
                at 3:00 AM IST
              </p>
            )}
          </div>

          <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
            <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
              <circle cx="48" cy="48" r={ringRadius} fill="none" stroke="rgba(24,24,27,0.08)" strokeWidth="7" />
              <circle
                cx="48"
                cy="48"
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
            <span className={`absolute font-mono-num text-sm font-bold ${theme.textClass}`}>
              {completionPct}%
            </span>
          </div>
        </div>

        <Link
          to="/leaderboard"
          className="glass-card glass-card-interactive animate-fade-in-up group rounded-2xl p-5 flex flex-col justify-between"
          style={{ animationDelay: '80ms' }}
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Rank &amp; Streak</p>
            <Trophy className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="font-mono-num text-3xl font-bold text-white">
              {loading ? '—' : currentRank ? `#${currentRank}` : '—'}
            </span>
            <span className="inline-flex items-center gap-1 font-mono-num text-sm font-semibold text-amber-600">
              <Flame className="h-4 w-4 text-amber-500" />
              {profile.current_streak}d
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Best streak: <span className="font-mono-num font-semibold text-slate-200">{profile.longest_streak}d</span>
          </p>
        </Link>

        <Link
          to="/sparks"
          className="glass-card glass-card-interactive animate-fade-in-up group rounded-2xl p-5 flex flex-col justify-between"
          style={{ animationDelay: '120ms' }}
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400">All-Time Hours &amp; SPARKS</p>
            <Clock className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 font-mono-num text-3xl font-bold text-white">
            {formatHoursToHrMin(Number(profile.total_study_hours))}
          </p>
          <p className="mt-2 inline-flex items-center gap-1.5 font-mono-num text-xs font-semibold text-emerald-300">
            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
            {formatSparks(profile.sparks_balance)}
          </p>
        </Link>
      </div>

      {/* Last 7 Days Summary Chart */}
      <div className="glass-card animate-fade-in-up rounded-2xl p-6" style={{ animationDelay: '160ms' }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Last 7 Days</h2>
            <p className="text-xs text-slate-400">
              {formatIstDateLabel(last7Range.start)} – {formatIstDateLabel(last7Range.end)} ·{' '}
              <span className="font-mono-num font-semibold text-slate-200">{formatHoursToHrMin(weekTotalHours)} total</span>
              {' | '}
              <span className="font-mono-num font-semibold text-emerald-300">{formatHoursToHrMin(weekAvgHours)}/day avg</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
            <span>
              Daily target:{' '}
              <span className="font-mono-num font-semibold text-slate-200">
                {formatHoursToHrMin(dailyTarget)}
              </span>
            </span>
            {streakInfo.nextMilestone && (
              <span>
                · Next milestone:{' '}
                <span className="font-mono-num font-semibold text-amber-300">
                  {profile.current_streak}/{streakInfo.nextMilestone}d
                </span>
              </span>
            )}
          </div>
        </div>

        {loading ? (
          <div className="flex h-44 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
          </div>
        ) : (
          <div className="mt-6 flex h-44 items-end justify-between gap-2 sm:gap-4 pt-4">
            {weekDays.map((day, idx) => {
              const pctHeight = Math.min(100, Math.round((day.hours / maxBarHours) * 100));
              const barTheme = getPerformanceTheme(day.hours, dailyTarget);
              return (
                <div key={day.date} className="flex flex-1 flex-col items-center gap-2 h-full justify-end">
                  <div className="flex flex-col items-center gap-0.5 min-h-[20px] justify-end">
                    {day.isSick && (
                      <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                        Sick
                      </span>
                    )}
                    <span className="font-mono-num text-xs text-slate-300">
                      {day.hours > 0 ? formatHoursToHrMin(day.hours) : day.isSick ? '0h' : '—'}
                    </span>
                  </div>
                  <div
                    className={`relative flex w-full max-w-[44px] flex-1 items-end rounded-xl p-1 border ${
                      day.isSick
                        ? 'border-sky-400/30 bg-sky-500/[0.08]'
                        : 'border-white/[0.06] bg-white/[0.06]'
                    }`}
                    title={day.isSick ? `Sick Day · ${formatHoursToHrMin(day.hours)}` : undefined}
                  >
                    <div
                      className={`animate-bar-grow w-full rounded-lg ${
                        day.hours > 0
                          ? barTheme.barClass
                          : day.isSick
                            ? 'bg-sky-300/50'
                            : 'bg-white/[0.06]'
                      }`}
                      style={{
                        height: `${Math.max(day.hours > 0 ? 8 : 4, pctHeight)}%`,
                        animationDelay: `${idx * 50}ms`,
                      }}
                    />
                  </div>
                  <span className={`text-xs font-medium ${day.isToday ? 'text-blue-300 font-semibold' : 'text-slate-400'}`}>
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}
        <div className="mt-4 pt-3 border-t border-white/[0.08] flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-500/100" /> Yellow = 50% streak
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-sky-500/100" /> Blue = 75%+
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500/150" /> Green = 100% target
          </span>
        </div>
      </div>

      {/* Today's Sessions */}
      <div className="glass-card animate-fade-in-up rounded-2xl p-6" style={{ animationDelay: '200ms' }}>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Today&apos;s Sessions</h2>
            <p className="text-xs text-slate-400">
              Combined: <span className="font-mono-num font-semibold text-slate-200">{formatMinutesToHrMin(todayMinutes)}</span>
            </p>
          </div>
          <Link to="/reports" className="text-sm font-semibold text-blue-400 hover:text-blue-300">
            Manage →
          </Link>
        </div>

        {todayReports.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-white/15 bg-[#0A0D14]/70 p-6 text-center">
            <Target className="mx-auto h-6 w-6 text-slate-500" />
            <p className="mt-2 text-sm text-slate-400">No sessions logged today</p>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-white/[0.06]">
            {todayReports.map((r) => (
              <div key={r.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-base text-white">{r.subject}</span>
                    <span className="rounded bg-white/[0.06] px-2 py-0.5 text-xs font-mono-num text-slate-400">
                      {r.session_time.slice(0, 5)} IST
                    </span>
                  </div>
                  <p className="mt-0.5 text-sm text-slate-400 line-clamp-2">{r.description}</p>
                </div>
                <span className="shrink-0 font-mono-num text-sm font-semibold text-emerald-300">
                  {formatMinutesToHrMin(r.duration_minutes)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Edit Profile & Target Modal */}
      {editingProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div className="glass-card animate-modal-pop w-full max-w-md rounded-2xl p-6">
            <h3 className="font-display text-xl font-bold text-white">Update Study Target</h3>
            <p className="mt-1 text-sm text-slate-400">
              Applies from today onward; historical completion percentages stay preserved.
            </p>
            <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-300">Full Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-300">Category</label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as PrepCategory)}
                    className="mt-1.5 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="full_time">Full-time Preparation</option>
                    <option value="job_prep">Job + Preparation</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="dash-target" className="block text-sm font-medium text-slate-300">
                    Daily Target (hrs)
                  </label>
                  <input
                    id="dash-target"
                    type="number"
                    step="0.25"
                    min="2"
                    max="18"
                    required
                    value={editTarget}
                    onChange={(e) => setEditTarget(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3.5 py-2.5 text-sm font-mono-num text-white focus:border-blue-500 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">
                    Min 2h · Max 18h. Changes take effect tomorrow at 3:00 AM IST.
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
              <div>
                <label className="block text-sm font-medium text-slate-300">Target Examination</label>
                <input
                  type="text"
                  required
                  value={editExam}
                  onChange={(e) => setEditExam(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingProfile(false)}
                  className="rounded-xl border border-white/[0.08] px-4 py-2 text-sm font-medium text-slate-300 hover:bg-white/[0.06]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-400 disabled:opacity-60"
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
