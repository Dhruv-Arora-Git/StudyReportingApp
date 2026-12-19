import { useCallback, useEffect, useState } from 'react';
import { Sparkles, Award, Lock, CheckCircle2, Loader2, History, Info, ShoppingBag, Gift } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchAchievementsCatalog,
  fetchAppSettings,
  fetchMyInventory,
  fetchMyPerkUsages,
  fetchMySparksTransactions,
  fetchPersonalRewards,
  fetchShopItems,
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
import { SparksShopSection } from '../components/SparksShopSection';
import type {
  Achievement,
  AppSettings,
  EarnedBadge,
  PerkUsage,
  PersonalReward,
  ShopItem,
  SparksTransaction,
  UserInventoryItem,
} from '../types/database';

export function SparksAndBadgesPage() {
  const { profile, refreshProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<'overview' | 'shop' | 'treats'>('overview');
  const [transactions, setTransactions] = useState<SparksTransaction[]>([]);
  const [catalog, setCatalog] = useState<Achievement[]>([]);
  const [earned, setEarned] = useState<EarnedBadge[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [shopItems, setShopItems] = useState<ShopItem[]>([]);
  const [inventory, setInventory] = useState<UserInventoryItem[]>([]);
  const [perkUsages, setPerkUsages] = useState<PerkUsage[]>([]);
  const [personalRewards, setPersonalRewards] = useState<PersonalReward[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [txData, catData, earnedData, appSet, shopData, invData, usageData, treatsData] =
        await Promise.all([
          fetchMySparksTransactions(profile.id, 120),
          fetchAchievementsCatalog(),
          fetchUserEarnedBadges(profile.id),
          fetchAppSettings(),
          fetchShopItems().catch(() => [] as ShopItem[]),
          fetchMyInventory(profile.id).catch(() => [] as UserInventoryItem[]),
          fetchMyPerkUsages(profile.id).catch(() => [] as PerkUsage[]),
          fetchPersonalRewards(profile.id).catch(() => [] as PersonalReward[]),
        ]);
      setTransactions(txData);
      setCatalog(catData);
      setEarned(earnedData);
      setSettings(appSet);
      setShopItems(shopData);
      setInventory(invData);
      setPerkUsages(usageData);
      setPersonalRewards(treatsData);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load SPARKS & badges.');
    } finally {
      setLoading(false);
    }
  }, [profile]);

  const handleRefreshAll = useCallback(async () => {
    await Promise.all([refreshProfile(), loadData()]);
  }, [refreshProfile, loadData]);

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
          <p className="mt-1 text-sm text-slate-400">
            SPARKS reward consistency and accountability, separate from academic study-hour rankings.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
            <Sparkles className="h-5 w-5 text-amber-500" />
            <div>
              <p className="text-[10px] uppercase tracking-wider text-amber-200/80">Your Balance</p>
              <p className="font-mono-num text-xl font-bold text-white">
                {formatSparks(profile.sparks_balance)}
              </p>
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#0A0D14]/70 px-4 py-3">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Lifetime Earned</p>
            <p className="font-mono-num text-xl font-bold text-emerald-300">
              {formatSparks(profile.lifetime_sparks ?? profile.sparks_balance)}
            </p>
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-white/10 bg-[#121722] p-1">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'overview'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
              : 'text-slate-400 hover:text-white border border-transparent'
          }`}
        >
          <Award className="h-3.5 w-3.5" />
          <span>Achievements &amp; History</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('shop')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'shop'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
              : 'text-slate-400 hover:text-white border border-transparent'
          }`}
        >
          <ShoppingBag className="h-3.5 w-3.5" />
          <span>Shop &amp; Perks</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('treats')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'treats'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
              : 'text-slate-400 hover:text-white border border-transparent'
          }`}
        >
          <Gift className="h-3.5 w-3.5" />
          <span>My Treats</span>
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-sm text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Reward Rules Reference */}
      {activeTab === 'overview' && settings && (
        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <Info className="h-4 w-4 text-blue-400" />
            <span>Current SPARKS Rules (Configured by Admin)</span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7 text-xs">
            <div className="rounded-xl border border-white/[0.08] bg-[#0A0D14]/70 p-2.5">
              <p className="text-slate-400">Per Study Hour</p>
              <p className="mt-1 font-mono-num font-bold text-emerald-300">+{settings.sparks_per_hour}</p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#0A0D14]/70 p-2.5">
              <p className="text-slate-400">Daily Report</p>
              <p className="mt-1 font-mono-num font-bold text-emerald-300">+{settings.sparks_per_report}</p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#0A0D14]/70 p-2.5">
              <p className="text-slate-400">Target Bonus</p>
              <p className="mt-1 font-mono-num font-bold text-emerald-300">+{settings.sparks_daily_target_bonus}</p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#0A0D14]/70 p-2.5">
              <p className="text-slate-400">7-Day Streak</p>
              <p className="mt-1 font-mono-num font-bold text-amber-300">+{settings.sparks_streak_7}</p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#0A0D14]/70 p-2.5">
              <p className="text-slate-400">15-Day Streak</p>
              <p className="mt-1 font-mono-num font-bold text-amber-300">+{settings.sparks_streak_15}</p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#0A0D14]/70 p-2.5">
              <p className="text-slate-400">30-Day Streak</p>
              <p className="mt-1 font-mono-num font-bold text-amber-300">+{settings.sparks_streak_30}</p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#0A0D14]/70 p-2.5">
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
      ) : activeTab !== 'overview' ? (
        <SparksShopSection
          profile={profile}
          shopItems={shopItems}
          inventory={inventory}
          perkUsages={perkUsages}
          personalRewards={personalRewards}
          transactions={transactions}
          activeSubTab={activeTab}
          onRefreshAll={handleRefreshAll}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          {/* Private Achievement Gallery (Unlocked + Grayscale Locked) */}
          <div className="glass-card rounded-2xl p-6 lg:col-span-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-blue-400" />
                <h2 className="font-display text-lg font-semibold text-white">Achievement Gallery</h2>
              </div>
              <span className="rounded-full border border-blue-500/30 bg-blue-500/15 px-2.5 py-0.5 font-mono-num text-xs font-semibold text-blue-300">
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
                        ? 'border-blue-500/30 bg-blue-500/10 shadow-2xs'
                        : 'border-white/[0.08] bg-[#0A0D14]/60'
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
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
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
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-blue-500 transition-all duration-500"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </div>
                      )}
                      <p className="mt-1.5 text-[10px] font-medium text-slate-400">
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
              <History className="h-5 w-5 text-blue-400" />
              <h2 className="font-display text-lg font-semibold text-white">SPARKS History</h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">Complete audit ledger of rewards &amp; deductions</p>

            {transactions.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-white/15 p-6 text-center text-xs text-slate-400">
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
                          ? 'border-white/[0.08] bg-white/[0.06] opacity-60'
                          : 'border-white/[0.08] bg-[#0A0D14]/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className={`text-xs font-medium text-white ${tx.is_reversed ? 'line-through' : ''}`}>
                            {cleanDesc}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
                            <span>{formatIstTimestampLabel(tx.created_at)}</span>
                            <span className="rounded bg-white/[0.06] border border-white/[0.08] px-1.5 py-0.5 uppercase tracking-wider text-slate-400">
                              {tx.transaction_type.replace(/_/g, ' ')}
                            </span>
                            {tx.is_reversed && (
                              <span className="text-amber-300 font-semibold">Reversed</span>
                            )}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 font-mono-num text-xs font-bold ${
                            isPositive ? 'text-emerald-300' : 'text-rose-400'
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
