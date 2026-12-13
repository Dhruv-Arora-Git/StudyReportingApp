import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Flame,
  Calendar,
  Loader2,
  PlusCircle,
  Sparkles,
  Thermometer,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { fetchLeaderboard } from '../lib/api';
import {
  formatHours,
  formatIstDateLabel,
  getMonthRangeIst,
  getTodayIst,
  getWeekRangeIst,
  getYearRangeIst,
  shiftIstDate,
} from '../lib/dateIst';
import { formatPrepCategory, getPerformanceTheme } from '../lib/gamification';
import { Avatar } from '../components/Avatar';
import { LeaderboardBadgeCollection } from '../components/BadgeIcon';
import type { LeaderboardCategory, LeaderboardEntry, LeaderboardMode } from '../types/database';

const MODE_TABS: { id: LeaderboardMode; label: string }[] = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
  { id: 'custom', label: 'Custom' },
];

const CATEGORY_TABS: { id: LeaderboardCategory; label: string }[] = [
  { id: 'all', label: 'All Students' },
  { id: 'full_time', label: 'Full-time' },
  { id: 'job_prep', label: 'Job + Prep' },
];

export function LeaderboardPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const todayIst = getTodayIst();

  const [mode, setMode] = useState<LeaderboardMode>('daily');
  const [category, setCategory] = useState<LeaderboardCategory>('all');
  const [customStart, setCustomStart] = useState(() => shiftIstDate(todayIst, -6));
  const [customEnd, setCustomEnd] = useState(todayIst);

  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [leaderFlash, setLeaderFlash] = useState<string | null>(null);

  const prevLeaderIdRef = useRef<string | null>(null);

  const periodLabel = useMemo(() => {
    if (mode === 'daily') return `Today · ${formatIstDateLabel(todayIst)}`;
    if (mode === 'weekly') {
      const w = getWeekRangeIst(todayIst);
      return `${formatIstDateLabel(w.start)} – ${formatIstDateLabel(w.end)}`;
    }
    if (mode === 'monthly') {
      const m = getMonthRangeIst(todayIst);
      return `${formatIstDateLabel(m.start)} – ${formatIstDateLabel(m.end)}`;
    }
    if (mode === 'yearly') {
      const y = getYearRangeIst(todayIst);
      return `${formatIstDateLabel(y.start)} – ${formatIstDateLabel(y.end)}`;
    }
    return `${formatIstDateLabel(customStart)} – ${formatIstDateLabel(customEnd)}`;
  }, [mode, todayIst, customStart, customEnd]);

  const loadLeaderboard = useCallback(
    async (silent = false) => {
      if (mode === 'custom' && customEnd < customStart) {
        setErrorMsg('Custom end date must be on or after the start date.');
        return;
      }

      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMsg(null);

      try {
        const data = await fetchLeaderboard({
          mode,
          category,
          startDate: customStart,
          endDate: customEnd,
        });

        const top = data.find((row) => row.rank === 1 && Number(row.period_hours) > 0);
        if (silent && top && prevLeaderIdRef.current && prevLeaderIdRef.current !== top.user_id) {
          setLeaderFlash(`${top.full_name} moved into #1!`);
          setTimeout(() => setLeaderFlash(null), 4000);
        }
        prevLeaderIdRef.current = top ? top.user_id : null;

        setEntries(data);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load leaderboard.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [mode, category, customStart, customEnd]
  );

  useEffect(() => {
    loadLeaderboard(false);
  }, [loadLeaderboard]);

  useEffect(() => {
    const channel = supabase
      .channel('study-league-leaderboard')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'study_reports' }, () => {
        loadLeaderboard(true);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sick_days' }, () => {
        loadLeaderboard(true);
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, () => {
        loadLeaderboard(true);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadLeaderboard]);

  const totalCohortHours = useMemo(
    () => Math.round(entries.reduce((sum, e) => sum + Number(e.period_hours), 0) * 100) / 100,
    [entries]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="animate-fade-in-up flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-zinc-400">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            <span className="font-medium text-emerald-400">Live</span>
            <span className="text-zinc-600">/</span>
            <span>{periodLabel} (IST)</span>
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold text-white sm:text-4xl">
            Leaderboard
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="rounded-xl border border-white/[0.08] bg-[#111114] px-3.5 py-2 text-sm">
            <span className="text-zinc-400">Cohort Total </span>
            <span className="ml-1 font-mono-num font-semibold text-white">
              {formatHours(totalCohortHours)}h
            </span>
          </div>
          <button
            type="button"
            onClick={() => loadLeaderboard(true)}
            disabled={refreshing}
            className="rounded-xl border border-white/[0.08] bg-[#111114] p-2.5 text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors"
            title="Refresh rankings"
            aria-label="Refresh rankings"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin text-emerald-400' : ''}`} />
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

      {leaderFlash && (
        <div className="animate-badge-pop flex items-center justify-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-2.5 text-sm font-semibold text-amber-200">
          <Sparkles className="h-4 w-4 text-amber-300" />
          <span>{leaderFlash}</span>
        </div>
      )}

      {/* Segmented Filter Bar */}
      <div className="glass-card animate-fade-in-up rounded-2xl p-3.5 space-y-3" style={{ animationDelay: '40ms' }}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-zinc-950 p-1 border border-white/[0.06]">
            {MODE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-all duration-150 ${
                  mode === tab.id
                    ? 'bg-emerald-500 text-zinc-950 shadow-sm font-semibold'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-zinc-950 p-1 border border-white/[0.06]">
            {CATEGORY_TABS.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-all duration-150 ${
                  category === cat.id
                    ? 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {mode === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-white/[0.06]">
            <Calendar className="h-4 w-4 text-zinc-400" />
            <span className="text-sm text-zinc-400">Range:</span>
            <input
              type="date"
              value={customStart}
              max={customEnd}
              onChange={(e) => setCustomStart(e.target.value)}
              className="rounded-lg border border-white/10 bg-zinc-950 px-3 py-1.5 text-sm text-white focus:border-white/30 focus:outline-none"
              aria-label="Start date"
            />
            <span className="text-sm text-zinc-500">to</span>
            <input
              type="date"
              value={customEnd}
              min={customStart}
              max={todayIst}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="rounded-lg border border-white/10 bg-zinc-950 px-3 py-1.5 text-sm text-white focus:border-white/30 focus:outline-none"
              aria-label="End date"
            />
          </div>
        )}

        {mode === 'daily' && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-2.5 border-t border-white/[0.06] text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" /> 100%+
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-sky-400" /> 75–99%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-400" /> 50–74%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-rose-500" /> &lt;50%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-zinc-500" /> No report
            </span>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-sm text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Leaderboard Rows */}
      {loading ? (
        <div className="glass-card flex flex-col items-center justify-center rounded-2xl py-16 text-zinc-400">
          <Loader2 className="h-6 w-6 animate-spin text-white" />
          <p className="mt-3 text-sm">Loading rankings...</p>
        </div>
      ) : entries.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center">
          <p className="font-display text-lg font-semibold text-white">No students in this view</p>
          <p className="mt-1 text-sm text-zinc-400">
            Try switching the category filter or date range.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {entries.map((entry, idx) => {
            const isDaily = mode === 'daily';
            const periodHours = Number(entry.period_hours) || 0;
            const dailyTarget = Number(entry.daily_target_hours ?? 0);
            const perf = isDaily ? getPerformanceTheme(periodHours, dailyTarget) : null;

            const isTop1 = entry.rank === 1;
            const isTop2 = entry.rank === 2;
            const isTop3 = entry.rank === 3;

            const rowClass = isTop1
              ? 'leaderboard-row-1'
              : isTop2
                ? 'leaderboard-row-2'
                : isTop3
                  ? 'leaderboard-row-3'
                  : 'glass-card glass-card-interactive';

            const rankColor = isTop1
              ? 'text-amber-300 border-amber-400/40 bg-amber-500/10'
              : isTop2
                ? 'text-zinc-200 border-zinc-300/35 bg-zinc-400/10'
                : isTop3
                  ? 'text-orange-300 border-orange-400/35 bg-orange-500/10'
                  : 'text-zinc-400 border-white/[0.08] bg-zinc-900';

            const isMe = profile?.id === entry.user_id;
            const openProfile = () => navigate(`/students/${entry.user_id}`);

            return (
              <div
                key={entry.user_id}
                onClick={openProfile}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openProfile();
                  }
                }}
                style={{ animationDelay: `${Math.min(idx * 40, 280)}ms` }}
                className={`animate-fade-in-up group cursor-pointer rounded-2xl border px-5 py-4 transition-all duration-200 ${rowClass} ${
                  isMe ? 'ring-1 ring-white/25' : ''
                }`}
              >
                <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
                  {/* Left: Rank + Identity + Badges */}
                  <div className="flex flex-wrap items-center gap-4 min-w-0 flex-1">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border font-mono-num text-sm font-bold ${rankColor}`}
                    >
                      #{entry.rank}
                    </div>

                    <div className="flex items-center gap-3.5 min-w-[200px]">
                      <Avatar
                        name={entry.full_name}
                        avatarUrl={entry.avatar_url}
                        color={entry.avatar_color}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-display text-base font-semibold text-white group-hover:text-zinc-200 transition-colors">
                            {entry.full_name}
                          </span>
                          {isMe && (
                            <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[11px] font-semibold text-zinc-200">
                              YOU
                            </span>
                          )}
                          {isDaily && entry.is_sick_today && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/30 bg-sky-500/10 px-2.5 py-0.5 text-xs font-medium text-sky-300">
                              <Thermometer className="h-3.5 w-3.5" />
                              Sick
                            </span>
                          )}
                        </div>
                        <p className="truncate text-sm text-zinc-400">
                          {entry.target_exam} · {formatPrepCategory(entry.prep_category)}
                        </p>
                      </div>
                    </div>

                    <div className="flex-1 min-w-[160px]">
                      <LeaderboardBadgeCollection
                        badges={entry.badges}
                        onOpenProfile={openProfile}
                      />
                    </div>
                  </div>

                  {/* Right: Streak + Hours */}
                  <div className="flex items-center justify-between gap-5 border-t border-white/[0.06] pt-3 lg:border-t-0 lg:pt-0 lg:justify-end shrink-0">
                    <div
                      className="flex items-center gap-1.5 rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-1.5 text-sm font-semibold text-amber-300"
                      title="Current study streak"
                    >
                      <Flame className="h-4 w-4 text-amber-400" />
                      <span className="font-mono-num">
                        {entry.current_streak} {entry.current_streak === 1 ? 'day' : 'days'}
                      </span>
                    </div>

                    {isDaily && perf ? (
                      <div className="min-w-[155px] text-right">
                        <div className="flex items-baseline justify-end gap-1.5">
                          <span className={`font-mono-num text-lg font-bold ${perf.textClass}`}>
                            {formatHours(periodHours)}
                          </span>
                          <span className="font-mono-num text-sm text-zinc-500">
                            / {formatHours(dailyTarget)} hrs
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center justify-end gap-2">
                          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-zinc-800">
                            <div
                              className={`h-full rounded-full transition-all duration-700 ease-out ${perf.barClass}`}
                              style={{ width: `${Math.min(100, entry.completion_pct ?? 0)}%` }}
                            />
                          </div>
                          <span className={`font-mono-num text-xs font-semibold ${perf.textClass}`}>
                            {entry.completion_pct ?? 0}%
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="min-w-[125px] text-right">
                        <span className="font-mono-num text-lg font-bold text-white">
                          {formatHours(periodHours)} hours
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
