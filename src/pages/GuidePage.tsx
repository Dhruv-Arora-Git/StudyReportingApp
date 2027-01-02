import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Clock,
  Trophy,
  Sparkles,
  Flame,
  Thermometer,
  Award,
  ShoppingBag,
  ShieldCheck,
  Target,
  ArrowRight,
  Timer,
  Share2,
  Gift,
  Snowflake,
  Zap,
  Undo2,
  Crown,
  Palette,
} from 'lucide-react';
import {
  fetchAchievementsCatalog,
  fetchAppSettings,
  fetchShopItems,
} from '../lib/api';
import type { Achievement, AppSettings, ShopItem } from '../types/database';
import { BadgeGlyph } from '../components/BadgeIcon';

const DEFAULT_SETTINGS: AppSettings = {
  id: 1,
  sparks_per_hour: 10,
  sparks_per_report: 5,
  sparks_daily_target_bonus: 20,
  sparks_streak_7: 50,
  sparks_streak_15: 100,
  sparks_streak_30: 250,
  sparks_streak_100: 500,
  sparks_missed_penalty: 20,
  report_edit_window_hours: 24,
  max_backdate_days: 0,
  updated_at: '',
};

const SECTIONS = [
  { id: 'study-day', label: 'Study Day & Logging', icon: Clock },
  { id: 'leaderboard', label: 'Leaderboard & Ties', icon: Trophy },
  { id: 'sparks', label: 'SPARKS', icon: Sparkles },
  { id: 'streaks', label: 'Streaks & Sick Days', icon: Flame },
  { id: 'shop', label: 'Shop & Avatar Studio', icon: ShoppingBag },
  { id: 'badges', label: 'Badges', icon: Award },
];

const CATEGORY_LABELS: Record<Achievement['category'], string> = {
  hours: 'Study Hour Milestones',
  streak: 'Streak Milestones',
  performance: 'Daily & Weekly Performance',
  special: 'Special Achievements',
};

export function GuidePage() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [shopItems, setShopItems] = useState<ShopItem[]>([]);
  const [achievements, setAchievements] = useState<Achievement[]>([]);

  useEffect(() => {
    fetchAppSettings()
      .then((data) => setSettings(data))
      .catch(() => {});
    fetchShopItems()
      .then((items) => setShopItems(items.filter((i) => i.is_active)))
      .catch(() => {});
    fetchAchievementsCatalog()
      .then((catalog) => setAchievements(catalog.filter((a) => a.is_active)))
      .catch(() => {});
  }, []);

  const perks = shopItems.filter((i) => i.category === 'perk');
  const frames = shopItems.filter((i) => i.category === 'frame');
  const flairs = shopItems.filter((i) => i.category === 'flair');
  const avatarItems = shopItems.filter((i) => i.category === 'avatar');

  const groupedBadges = (['hours', 'streak', 'performance', 'special'] as const)
    .map((cat) => ({
      category: cat,
      title: CATEGORY_LABELS[cat],
      items: achievements.filter((a) => a.category === cat),
    }))
    .filter((g) => g.items.length > 0);

  return (
    <div className="space-y-5 pb-8">
      {/* Header */}
      <div className="animate-fade-in-up flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/25 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">
            <BookOpen className="h-3.5 w-3.5" />
            Study League Manual
          </div>
          <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white">
            Rulebook &amp; How It Works
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-400">
            Quick reference for study logging, rankings, streaks, SPARKS, Avatar Studio, and badges.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/reports"
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 transition-colors"
          >
            Log Study
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            to="/sparks"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/[0.08] transition-colors"
          >
            Rewards &amp; Shop
          </Link>
        </div>
      </div>

      {/* Quick Jump Pills */}
      <div className="flex flex-wrap gap-1.5 sm:gap-2">
        {SECTIONS.map((sec) => {
          const Icon = sec.icon;
          return (
            <a
              key={sec.id}
              href={`#${sec.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#121722] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-blue-500/40 hover:text-white transition-colors"
            >
              <Icon className="h-3.5 w-3.5 text-blue-400" />
              {sec.label}
            </a>
          );
        })}
      </div>

      {/* 1. Study Day & Logging */}
      <section
        id="study-day"
        className="rounded-2xl border border-white/[0.08] bg-[#121722] p-4 sm:p-6 space-y-3.5 scroll-mt-20"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-500/15 text-blue-400">
            <Clock className="h-4 w-4" />
          </div>
          <h2 className="font-display text-lg font-bold text-white">
            1. Study Day &amp; Logging
          </h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-300">
              3:00 AM IST Reset
            </p>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Each study day runs <span className="font-semibold text-white">3:00 AM – 2:59 AM IST</span>. Sessions logged between 12:00 AM and 2:59 AM still count toward that study day.
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
              Today vs Yesterday (-50 SPARKS)
            </p>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Log <span className="font-semibold text-white">Today</span> for free, or log <span className="font-semibold text-amber-300">Yesterday (-50 SPARKS)</span> if you forgot — awards <span className="font-semibold text-white">0 SPARKS</span>, records hours, and keeps your streak intact. Max <span className="font-semibold text-white">18h/day</span>; edit within <span className="font-semibold text-white">{settings.report_edit_window_hours}h</span>.
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 space-y-1">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-cyan-300">
              <Timer className="h-3.5 w-3.5" />
              Live Timer &amp; Quick Chips
            </p>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Use the <span className="font-semibold text-white">Stopwatch / Pomodoro</span> timer to auto-fill duration, or tap <span className="font-semibold text-white">+30m / +1h / +2h</span> and saved Subject chips.
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
              Today&apos;s Achievements
            </p>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Save one daily highlight on Log Study. Peers can view it inside your expandable row on <span className="font-semibold text-white">Today</span> and <span className="font-semibold text-white">Yesterday</span> leaderboards.
            </p>
          </div>
        </div>
      </section>

      {/* 2. Leaderboard & Tie-Breakers */}
      <section
        id="leaderboard"
        className="rounded-2xl border border-white/[0.08] bg-[#121722] p-4 sm:p-6 space-y-3.5 scroll-mt-20"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
            <Trophy className="h-4 w-4" />
          </div>
          <h2 className="font-display text-lg font-bold text-white">
            2. Leaderboard, Ties &amp; Recap
          </h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-white">
              Views &amp; Fair Comparisons
            </p>
            <ul className="space-y-1 text-xs sm:text-sm text-slate-300">
              <li>
                <span className="font-semibold text-white">Today / Yesterday:</span> Hours vs target, % toggle, Sick icon, and <span className="text-rose-400 font-medium">Xd missed</span> counter.
              </li>
              <li>
                <span className="font-semibold text-white">Last 7 Days / Last 30 Days:</span> Rolling <span className="text-emerald-300 font-medium">Total | Avg/day</span> windows.
              </li>
              <li>
                <span className="font-semibold text-white">Yearly / Custom:</span> Total hours in the chosen range.
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 space-y-2.5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-white">
                Tie-Breaker Order
              </p>
              <p className="mt-1 text-xs sm:text-sm text-slate-300">
                1) Hours (or % of target) → 2) Current streak → 3) All-time hours → 4) Name (A–Z)
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/10 px-2 py-0.5 text-emerald-300 border border-emerald-500/20">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> 100%+
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-blue-500/10 px-2 py-0.5 text-blue-300 border border-blue-500/20">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-400" /> 75–99%
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/10 px-2 py-0.5 text-amber-300 border border-amber-500/20">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" /> 50–74%
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-rose-500/10 px-2 py-0.5 text-rose-300 border border-rose-500/20">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-400" /> &lt;50%
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 flex items-center gap-2.5 text-xs text-slate-300">
          <Share2 className="h-4 w-4 text-blue-400 shrink-0" />
          <span>
            Tap any row to view subjects, achievements &amp; send 🔥/👏 reactions. Use <span className="font-semibold text-white">Recap</span> for a 2× HD PNG card + 1-click WhatsApp Markdown caption.
          </span>
        </div>
      </section>

      {/* 3. SPARKS Economy */}
      <section
        id="sparks"
        className="rounded-2xl border border-white/[0.08] bg-[#121722] p-4 sm:p-6 space-y-3.5 scroll-mt-20"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <Sparkles className="h-4 w-4" />
          </div>
          <h2 className="font-display text-lg font-bold text-white">
            3. SPARKS Reward Currency
          </h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
            <p className="text-[11px] text-slate-400">Per Study Hour</p>
            <p className="mt-0.5 font-display text-base sm:text-lg font-bold text-emerald-300">+{settings.sparks_per_hour} SPARKS</p>
          </div>
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
            <p className="text-[11px] text-slate-400">Daily Report</p>
            <p className="mt-0.5 font-display text-base sm:text-lg font-bold text-emerald-300">+{settings.sparks_per_report} SPARKS</p>
          </div>
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
            <p className="text-[11px] text-slate-400">100% Target Bonus</p>
            <p className="mt-0.5 font-display text-base sm:text-lg font-bold text-emerald-300">+{settings.sparks_daily_target_bonus} SPARKS</p>
          </div>
          <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3">
            <p className="text-[11px] text-slate-400">Missed Day Penalty</p>
            <p className="mt-0.5 font-display text-base sm:text-lg font-bold text-rose-300">-{settings.sparks_missed_penalty} SPARKS</p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
              Streak Milestone Bonuses
            </p>
            <p className="text-xs sm:text-sm text-slate-300">
              7d: <span className="font-semibold text-white">+{settings.sparks_streak_7}</span> ·
              15d: <span className="font-semibold text-white">+{settings.sparks_streak_15}</span> ·
              30d: <span className="font-semibold text-white">+{settings.sparks_streak_30}</span> ·
              100d: <span className="font-semibold text-white">+{settings.sparks_streak_100}</span> SPARKS
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-300">
              Spendable vs Lifetime
            </p>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Shop purchases reduce <span className="font-semibold text-white">Spendable Balance</span> only; <span className="font-semibold text-white">Lifetime Earned</span> never drops. SPARKS never affect leaderboard rank.
            </p>
          </div>
        </div>
      </section>

      {/* 4. Streaks, Targets & Sick Days */}
      <section
        id="streaks"
        className="rounded-2xl border border-white/[0.08] bg-[#121722] p-4 sm:p-6 space-y-3.5 scroll-mt-20"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-500/15 text-orange-400">
            <Flame className="h-4 w-4" />
          </div>
          <h2 className="font-display text-lg font-bold text-white">
            4. Streaks, Targets &amp; Sick Days
          </h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 space-y-1">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-orange-300">
              <Flame className="h-3.5 w-3.5" />
              Daily Streak Rule
            </p>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Any valid study report (<span className="font-semibold text-white">&gt; 0m</span>) gives <span className="font-semibold text-white">+1 streak</span> — including late yesterday logs (-50 SPARKS). Missing a day without a Sick Day or Freeze resets it to 0.
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 space-y-1">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-blue-300">
              <Target className="h-3.5 w-3.5" />
              Daily Target (2h–18h)
            </p>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Target edits apply from <span className="font-semibold text-white">tomorrow at 3:00 AM IST</span> so today&apos;s +20 bonus and past percentages stay fair.
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 space-y-1">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-cyan-300">
              <Thermometer className="h-3.5 w-3.5" />
              Sick Day Rules
            </p>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Preserves your streak and waives -{settings.sparks_missed_penalty} SPARKS. Hours studied on a Sick Day <span className="font-semibold text-white">still count</span>. Locked to today; cannot stack with Freeze or Flex.
            </p>
          </div>
        </div>
      </section>

      {/* 5. Shop, Perks, Avatar Studio & My Treats */}
      <section
        id="shop"
        className="rounded-2xl border border-white/[0.08] bg-[#121722] p-4 sm:p-6 space-y-3.5 scroll-mt-20"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400">
            <ShoppingBag className="h-4 w-4" />
          </div>
          <h2 className="font-display text-lg font-bold text-white">
            5. Shop, Avatar Studio &amp; My Treats
          </h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {perks.length > 0 ? (
            perks.map((perk) => {
              const Icon =
                perk.id === 'streak_freeze'
                  ? Snowflake
                  : perk.id === 'target_flex'
                  ? Zap
                  : Undo2;
              return (
                <div
                  key={perk.id}
                  className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-white">
                      <Icon className="h-4 w-4 text-blue-400" />
                      {perk.name}
                    </p>
                    <span className="rounded-lg bg-blue-500/10 px-2 py-0.5 text-xs font-semibold text-blue-300 border border-blue-500/20 whitespace-nowrap">
                      {perk.cost} SPARKS
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{perk.description}</p>
                  {perk.monthly_limit && (
                    <p className="text-[11px] text-slate-500">Limit: {perk.monthly_limit}/month</p>
                  )}
                </div>
              );
            })
          ) : (
            <>
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 space-y-1">
                <p className="text-sm font-semibold text-white">Streak Freeze (180 SPARKS)</p>
                <p className="text-xs text-slate-400">Protects your streak on a planned off-day (2/mo).</p>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 space-y-1">
                <p className="text-sm font-semibold text-white">Daily Target Flex Pass (150 SPARKS)</p>
                <p className="text-xs text-slate-400">Halves your daily target for 1 busy day (2/mo).</p>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 space-y-1">
                <p className="text-sm font-semibold text-white">Missed-Report Waiver (300 SPARKS)</p>
                <p className="text-xs text-slate-400">Erases a missed-day penalty &amp; restores streak (1/mo).</p>
              </div>
            </>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 space-y-1">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-300">
              <Crown className="h-3.5 w-3.5" />
              Animated Frames &amp; Flair
            </p>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {frames.length > 0
                ? frames.map((f) => `${f.name} (${f.cost})`).join(' · ')
                : 'Electric Blue (250) · Emerald Mint (400) · Solar Gold (600) · Violet Neon (900)'}{' '}
              + <span className="font-semibold text-white">Status Flair</span> ({flairs[0]?.cost ?? 300}, max 18 chars, free edits).
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 space-y-1">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-cyan-300">
              <Palette className="h-3.5 w-3.5" />
              Avatar Studio
            </p>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {avatarItems.length > 0
                ? avatarItems.map((a) => `${a.name} (${a.cost.toLocaleString('en-US')})`).join(' · ')
                : 'Custom Icon & Color (450) · Signature Initials Avatar (1,200 — 4 calligraphy fonts + 8 bg colors)'}
              .
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 space-y-1">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-300">
              <Gift className="h-3.5 w-3.5" />
              My Treats
            </p>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Create personal real-world rewards (<span className="font-semibold text-white">&ge; 50 SPARKS</span>) and redeem them for a Reward Claimed ticket.
            </p>
          </div>
        </div>
      </section>

      {/* 6. Achievement Badges */}
      <section
        id="badges"
        className="rounded-2xl border border-white/[0.08] bg-[#121722] p-4 sm:p-6 space-y-3.5 scroll-mt-20"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <Award className="h-4 w-4" />
            </div>
            <h2 className="font-display text-lg font-bold text-white">
              6. Achievement Badges
            </h2>
          </div>
          <Link
            to="/sparks"
            className="text-xs font-semibold text-blue-400 hover:text-blue-300 transition-colors"
          >
            View Gallery →
          </Link>
        </div>

        {groupedBadges.length > 0 ? (
          <div className="space-y-3.5">
            {groupedBadges.map((group) => (
              <div key={group.category} className="space-y-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {group.title}
                </h3>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {group.items.map((badge) => (
                    <div
                      key={badge.id}
                      className="flex items-start gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5"
                    >
                      <BadgeGlyph iconKey={badge.icon_key} category={badge.category} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold leading-snug text-white break-words">{badge.name}</p>
                        <p className="mt-0.5 text-xs text-slate-400 leading-snug">
                          {badge.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-400">
            Visit <Link to="/sparks" className="text-blue-400 underline">Rewards &amp; Badges</Link> to inspect every badge and track your unlock progress.
          </p>
        )}

        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 flex items-center gap-2.5 text-xs text-slate-400">
          <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>
            All SPARKS, streaks, badges, and shop purchases are enforced server-side in PostgreSQL.
          </span>
        </div>
      </section>
    </div>
  );
}
