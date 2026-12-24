import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Flame,
  Calendar,
  Loader2,
  PlusCircle,
  Sparkles,
  Thermometer,
  RefreshCw,
  Info,
  Share2,
  ChevronDown,
  ChevronUp,
  ArrowUpRight,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { supabase } from '../lib/supabase';
import {
  fetchDayStudyReportsForUser,
  fetchLeaderboard,
  fetchReactionsForDate,
  toggleStudyReaction,
} from '../lib/api';
import {
  formatHoursToHrMin,
  formatIstDateLabel,
  formatMinutesToHrMin,
  getMonthRangeIst,
  getTodayIst,
  getYearRangeIst,
  shiftIstDate,
} from '../lib/dateIst';
import { getPerformanceTheme } from '../lib/gamification';
import { Avatar } from '../components/Avatar';
import { LeaderboardBadgeCollection } from '../components/BadgeIcon';
import { WeeklyRecapModal } from '../components/WeeklyRecapModal';
import type {
  LeaderboardCategory,
  LeaderboardEntry,
  LeaderboardMode,
  ReactionType,
  StudyReaction,
  StudyReport,
} from '../types/database';

const MODE_TABS: { id: LeaderboardMode; label: string }[] = [
  { id: 'daily', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'weekly', label: 'Last 7 Days' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
  { id: 'custom', label: 'Custom' },
];

export function LeaderboardPage() {
  const { profile } = useAuth();
  const { pushToast } = useToast();
  const todayIst = getTodayIst();
  const yesterdayIst = shiftIstDate(todayIst, -1);
  const last7Start = shiftIstDate(todayIst, -6);

  const [mode, setMode] = useState<LeaderboardMode>('daily');
  const [category, setCategory] = useState<LeaderboardCategory>('all');
  const [rankBy, setRankBy] = useState<'hours' | 'pct'>('hours');
  const [customStart, setCustomStart] = useState(() => shiftIstDate(todayIst, -6));
  const [customEnd, setCustomEnd] = useState(todayIst);

  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [leaderFlash, setLeaderFlash] = useState<string | null>(null);
  const [showRankInfo, setShowRankInfo] = useState(false);

  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [dayReportsByUser, setDayReportsByUser] = useState<Record<string, StudyReport[]>>({});
  const [loadingDetailsFor, setLoadingDetailsFor] = useState<string | null>(null);
  const [reactions, setReactions] = useState<StudyReaction[]>([]);

  // Recap modal
  const [recapOpen, setRecapOpen] = useState(false);

  const prevLeaderIdRef = useRef<string | null>(null);

  const isSingleDayView = mode === 'daily' || mode === 'yesterday';
  const activeDayDate = mode === 'yesterday' ? yesterdayIst : todayIst;
  const avgDaysCount =
    mode === 'weekly'
      ? 7
      : mode === 'monthly'
        ? Math.max(1, Number(todayIst.slice(8, 10)) || 1)
        : null;

  const periodLabel = useMemo(() => {
    if (mode === 'daily') return `Today · ${formatIstDateLabel(todayIst)}`;
    if (mode === 'yesterday') return `Yesterday · ${formatIstDateLabel(yesterdayIst)}`;
    if (mode === 'weekly') {
      return `Last 7 Days · ${formatIstDateLabel(last7Start)} – ${formatIstDateLabel(todayIst)}`;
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
  }, [mode, todayIst, yesterdayIst, last7Start, customStart, customEnd]);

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
        const [data, reactionRows] = await Promise.all([
          fetchLeaderboard({
            mode,
            category,
            startDate: customStart,
            endDate: customEnd,
          }),
          mode === 'daily' || mode === 'yesterday'
            ? fetchReactionsForDate(mode === 'yesterday' ? yesterdayIst : todayIst)
            : Promise.resolve([] as StudyReaction[]),
        ]);

        const top = data.find((row) => row.rank === 1 && Number(row.period_hours) > 0);
        if (silent && top && prevLeaderIdRef.current && prevLeaderIdRef.current !== top.user_id) {
          setLeaderFlash(`${top.full_name} moved into #1!`);
          setTimeout(() => setLeaderFlash(null), 4000);
        }
        prevLeaderIdRef.current = top ? top.user_id : null;

        setEntries(data);
        setReactions(reactionRows);
        setDayReportsByUser({});
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load leaderboard.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [mode, category, customStart, customEnd, todayIst, yesterdayIst]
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

  const displayedEntries = useMemo(() => {
    if (!isSingleDayView || rankBy === 'hours') {
      return entries;
    }
    const sorted = [...entries].sort((a, b) => {
      const pctA = Number(a.completion_pct ?? 0);
      const pctB = Number(b.completion_pct ?? 0);
      if (pctB !== pctA) return pctB - pctA;
      const hrsDiff = Number(b.period_hours) - Number(a.period_hours);
      if (hrsDiff !== 0) return hrsDiff;
      if (b.current_streak !== a.current_streak) return b.current_streak - a.current_streak;
      return a.full_name.localeCompare(b.full_name);
    });
    return sorted.map((item, idx) => ({ ...item, rank: idx + 1 }));
  }, [entries, isSingleDayView, rankBy]);

  const reportedCount = useMemo(
    () => entries.filter((e) => Number(e.period_hours) > 0).length,
    [entries]
  );

  const handleToggleExpand = async (userId: string) => {
    if (expandedUserId === userId) {
      setExpandedUserId(null);
      return;
    }
    setExpandedUserId(userId);
    if (isSingleDayView && !dayReportsByUser[userId]) {
      setLoadingDetailsFor(userId);
      try {
        const list = await fetchDayStudyReportsForUser(userId, activeDayDate);
        setDayReportsByUser((prev) => ({ ...prev, [userId]: list }));
      } catch {
        // non-blocking
      } finally {
        setLoadingDetailsFor(null);
      }
    }
  };

  const handleReaction = async (targetUserId: string, type: ReactionType) => {
    if (!profile) return;
    const currentlyActive = reactions.some(
      (r) =>
        r.reactor_id === profile.id &&
        r.target_user_id === targetUserId &&
        r.reaction_type === type
    );

    if (currentlyActive) {
      setReactions((prev) =>
        prev.filter(
          (r) =>
            !(
              r.reactor_id === profile.id &&
              r.target_user_id === targetUserId &&
              r.reaction_type === type
            )
        )
      );
    } else {
      setReactions((prev) => [
        ...prev,
        {
          id: `temp-${Date.now()}`,
          reactor_id: profile.id,
          target_user_id: targetUserId,
          reaction_date: activeDayDate,
          reaction_type: type,
          created_at: new Date().toISOString(),
        },
      ]);
    }

    try {
      await toggleStudyReaction({
        reactorId: profile.id,
        targetUserId,
        reactionDate: activeDayDate,
        reactionType: type,
        currentlyActive,
      });
    } catch (err) {
      pushToast({
        title: 'Reaction not saved',
        message: err instanceof Error ? err.message : 'Run migration 005 in Supabase SQL Editor.',
        variant: 'error',
      });
      loadLeaderboard(true);
    }
  };

  const recapTitle = useMemo(() => {
    if (mode === 'daily') return 'Daily Recap';
    if (mode === 'yesterday') return 'Yesterday Recap';
    if (mode === 'weekly') return 'Last 7 Days Recap';
    if (mode === 'monthly') return 'Monthly Recap';
    if (mode === 'yearly') return 'Yearly Recap';
    return 'Custom Recap';
  }, [mode]);

  const topThree = displayedEntries.slice(0, 3);
  const restEntries = displayedEntries.slice(3);

  const renderExpandedDrawer = (entry: LeaderboardEntry) => {
    const userReports = dayReportsByUser[entry.user_id] ?? [];
    const fireCount = reactions.filter(
      (r) => r.target_user_id === entry.user_id && r.reaction_type === 'fire'
    ).length;
    const clapCount = reactions.filter(
      (r) => r.target_user_id === entry.user_id && r.reaction_type === 'clap'
    ).length;
    const myFire = reactions.some(
      (r) =>
        r.reactor_id === profile?.id &&
        r.target_user_id === entry.user_id &&
        r.reaction_type === 'fire'
    );
    const myClap = reactions.some(
      (r) =>
        r.reactor_id === profile?.id &&
        r.target_user_id === entry.user_id &&
        r.reaction_type === 'clap'
    );

    return (
      <div className="mt-3 pt-3 border-t border-white/[0.08] space-y-3 text-xs">
        {isSingleDayView && entry.day_achievements && entry.day_achievements.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {entry.day_achievements.map((ach, i) => (
              <span
                key={i}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-200 max-w-full truncate"
              >
                <Sparkles className="h-3 w-3 shrink-0 text-emerald-400" />
                <span className="truncate">{ach}</span>
              </span>
            ))}
          </div>
        )}

        {isSingleDayView && (
          <div>
            <p className="font-semibold text-slate-300 mb-1.5">
              Logged Sessions ({formatIstDateLabel(activeDayDate)})
            </p>
            {loadingDetailsFor === entry.user_id ? (
              <div className="flex items-center gap-2 text-slate-400 py-1">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading sessions...
              </div>
            ) : userReports.length === 0 ? (
              <p className="text-slate-500">No sessions logged for this date.</p>
            ) : (
              <div className="space-y-1.5">
                {userReports.map((rep) => (
                  <div
                    key={rep.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-[#0A0D14]/80 px-2.5 py-1.5"
                  >
                    <span className="text-slate-200 truncate">{rep.subject}</span>
                    <span className="font-mono-num text-emerald-300 shrink-0">
                      {formatMinutesToHrMin(rep.duration_minutes)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          {isSingleDayView ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleReaction(entry.user_id, 'fire');
                }}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  myFire
                    ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                    : 'border-white/10 bg-[#0A0D14] text-slate-300 hover:border-white/25'
                }`}
              >
                <span>🔥</span>
                <span className="font-mono-num">{fireCount}</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleReaction(entry.user_id, 'clap');
                }}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  myClap
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/10 bg-[#0A0D14] text-slate-300 hover:border-white/25'
                }`}
              >
                <span>👏</span>
                <span className="font-mono-num">{clapCount}</span>
              </button>
            </div>
          ) : (
            <span className="text-slate-500">
              All-time: {formatHoursToHrMin(Number(entry.total_study_hours))} · {entry.sparks_balance.toLocaleString('en-US')} SPARKS
            </span>
          )}

          <Link
            to={`/students/${entry.user_id}`}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 font-semibold text-blue-400 hover:text-blue-300"
          >
            <span>View Full Profile</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="animate-fade-in-up flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 relative">
            <h1 className="font-display text-xl sm:text-3xl font-bold text-white truncate">
              Leaderboard
            </h1>
            <button
              type="button"
              onClick={() => setShowRankInfo((v) => !v)}
              onMouseEnter={() => setShowRankInfo(true)}
              onMouseLeave={() => setShowRankInfo(false)}
              className="rounded-full p-1 text-slate-400 hover:bg-white/[0.06] hover:text-white transition-colors"
              aria-label="How ranks and tie-breakers work"
            >
              <Info className="h-4 w-4" />
            </button>
            {showRankInfo && (
              <div className="absolute left-0 top-full z-20 mt-2 w-72 rounded-xl border border-white/10 bg-[#121722] p-3.5 text-xs text-slate-300 shadow-2xl">
                <p className="font-semibold text-white">Ranking &amp; Tie-Breakers</p>
                <p className="mt-1 leading-relaxed text-slate-400">
                  Ranked by study hours (or % of daily target when toggled). Ties break by: 1) Current streak, 2) All-time hours, 3) Alphabetical order.
                </p>
              </div>
            )}
          </div>
          <p className="text-[11px] sm:text-sm text-slate-400 truncate">
            {periodLabel} <span className="hidden sm:inline text-slate-500">· Resets 3:00 AM IST</span>
          </p>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="hidden md:block rounded-xl border border-white/[0.08] bg-[#121722] px-3 py-2 text-sm">
            <span className="font-mono-num font-semibold text-emerald-300">
              {reportedCount}/{entries.length}
            </span>
            <span className="text-slate-400"> {isSingleDayView ? 'reported' : 'active'}</span>
          </div>
          <button
            type="button"
            onClick={() => setRecapOpen(true)}
            disabled={loading || displayedEntries.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#121722] px-2.5 py-2 sm:px-3 sm:py-2.5 text-xs font-semibold text-slate-200 hover:bg-[#181F2E] disabled:opacity-50 transition-colors"
            title={`Shareable ${recapTitle} Card`}
          >
            <Share2 className="h-3.5 w-3.5 text-blue-400" />
            <span className="hidden sm:inline">Recap</span>
          </button>
          <button
            type="button"
            onClick={() => loadLeaderboard(true)}
            disabled={refreshing}
            className="rounded-xl border border-white/[0.08] bg-[#121722] p-2 sm:p-2.5 text-slate-300 hover:bg-[#181F2E] hover:text-white transition-colors"
            title="Refresh rankings"
            aria-label="Refresh rankings"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin text-blue-400' : ''}`} />
          </button>
          <Link
            to="/reports"
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-500 px-3 py-2 sm:px-4 sm:py-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-blue-500/20 hover:bg-blue-400 transition-all active:scale-[0.98]"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Log</span>
            <span className="hidden sm:inline">Study</span>
          </Link>
        </div>
      </div>

      {leaderFlash && (
        <div className="animate-badge-pop flex items-center justify-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-2 text-xs sm:text-sm font-semibold text-amber-200">
          <Sparkles className="h-4 w-4 text-amber-300" />
          <span>{leaderFlash}</span>
        </div>
      )}

      {/* Filter Strip */}
      <div className="glass-card animate-fade-in-up rounded-xl sm:rounded-2xl p-2 sm:p-3 space-y-2" style={{ animationDelay: '40ms' }}>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1 rounded-lg sm:rounded-xl bg-[#0A0D14] p-1 border border-white/[0.06]">
            {MODE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={`shrink-0 whitespace-nowrap rounded-md sm:rounded-lg px-2.5 py-1 sm:px-3 sm:py-1.5 text-xs sm:text-sm font-medium transition-all duration-150 ${
                  mode === tab.id
                    ? 'bg-blue-500 text-white shadow-sm font-semibold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {isSingleDayView && (
              <div className="inline-flex rounded-lg bg-[#0A0D14] p-0.5 border border-white/[0.06] text-xs">
                <button
                  type="button"
                  onClick={() => setRankBy('hours')}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    rankBy === 'hours' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Total Hours
                </button>
                <button
                  type="button"
                  onClick={() => setRankBy('pct')}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    rankBy === 'pct' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  % of Target
                </button>
              </div>
            )}

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as LeaderboardCategory)}
              aria-label="Filter by preparation category"
              className="rounded-lg sm:rounded-xl border border-white/[0.08] bg-[#0A0D14] px-2.5 py-1.5 sm:px-3.5 sm:py-2 text-xs sm:text-sm font-medium text-slate-200 focus:border-blue-500/50 focus:outline-none"
            >
              <option value="all">All Students</option>
              <option value="full_time">Full-time Preparation</option>
              <option value="job_prep">Job + Preparation</option>
            </select>
          </div>
        </div>

        {mode === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.06]">
            <Calendar className="h-4 w-4 text-slate-400" />
            <input
              type="date"
              value={customStart}
              max={customEnd}
              onChange={(e) => setCustomStart(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#0A0D14] px-2.5 py-1 text-xs sm:text-sm text-white focus:border-blue-500 focus:outline-none"
              aria-label="Start date"
            />
            <span className="text-xs text-slate-500">to</span>
            <input
              type="date"
              value={customEnd}
              min={customStart}
              max={todayIst}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#0A0D14] px-2.5 py-1 text-xs sm:text-sm text-white focus:border-blue-500 focus:outline-none"
              aria-label="End date"
            />
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs sm:text-sm text-rose-200">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="glass-card flex flex-col items-center justify-center rounded-2xl py-12 text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin text-blue-400" />
          <p className="mt-2 text-sm">Loading rankings...</p>
        </div>
      ) : displayedEntries.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center">
          <p className="font-display text-base font-semibold text-white">No students in this view</p>
          <p className="mt-1 text-xs sm:text-sm text-slate-400">
            Try switching the category filter or date range.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* TOP 3 PODIUM SPOTLIGHT GRID (3 cards on desktop, compact on mobile) */}
          <div className="grid grid-cols-1 gap-2 sm:gap-3.5 lg:grid-cols-3">
            {topThree.map((entry, idx) => {
              const periodHours = Number(entry.period_hours) || 0;
              const dailyTarget = Number(entry.daily_target_hours ?? 0);
              const perf = isSingleDayView ? getPerformanceTheme(periodHours, dailyTarget) : null;
              const isMe = profile?.id === entry.user_id;
              const isExpanded = expandedUserId === entry.user_id;
              const isMissedYesterday = mode === 'yesterday' && periodHours <= 0 && !entry.is_sick_today;

              const rowClass =
                entry.rank === 1
                  ? 'leaderboard-row-1'
                  : entry.rank === 2
                    ? 'leaderboard-row-2'
                    : 'leaderboard-row-3';

              const rankBadge =
                entry.rank === 1
                  ? 'text-amber-300 border-amber-400/40 bg-amber-500/15'
                  : entry.rank === 2
                    ? 'text-slate-200 border-slate-300/35 bg-slate-400/15'
                    : 'text-orange-300 border-orange-400/35 bg-orange-500/15';

              return (
                <div
                  key={entry.user_id}
                  style={{ animationDelay: `${idx * 45}ms` }}
                  className={`animate-fade-in-up rounded-xl sm:rounded-2xl border p-3 sm:p-4 transition-all duration-200 ${rowClass} ${
                    isMe ? 'ring-1 ring-blue-400/40' : ''
                  }`}
                >
                  <div
                    onClick={() => handleToggleExpand(entry.user_id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleToggleExpand(entry.user_id);
                      }
                    }}
                    className="cursor-pointer flex items-center justify-between gap-2.5 lg:flex-col lg:items-stretch lg:gap-3"
                  >
                    {/* Top row inside podium card */}
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div
                        className={`flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg border font-mono-num text-xs font-bold ${rankBadge}`}
                      >
                        #{entry.rank}
                      </div>

                      <Link
                        to={`/students/${entry.user_id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="shrink-0"
                      >
                        <Avatar
                          name={entry.full_name}
                          avatarUrl={entry.avatar_url}
                          color={entry.avatar_color}
                          size="sm"
                          className="lg:h-10 lg:w-10"
                        />
                      </Link>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-display text-sm sm:text-base font-bold text-white">
                            {entry.full_name}
                          </span>
                          {entry.equipped_flair && (
                            <span className="shrink-0 rounded-full border border-violet-400/30 bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-violet-200">
                              {entry.equipped_flair}
                            </span>
                          )}
                          {isMe && (
                            <span className="shrink-0 rounded bg-blue-500/20 px-1 py-0.5 text-[10px] font-semibold text-blue-200">
                              YOU
                            </span>
                          )}
                          {isSingleDayView && entry.is_sick_today && (
                            <Thermometer className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                          )}
                          {isMissedYesterday && (
                            <span
                              className="h-2 w-2 shrink-0 rounded-full bg-rose-400/90"
                              title="No report submitted yesterday"
                            />
                          )}
                        </div>
                        <p className="truncate text-[11px] sm:text-xs text-slate-400">
                          {entry.target_exam} ·{' '}
                          <span className="text-amber-300 font-mono-num">🔥 {entry.current_streak}d</span>
                        </p>
                      </div>
                    </div>

                    {/* Metrics row inside podium card */}
                    <div className="flex items-center justify-end lg:justify-between gap-2 shrink-0">
                      <div className="hidden lg:block min-w-0">
                        <LeaderboardBadgeCollection
                          badges={entry.badges}
                          onOpenProfile={() => handleToggleExpand(entry.user_id)}
                          compactLimit={4}
                        />
                      </div>

                      {isSingleDayView && perf ? (
                        <div className="text-right min-w-[74px]">
                          <div className="flex items-baseline justify-end gap-1">
                            <span className={`font-mono-num text-sm sm:text-lg font-bold ${perf.textClass}`}>
                              {formatHoursToHrMin(periodHours)}
                            </span>
                            <span className="font-mono-num text-xs sm:text-sm font-medium text-slate-300">
                              / {formatHoursToHrMin(dailyTarget)}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center justify-end gap-1.5">
                            <div className="h-1.5 w-14 overflow-hidden rounded-full bg-white/10">
                              <div
                                className={`h-full rounded-full transition-all duration-700 ${perf.barClass}`}
                                style={{ width: `${Math.min(100, entry.completion_pct ?? 0)}%` }}
                              />
                            </div>
                            {isMissedYesterday ? (
                              <span className="text-[11px] font-medium text-rose-400/90">
                                No report
                              </span>
                            ) : (
                              <span className={`font-mono-num text-[11px] font-semibold ${perf.textClass}`}>
                                {entry.completion_pct ?? 0}%
                              </span>
                            )}
                          </div>
                        </div>
                      ) : avgDaysCount ? (
                        <div className="inline-flex shrink-0 whitespace-nowrap items-center gap-2 rounded-lg border border-white/10 bg-[#0A0D14]/60 px-2.5 py-1 font-mono-num">
                          <span className="text-xs sm:text-sm font-bold text-white">
                            {formatHoursToHrMin(periodHours)}
                          </span>
                          <span className="text-slate-600">|</span>
                          <span className="text-xs sm:text-sm font-semibold text-emerald-300">
                            {formatHoursToHrMin(periodHours / avgDaysCount)}/d
                          </span>
                        </div>
                      ) : (
                        <div className="text-right">
                          <span className="font-mono-num text-sm sm:text-lg font-bold text-white">
                            {formatHoursToHrMin(periodHours)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {isExpanded && renderExpandedDrawer(entry)}
                </div>
              );
            })}
          </div>

          {/* RANKS #4+ CLEAN TABLE LIST */}
          {restEntries.length > 0 && (
            <div className="glass-card rounded-2xl divide-y divide-white/[0.06] overflow-hidden">
              {restEntries.map((entry) => {
                const periodHours = Number(entry.period_hours) || 0;
                const dailyTarget = Number(entry.daily_target_hours ?? 0);
                const perf = isSingleDayView ? getPerformanceTheme(periodHours, dailyTarget) : null;
                const isMe = profile?.id === entry.user_id;
                const isExpanded = expandedUserId === entry.user_id;
                const isMissedYesterday = mode === 'yesterday' && periodHours <= 0 && !entry.is_sick_today;

                return (
                  <div
                    key={entry.user_id}
                    className={`px-3.5 py-2.5 sm:px-5 sm:py-3 transition-colors hover:bg-white/[0.03] ${
                      isMe ? 'bg-blue-500/[0.06]' : ''
                    }`}
                  >
                    <div
                      onClick={() => handleToggleExpand(entry.user_id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleToggleExpand(entry.user_id);
                        }
                      }}
                      className="cursor-pointer flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className="w-7 text-center font-mono-num text-xs sm:text-sm font-bold text-slate-400 shrink-0">
                          #{entry.rank}
                        </span>
                        <Avatar
                          name={entry.full_name}
                          avatarUrl={entry.avatar_url}
                          color={entry.avatar_color}
                          frame={entry.equipped_frame}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1 sm:flex-initial sm:min-w-[170px]">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-display text-sm sm:text-base font-semibold text-white">
                              {entry.full_name}
                            </span>
                            {entry.equipped_flair && (
                              <span className="hidden sm:inline-block shrink-0 rounded-full border border-violet-400/30 bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-violet-200">
                                {entry.equipped_flair}
                              </span>
                            )}
                            {isMe && (
                              <span className="shrink-0 rounded bg-blue-500/20 px-1 py-0.5 text-[10px] font-semibold text-blue-200">
                                YOU
                              </span>
                            )}
                            {isSingleDayView && entry.is_sick_today && (
                              <Thermometer className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                            )}
                            {isMissedYesterday && (
                              <span
                                className="h-2 w-2 shrink-0 rounded-full bg-rose-400/90"
                                title="No report submitted yesterday"
                              />
                            )}
                          </div>
                          <p className="truncate text-[11px] sm:text-xs text-slate-400">
                            {entry.target_exam}
                          </p>
                        </div>

                        <div className="hidden lg:block flex-1">
                          <LeaderboardBadgeCollection
                            badges={entry.badges}
                            onOpenProfile={() => handleToggleExpand(entry.user_id)}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-3 sm:gap-5 shrink-0">
                        <span className="hidden sm:inline-flex items-center gap-1 font-mono-num text-xs font-semibold text-amber-300">
                          <Flame className="h-3.5 w-3.5 text-amber-400" />
                          {entry.current_streak}d
                        </span>

                        {isSingleDayView && perf ? (
                          <div className="text-right min-w-[74px] sm:min-w-[130px]">
                            <span className={`font-mono-num text-sm sm:text-base font-bold ${perf.textClass}`}>
                              {formatHoursToHrMin(periodHours)}
                            </span>
                            <span className="font-mono-num text-xs sm:text-sm font-medium text-slate-300">
                              {' '}/ {formatHoursToHrMin(dailyTarget)}
                            </span>
                            {isMissedYesterday ? (
                              <span className="ml-1.5 text-[11px] font-medium text-rose-400/90">
                                No report
                              </span>
                            ) : (
                              <span className={`ml-1.5 hidden sm:inline font-mono-num text-xs ${perf.textClass}`}>
                                ({entry.completion_pct ?? 0}%)
                              </span>
                            )}
                          </div>
                        ) : avgDaysCount ? (
                          <div className="inline-flex shrink-0 whitespace-nowrap items-center gap-2 rounded-lg border border-white/10 bg-[#0A0D14]/60 px-2.5 py-1 font-mono-num">
                            <span className="text-xs sm:text-sm font-bold text-white">
                              {formatHoursToHrMin(periodHours)}
                            </span>
                            <span className="text-slate-600">|</span>
                            <span className="text-xs sm:text-sm font-semibold text-emerald-300">
                              {formatHoursToHrMin(periodHours / avgDaysCount)}/d
                            </span>
                          </div>
                        ) : (
                          <span className="font-mono-num text-sm sm:text-base font-bold text-white min-w-[70px] text-right">
                            {formatHoursToHrMin(periodHours)}
                          </span>
                        )}

                        <span className="text-slate-500">
                          {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </span>
                      </div>
                    </div>

                    {isExpanded && renderExpandedDrawer(entry)}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {isSingleDayView && displayedEntries.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-1 text-[11px] sm:text-xs text-slate-500">
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> 100%+
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-sky-400" /> 75–99%
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" /> 50–74%
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-500" /> &lt;50%
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-slate-500" /> None
          </span>
        </div>
      )}

      <WeeklyRecapModal
        open={recapOpen}
        onClose={() => setRecapOpen(false)}
        title={recapTitle}
        periodLabel={periodLabel}
        mode={mode}
        entries={displayedEntries}
        fileSlug={`${mode}-${todayIst}`}
      />
    </div>
  );
}
