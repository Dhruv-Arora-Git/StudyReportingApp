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
          <h1 className="font-display text-3xl font-bold text-zinc-900">SPARKS &amp; Achievements</h1>
          <p className="mt-1 text-sm text-zinc-600">
            SPARKS reward consistency and accountability, separate from academic study-hour rankings.
          </p>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3">
          <Sparkles className="h-6 w-6 text-amber-500" />
          <div>
            <p className="text-xs uppercase tracking-wider text-amber-800/80">Your Balance</p>
            <p className="font-mono-num text-2xl font-bold text-zinc-900">
              {formatSparks(profile.sparks_balance)}
            </p>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {errorMsg}
        </div>
      )}

      {/* Reward Rules Reference */}
      {settings && (
        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-700">
            <Info className="h-4 w-4 text-indigo-600" />
            <span>Current SPARKS Rules (Configured by Admin)</span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7 text-xs">
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-2.5">
              <p className="text-zinc-500">Per Study Hour</p>
              <p className="mt-1 font-mono-num font-bold text-emerald-700">+{settings.sparks_per_hour}</p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-2.5">
              <p className="text-zinc-500">Daily Report</p>
              <p className="mt-1 font-mono-num font-bold text-emerald-700">+{settings.sparks_per_report}</p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-2.5">
              <p className="text-zinc-500">Target Bonus</p>
              <p className="mt-1 font-mono-num font-bold text-emerald-700">+{settings.sparks_daily_target_bonus}</p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-2.5">
              <p className="text-zinc-500">7-Day Streak</p>
              <p className="mt-1 font-mono-num font-bold text-amber-700">+{settings.sparks_streak_7}</p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-2.5">
              <p className="text-zinc-500">15-Day Streak</p>
              <p className="mt-1 font-mono-num font-bold text-amber-700">+{settings.sparks_streak_15}</p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-2.5">
              <p className="text-zinc-500">30-Day Streak</p>
              <p className="mt-1 font-mono-num font-bold text-amber-700">+{settings.sparks_streak_30}</p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-2.5">
              <p className="text-zinc-500">Missed Report</p>
              <p className="mt-1 font-mono-num font-bold text-rose-600">-{settings.sparks_missed_penalty}</p>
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
                <Award className="h-5 w-5 text-indigo-600" />
                <h2 className="font-display text-lg font-semibold text-zinc-900">Achievement Gallery</h2>
              </div>
              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 font-mono-num text-xs font-semibold text-indigo-700">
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
                        ? 'border-indigo-200 bg-indigo-50/40 shadow-2xs'
                        : 'border-stone-200 bg-stone-50/70'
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
                        <p className="truncate font-display text-xs font-bold tracking-wide text-zinc-900">
                          {ach.name}
                        </p>
                        {unlocked ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        ) : (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                        )}
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-zinc-600">
                        {ach.description}
                      </p>
                      {!unlocked && progressCurrent !== null && (
                        <div className="mt-2">
                          <div className="flex items-center justify-between text-[10px] font-mono-num text-zinc-600">
                            <span>
                              {progressUnit === 'hrs' ? formatHours(progressCurrent) : progressCurrent} /{' '}
                              {ach.threshold} {progressUnit}
                            </span>
                            <span>{progressPct}%</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-stone-200">
                            <div
                              className="h-full rounded-full bg-indigo-600 transition-all duration-500"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </div>
                      )}
                      <p className="mt-1.5 text-[10px] font-medium text-zinc-500">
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
              <History className="h-5 w-5 text-indigo-600" />
              <h2 className="font-display text-lg font-semibold text-zinc-900">SPARKS History</h2>
            </div>
            <p className="mt-1 text-xs text-zinc-500">Complete audit ledger of rewards &amp; deductions</p>

            {transactions.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-stone-300 p-6 text-center text-xs text-zinc-500">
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
                          ? 'border-stone-200 bg-stone-100 opacity-60'
                          : 'border-stone-200 bg-stone-50/70'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className={`text-xs font-medium text-zinc-900 ${tx.is_reversed ? 'line-through' : ''}`}>
                            {cleanDesc}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-zinc-500">
                            <span>{formatIstTimestampLabel(tx.created_at)}</span>
                            <span className="rounded bg-white border border-stone-200 px-1.5 py-0.5 uppercase tracking-wider text-zinc-600">
                              {tx.transaction_type.replace(/_/g, ' ')}
                            </span>
                            {tx.is_reversed && (
                              <span className="text-amber-700 font-semibold">Reversed</span>
                            )}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 font-mono-num text-xs font-bold ${
                            isPositive ? 'text-emerald-700' : 'text-rose-600'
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
