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
  { id: 'sparks', label: 'SPARKS Economy', icon: Sparkles },
  { id: 'streaks', label: 'Streaks & Sick Days', icon: Flame },
  { id: 'shop', label: 'Shop, Perks & Treats', icon: ShoppingBag },
  { id: 'badges', label: 'Achievement Badges', icon: Award },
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

  const groupedBadges = (['hours', 'streak', 'performance', 'special'] as const)
    .map((cat) => ({
      category: cat,
      title: CATEGORY_LABELS[cat],
      items: achievements.filter((a) => a.category === cat),
    }))
    .filter((g) => g.items.length > 0);

  return (
    <div className="space-y-6 pb-8">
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
          <p className="mt-1 text-sm text-slate-400">
            Everything about rankings, tie-breakers, SPARKS, streaks, sick days, perks, and badges.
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
      <div className="flex flex-wrap gap-2">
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
        className="rounded-2xl border border-white/[0.08] bg-[#121722] p-4 sm:p-6 space-y-4 scroll-mt-20"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/15 text-blue-400">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              1. Study Day &amp; Logging Sessions
            </h2>
            <p className="text-xs text-slate-400">
              Built for late-night study sessions in Indian Standard Time (IST).
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-300">
              3:00 AM IST Rollover
            </p>
            <p className="text-sm text-slate-300 leading-relaxed">
              The study day resets at <span className="font-semibold text-white">3:00 AM IST</span>, not midnight.
              Between 12:00 AM and 2:59 AM IST, any session you log still counts toward the previous study day.
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
              Current Day Lock &amp; 18h Cap
            </p>
            <p className="text-sm text-slate-300 leading-relaxed">
              Study logs default to the <span className="font-semibold text-white">Current Active Study Date</span> (no arbitrary backdating). Forgot last night? You can log for <span className="font-semibold text-amber-300">Yesterday (-50 SPARKS)</span> — it awards <span className="font-semibold text-white">0 SPARKS</span>, records your hours, and keeps your streak intact if you hit 50%+. Daily cap is <span className="font-semibold text-white">18 hours (1,080 mins)</span>, with edits/deletes within <span className="font-semibold text-white">{settings.report_edit_window_hours}h</span>.
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 space-y-1.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-cyan-300">
              <Timer className="h-3.5 w-3.5" />
              Live Timer &amp; Quick Chips
            </p>
            <p className="text-sm text-slate-300 leading-relaxed">
              Use the built-in <span className="font-semibold text-white">Stopwatch / Pomodoro</span> timer on Log Study to auto-fill duration, or tap <span className="font-semibold text-white">+30m / +1h / +2h</span> and saved Subject chips for 1-click entry.
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
              Today&apos;s Achievements
            </p>
            <p className="text-sm text-slate-300 leading-relaxed">
              Save a single daily summary of what you accomplished (e.g., &ldquo;Finished 2 mock tests&rdquo;) on Log Study. It appears on your expandable row in <span className="font-semibold text-white">Today</span> and <span className="font-semibold text-white">Yesterday</span> leaderboards.
            </p>
          </div>
        </div>
      </section>

      {/* 2. Leaderboard & Tie-Breakers */}
      <section
        id="leaderboard"
        className="rounded-2xl border border-white/[0.08] bg-[#121722] p-4 sm:p-6 space-y-4 scroll-mt-20"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
            <Trophy className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              2. Leaderboard, Filters &amp; Tie-Breakers
            </h2>
            <p className="text-xs text-slate-400">
              Live standings updated automatically whenever a session is logged or edited.
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-white">
              Time Views &amp; Categories
            </p>
            <ul className="space-y-1.5 text-sm text-slate-300">
              <li>
                <span className="font-semibold text-white">Today / Yesterday:</span> Shows hours vs daily target, % completion, and a subtle <span className="text-rose-400 font-medium">No report</span> indicator on Yesterday if someone missed logging.
              </li>
              <li>
                <span className="font-semibold text-white">Last 7 Days / Last 30 Days:</span> Rolling consistency windows showing <span className="text-emerald-300 font-medium">Total Hours | Avg/day</span>.
              </li>
              <li>
                <span className="font-semibold text-white">Yearly / Custom:</span> Total accumulated hours in the selected period.
              </li>
              <li>
                <span className="font-semibold text-white">Hours vs % of Target:</span> On Today &amp; Yesterday, toggle to <span className="text-blue-300 font-medium">% of Target</span> so Job + Prep aspirants compete fairly against Full-time aspirants.
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 space-y-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-white">
                Tie-Breaker Order
              </p>
              <p className="mt-1 text-xs text-slate-400">
                No two students share the exact same rank. Ties break automatically in this order:
              </p>
              <ol className="mt-2 space-y-1 text-sm text-slate-300 list-decimal list-inside">
                <li>Study hours (or % of daily target when toggled)</li>
                <li>Current active streak (days)</li>
                <li>All-time accumulated study hours</li>
                <li>Alphabetical order (Full Name)</li>
              </ol>
            </div>

            <div className="pt-2 border-t border-white/[0.06]">
              <p className="text-xs font-semibold uppercase tracking-wider text-white mb-2">
                Performance Colors
              </p>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-2.5 py-1 text-emerald-300 border border-emerald-500/20">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" /> 100%+ Target
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-500/10 px-2.5 py-1 text-blue-300 border border-blue-500/20">
                  <span className="h-2 w-2 rounded-full bg-blue-400" /> 75–99%
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/10 px-2.5 py-1 text-amber-300 border border-amber-500/20">
                  <span className="h-2 w-2 rounded-full bg-amber-400" /> 50–74%
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500/10 px-2.5 py-1 text-rose-300 border border-rose-500/20">
                  <span className="h-2 w-2 rounded-full bg-rose-400" /> &lt; 50%
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-500/10 px-2.5 py-1 text-slate-300 border border-slate-500/20">
                  <span className="h-2 w-2 rounded-full bg-slate-500" /> 0h / None
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 flex flex-wrap items-center gap-3 text-xs text-slate-300">
          <Share2 className="h-4 w-4 text-blue-400 shrink-0" />
          <span>
            <span className="font-semibold text-white">Expandable Rows &amp; HD Recap Cards:</span> Click any peer&apos;s row to view their logged subjects, Today&apos;s Achievements, and send 🔥 or 👏 reactions. Use the <span className="font-semibold text-white">Recap</span> button to generate a 2× HD WhatsApp summary image (Top 3 or Everyone).
          </span>
        </div>
      </section>

      {/* 3. SPARKS Economy */}
      <section
        id="sparks"
        className="rounded-2xl border border-white/[0.08] bg-[#121722] p-4 sm:p-6 space-y-4 scroll-mt-20"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              3. SPARKS Reward Currency
            </h2>
            <p className="text-xs text-slate-400">
              SPARKS reward consistency and never affect academic leaderboard rankings.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
            <p className="text-xs text-slate-400">Every Study Hour</p>
            <p className="mt-1 font-display text-lg font-bold text-emerald-300">+{settings.sparks_per_hour} SPARKS</p>
          </div>
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
            <p className="text-xs text-slate-400">Daily Report</p>
            <p className="mt-1 font-display text-lg font-bold text-emerald-300">+{settings.sparks_per_report} SPARKS</p>
          </div>
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
            <p className="text-xs text-slate-400">100% Target Bonus</p>
            <p className="mt-1 font-display text-lg font-bold text-emerald-300">+{settings.sparks_daily_target_bonus} SPARKS</p>
          </div>
          <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3">
            <p className="text-xs text-slate-400">Missed Day Penalty</p>
            <p className="mt-1 font-display text-lg font-bold text-rose-300">-{settings.sparks_missed_penalty} SPARKS</p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
              Streak Milestone Bonuses
            </p>
            <p className="text-sm text-slate-300">
              7-day: <span className="font-semibold text-white">+{settings.sparks_streak_7}</span> ·
              15-day: <span className="font-semibold text-white">+{settings.sparks_streak_15}</span> ·
              30-day: <span className="font-semibold text-white">+{settings.sparks_streak_30}</span> ·
              100-day: <span className="font-semibold text-white">+{settings.sparks_streak_100}</span> SPARKS
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-300">
              Dual Balance: Spendable vs Lifetime
            </p>
            <p className="text-sm text-slate-300 leading-relaxed">
              Spending in the Shop reduces your <span className="font-semibold text-white">Spendable Balance</span>, while your <span className="font-semibold text-white">Lifetime Earned</span> total only goes up. Editing or deleting a session automatically recalculates SPARKS.
            </p>
          </div>
        </div>
      </section>

      {/* 4. Streaks, Targets & Sick Days */}
      <section
        id="streaks"
        className="rounded-2xl border border-white/[0.08] bg-[#121722] p-4 sm:p-6 space-y-4 scroll-mt-20"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/15 text-orange-400">
            <Flame className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              4. Streaks, Daily Targets &amp; Sick Day Rules
            </h2>
            <p className="text-xs text-slate-400">
              Protect your streak fairly without losing hard-earned study hours.
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 space-y-1.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-orange-300">
              <Flame className="h-3.5 w-3.5" />
              Daily Streak Rule
            </p>
            <p className="text-sm text-slate-300 leading-relaxed">
              Every day you submit a valid study report counts toward your streak (<span className="font-semibold text-white">+1</span>), including late yesterday reports (-50 SPARKS). Missing a day without a Sick Day or Streak Freeze resets your streak to 0.
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 space-y-1.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-blue-300">
              <Target className="h-3.5 w-3.5" />
              Target Changes (2h–18h)
            </p>
            <p className="text-sm text-slate-300 leading-relaxed">
              Daily targets can be set between <span className="font-semibold text-white">2h and 18h</span>. Updates take effect the <span className="font-semibold text-white">next day at 3:00 AM IST</span> so historical % and today&apos;s target bonus stay fair.
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 space-y-1.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-cyan-300">
              <Thermometer className="h-3.5 w-3.5" />
              Sick Day Rules
            </p>
            <p className="text-sm text-slate-300 leading-relaxed">
              Preserves your streak (without +1) and waives the -{settings.sparks_missed_penalty} penalty. Any hours you still study on a Sick Day <span className="font-semibold text-white">still count</span> toward totals &amp; leaderboard! Locked to today; cannot stack with a Streak Freeze or Flex Pass.
            </p>
          </div>
        </div>
      </section>

      {/* 5. Shop, Perks, Cosmetics & My Treats */}
      <section
        id="shop"
        className="rounded-2xl border border-white/[0.08] bg-[#121722] p-4 sm:p-6 space-y-4 scroll-mt-20"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400">
            <ShoppingBag className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              5. Shop, Perks, Cosmetics &amp; My Treats
            </h2>
            <p className="text-xs text-slate-400">
              Spend earned SPARKS on accountability perks, profile flair, or personal rewards.
            </p>
          </div>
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
                  className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-white">
                      <Icon className="h-4 w-4 text-blue-400" />
                      {perk.name}
                    </p>
                    <span className="rounded-lg bg-blue-500/10 px-2 py-0.5 text-xs font-semibold text-blue-300 border border-blue-500/20">
                      {perk.cost} SPARKS
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{perk.description}</p>
                  {perk.monthly_limit && (
                    <p className="text-[11px] text-slate-500">Limit: {perk.monthly_limit} per month</p>
                  )}
                </div>
              );
            })
          ) : (
            <>
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 space-y-1">
                <p className="text-sm font-semibold text-white">Streak Freeze (180 SPARKS)</p>
                <p className="text-xs text-slate-400">Protects your streak on a planned off-day (max 2/mo).</p>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 space-y-1">
                <p className="text-sm font-semibold text-white">Daily Target Flex Pass (150 SPARKS)</p>
                <p className="text-xs text-slate-400">Halves your effective daily target for 1 busy day (max 2/mo).</p>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 space-y-1">
                <p className="text-sm font-semibold text-white">Missed-Report Waiver (300 SPARKS)</p>
                <p className="text-xs text-slate-400">Erases a missed-day penalty and restores your broken streak (max 1/mo).</p>
              </div>
            </>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 space-y-1.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-300">
              <Crown className="h-3.5 w-3.5" />
              Cosmetics ({frames.length > 0 ? `${frames.length} Frames` : 'Avatar Frames'} &amp; Status Flair)
            </p>
            <p className="text-sm text-slate-300 leading-relaxed">
              Unlock glowing <span className="font-semibold text-white">Avatar Frames</span> (equip/unequip anytime) and a custom <span className="font-semibold text-white">Status Flair</span> tag ({flairs[0]?.cost ?? 300} SPARKS, max 18 chars, free edits after unlocking) shown on the Leaderboard and top bar.
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 space-y-1.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-300">
              <Gift className="h-3.5 w-3.5" />
              My Treats (Personal Rewards)
            </p>
            <p className="text-sm text-slate-300 leading-relaxed">
              Create your own guilt-free real-world rewards (minimum <span className="font-semibold text-white">50 SPARKS</span>, e.g., movie night, favorite meal) and redeem them for a Reward Claimed ticket logged in SPARKS History.
            </p>
          </div>
        </div>
      </section>

      {/* 6. Achievement Badges */}
      <section
        id="badges"
        className="rounded-2xl border border-white/[0.08] bg-[#121722] p-4 sm:p-6 space-y-4 scroll-mt-20"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <Award className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                6. Achievement Badges
              </h2>
              <p className="text-xs text-slate-400">
                Unlocked automatically from your study hours, streaks, and milestones.
              </p>
            </div>
          </div>
          <Link
            to="/sparks"
            className="text-xs font-semibold text-blue-400 hover:text-blue-300 transition-colors"
          >
            View My Gallery →
          </Link>
        </div>

        {groupedBadges.length > 0 ? (
          <div className="space-y-4">
            {groupedBadges.map((group) => (
              <div key={group.category} className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  {group.title}
                </h3>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {group.items.map((badge) => (
                    <div
                      key={badge.id}
                      className="flex items-start gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3"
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

        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 flex items-center gap-2.5 text-xs text-slate-400">
          <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>
            All SPARKS rules, streak calculations, badge unlocks, and shop redemptions are enforced on the server in PostgreSQL so balances and standings always stay fair.
          </span>
        </div>
      </section>
    </div>
  );
}
