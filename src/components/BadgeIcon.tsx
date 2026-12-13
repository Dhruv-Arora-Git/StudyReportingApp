import React, { useState } from 'react';
import {
  Flame,
  Zap,
  BatteryCharging,
  Rocket,
  Crown,
  Sparkles,
  Shield,
  Sun,
  Target,
  Gauge,
  BookOpen,
  CalendarCheck,
  Sunrise,
  Moon,
  RefreshCw,
  Award,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { AchievementCategory, EarnedBadge } from '../types/database';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  flame: Flame,
  fire: Flame,
  zap: Zap,
  bolt: Zap,
  'battery-charging': BatteryCharging,
  rocket: Rocket,
  crown: Crown,
  sparkles: Sparkles,
  shield: Shield,
  sun: Sun,
  target: Target,
  gauge: Gauge,
  'book-open': BookOpen,
  'calendar-check': CalendarCheck,
  sunrise: Sunrise,
  moon: Moon,
  'refresh-cw': RefreshCw,
  award: Award,
};

const CATEGORY_STYLE: Record<
  AchievementCategory,
  { ring: string; bg: string; text: string; glow: string }
> = {
  hours: {
    ring: 'border-sky-400/35',
    bg: 'bg-sky-500/15',
    text: 'text-sky-300',
    glow: 'shadow-sky-500/15',
  },
  streak: {
    ring: 'border-amber-400/35',
    bg: 'bg-amber-500/15',
    text: 'text-amber-300',
    glow: 'shadow-amber-500/15',
  },
  performance: {
    ring: 'border-emerald-400/35',
    bg: 'bg-emerald-500/15',
    text: 'text-emerald-300',
    glow: 'shadow-emerald-500/15',
  },
  special: {
    ring: 'border-violet-400/40',
    bg: 'bg-violet-500/15',
    text: 'text-violet-300',
    glow: 'shadow-violet-500/20',
  },
};

export function BadgeGlyph({
  iconKey,
  category,
  locked = false,
  size = 'sm',
}: {
  iconKey: string;
  category: AchievementCategory;
  locked?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const Icon = ICON_MAP[iconKey] ?? Award;
  const style = CATEGORY_STYLE[category] ?? CATEGORY_STYLE.special;

  const boxSizes = {
    xs: 'h-6 w-6 rounded-md',
    sm: 'h-7 w-7 rounded-lg',
    md: 'h-10 w-10 rounded-xl',
    lg: 'h-12 w-12 rounded-2xl',
  }[size];

  const iconSizes = {
    xs: 'h-3.5 w-3.5',
    sm: 'h-4 w-4',
    md: 'h-5 w-5',
    lg: 'h-6 w-6',
  }[size];

  if (locked) {
    return (
      <div
        className={`${boxSizes} flex shrink-0 items-center justify-center border border-slate-700/70 bg-slate-800/60 text-slate-500 grayscale`}
      >
        <Icon className={iconSizes} />
      </div>
    );
  }

  return (
    <div
      className={`${boxSizes} flex shrink-0 items-center justify-center border ${style.ring} ${style.bg} ${style.text} shadow-sm ${style.glow}`}
    >
      <Icon className={iconSizes} />
    </div>
  );
}

interface LeaderboardBadgeCollectionProps {
  badges: EarnedBadge[];
  onOpenProfile: () => void;
  compactLimit?: number;
}

/**
 * Displays ALL earned badges on the leaderboard.
 * When a student has many badges (> compactLimit), shows a compact expandable toggle
 * so every earned badge can be viewed inline without cluttering the row.
 */
export function LeaderboardBadgeCollection({
  badges,
  onOpenProfile,
  compactLimit = 6,
}: LeaderboardBadgeCollectionProps) {
  const [expanded, setExpanded] = useState(false);

  if (!badges || badges.length === 0) {
    return <span className="text-xs text-slate-500 italic">No badges yet</span>;
  }

  const visibleBadges = expanded ? badges : badges.slice(0, compactLimit);
  const hiddenCount = badges.length - compactLimit;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {visibleBadges.map((b) => (
        <button
          key={b.id}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenProfile();
          }}
          title={`${b.name}: ${b.description}`}
          className="group relative flex items-center gap-1 rounded-lg transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-violet-400/50"
        >
          <BadgeGlyph iconKey={b.icon_key} category={b.category} size="xs" />
        </button>
      ))}
      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded((v) => !v);
          }}
          className="inline-flex items-center gap-0.5 rounded-md border border-slate-700/80 bg-slate-800/80 px-1.5 py-0.5 text-[11px] font-medium text-slate-300 hover:border-violet-400/40 hover:text-white"
          title={expanded ? 'Collapse badges' : `Show all ${badges.length} badges`}
        >
          {expanded ? (
            <>
              <span>Less</span>
              <ChevronUp className="h-3 w-3" />
            </>
          ) : (
            <>
              <span>+{hiddenCount}</span>
              <ChevronDown className="h-3 w-3" />
            </>
          )}
        </button>
      )}
    </div>
  );
}
