import { useCallback, useEffect, useState } from 'react';
import { Sparkles, Award, Lock, CheckCircle2, Loader2, History, Info } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchAchievementsCatalog,
  fetchAppSettings,
  fetchMySparksTransactions,
  fetchUserEarnedBadges,
} from '../lib/api';
import {
  formatEmbeddedDates,
  formatIstDateLabel,
  formatIstTimestampLabel,
  formatHours,
} from '../lib/dateIst';
import { formatSparks } from '../lib/gamification';
import { BadgeGlyph } from '../components/BadgeIcon';
import type { Achievement, AppSettings, EarnedBadge, SparksTransaction } from '../types/database';

export function SparksAndBadgesPage() {
  const { profile } = useAuth();
  const [transactions, setTransactions] = useState<SparksTransaction[]>([]);
  const [catalog, setCatalog] = useState<Achievement[]>([]);
  const [earned, setEarned] = useState<EarnedBadge[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [txData, catData, earnedData, appSet] = await Promise.all([
        fetchMySparksTransactions(profile.id, 120),
        fetchAchievementsCatalog(),
        fetchUserEarnedBadges(profile.id),
        fetchAppSettings(),
      ]);
      setTransactions(txData);
      setCatalog(catData);
      setEarned(earnedData);
      setSettings(appSet);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load SPARKS & badges.');
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!profile) return null;

  const earnedMap = new Map(earned.map((b) => [b.id, b]));
  const activeCatalog = catalog.filter((a) => a.is_active);
  const earnedCount = activeCatalog.filter((a) => earnedMap.has(a.id)).length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="glass-card animate-fade-in-up flex flex-col gap-4 rounded-2xl p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">SPARKS &amp; Achievements</h1>
          <p className="mt-1 text-sm text-zinc-400">
            SPARKS reward consistency and accountability, separate from academic study-hour rankings.
          </p>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-5 py-3">
          <Sparkles className="h-6 w-6 text-emerald-400" />
          <div>
            <p className="text-xs uppercase tracking-wider text-emerald-200/80">Your Balance</p>
            <p className="font-mono-num text-2xl font-bold text-white">
              {formatSparks(profile.sparks_balance)}
            </p>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-sm text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Reward Rules Reference */}
      {settings && (
        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <Info className="h-4 w-4 text-violet-400" />
            <span>Current SPARKS Rules (Configured by Admin)</span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7 text-xs">
            <div className="rounded-xl border border-slate-800 bg-[#070B14]/70 p-2.5">
              <p className="text-slate-400">Per Study Hour</p>
              <p className="mt-1 font-mono-num font-bold text-emerald-300">+{settings.sparks_per_hour}</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#070B14]/70 p-2.5">
              <p className="text-slate-400">Daily Report</p>
              <p className="mt-1 font-mono-num font-bold text-emerald-300">+{settings.sparks_per_report}</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#070B14]/70 p-2.5">
              <p className="text-slate-400">Target Bonus</p>
              <p className="mt-1 font-mono-num font-bold text-emerald-300">+{settings.sparks_daily_target_bonus}</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#070B14]/70 p-2.5">
              <p className="text-slate-400">7-Day Streak</p>
              <p className="mt-1 font-mono-num font-bold text-amber-300">+{settings.sparks_streak_7}</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#070B14]/70 p-2.5">
              <p className="text-slate-400">15-Day Streak</p>
              <p className="mt-1 font-mono-num font-bold text-amber-300">+{settings.sparks_streak_15}</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#070B14]/70 p-2.5">
              <p className="text-slate-400">30-Day Streak</p>
              <p className="mt-1 font-mono-num font-bold text-amber-300">+{settings.sparks_streak_30}</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#070B14]/70 p-2.5">
              <p className="text-slate-400">Missed Report</p>
              <p className="mt-1 font-mono-num font-bold text-rose-400">-{settings.sparks_missed_penalty}</p>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          {/* Private Achievement Gallery (Unlocked + Grayscale Locked) */}
          <div className="glass-card rounded-2xl p-6 lg:col-span-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-violet-400" />
                <h2 className="font-display text-lg font-semibold text-white">Achievement Gallery</h2>
              </div>
              <span className="rounded-full border border-violet-500/30 bg-violet-500/15 px-2.5 py-0.5 font-mono-num text-xs font-semibold text-violet-200">
                {earnedCount} / {activeCatalog.length} Unlocked
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {activeCatalog.map((ach) => {
                const unlocked = earnedMap.get(ach.id);
                let progressCurrent: number | null = null;
                let progressUnit = '';
                if (!unlocked && ach.threshold > 1) {
                  if (ach.category === 'hours') {
                    progressCurrent = Math.min(ach.threshold, Number(profile.total_study_hours));
                    progressUnit = 'hrs';
                  } else if (ach.category === 'streak') {
                    progressCurrent = Math.min(
                      ach.threshold,
                      Math.max(profile.current_streak, profile.longest_streak)
                    );
                    progressUnit = 'days';
                  }
                }
                const progressPct =
                  progressCurrent !== null && ach.threshold > 0
                    ? Math.min(100, Math.round((progressCurrent / ach.threshold) * 100))
                    : 0;

                return (
                  <div
                    key={ach.id}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 transition-all ${
                      unlocked
                        ? 'border-violet-500/35 bg-[#121933]/80 shadow-sm'
                        : 'border-slate-800/80 bg-[#070B14]/50 opacity-85'
                    }`}
                  >
                    <BadgeGlyph
                      iconKey={ach.icon_key}
                      category={ach.category}
                      locked={!unlocked}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate font-display text-xs font-bold tracking-wide text-white">
                          {ach.name}
                        </p>
                        {unlocked ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                        )}
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                        {ach.description}
                      </p>
                      {!unlocked && progressCurrent !== null && (
                        <div className="mt-2">
                          <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-400">
                            <span>
                              {progressUnit === 'hrs' ? formatHours(progressCurrent) : progressCurrent} /{' '}
                              {ach.threshold} {progressUnit}
                            </span>
                            <span>{progressPct}%</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                            <div
                              className="h-full rounded-full bg-emerald-400/80 transition-all duration-500"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </div>
                      )}
                      <p className="mt-1.5 text-[10px] font-medium text-slate-500">
                        {unlocked
                          ? `Earned on ${formatIstDateLabel(unlocked.earned_date)}`
                          : 'Locked — keep studying to unlock'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* SPARKS Transaction Ledger */}
          <div className="glass-card rounded-2xl p-6 lg:col-span-2">
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-cyan-400" />
              <h2 className="font-display text-lg font-semibold text-white">SPARKS History</h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">Complete audit ledger of rewards &amp; deductions</p>

            {transactions.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
                No SPARKS transactions yet. Submit your first study report!
              </div>
            ) : (
              <div className="mt-4 space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
                {transactions.map((tx) => {
                  const isPositive = tx.amount >= 0;
                  const cleanDesc = formatEmbeddedDates(
                    tx.description.replace(/\s*\([+-]?\d+\s*SPARKS\)/gi, '')
                  );
                  return (
                    <div
                      key={tx.id}
                      className={`rounded-xl border p-3 ${
                        tx.is_reversed
                          ? 'border-slate-800 bg-slate-900/40 opacity-60'
                          : 'border-slate-800/90 bg-[#070B14]/70'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className={`text-xs font-medium text-slate-200 ${tx.is_reversed ? 'line-through' : ''}`}>
                            {cleanDesc}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-slate-500">
                            <span>{formatIstTimestampLabel(tx.created_at)}</span>
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 uppercase tracking-wider text-slate-400">
                              {tx.transaction_type.replace(/_/g, ' ')}
                            </span>
                            {tx.is_reversed && (
                              <span className="text-amber-400">Reversed</span>
                            )}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 font-mono-num text-xs font-bold ${
                            isPositive ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {isPositive ? `+${tx.amount}` : tx.amount}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
