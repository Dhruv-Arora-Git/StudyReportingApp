import type { PrepCategory } from '../types/database';

export type PerformanceTone = 'green' | 'blue' | 'yellow' | 'red' | 'grey';

export interface PerformanceTheme {
  tone: PerformanceTone;
  label: string;
  textClass: string;
  barClass: string;
  badgeClass: string;
}

/**
 * Computes Today's Leaderboard performance color theme:
 * - Green: 100% or above
 * - Blue: 75–99%
 * - Yellow: 50–74%
 * - Red: Below 50%
 * - Grey: No report submitted (0 hours)
 */
export function getPerformanceTheme(hours: number, targetHours: number): PerformanceTheme {
  if (hours <= 0) {
    return {
      tone: 'grey',
      label: 'No report',
      textClass: 'text-slate-400',
      barClass: 'bg-slate-600',
      badgeClass: 'bg-slate-800/80 text-slate-400 border-slate-700/70',
    };
  }

  const pct = targetHours > 0 ? (hours / targetHours) * 100 : 0;

  if (pct >= 100) {
    return {
      tone: 'green',
      label: 'Target met',
      textClass: 'text-emerald-400',
      barClass: 'bg-emerald-400',
      badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    };
  }
  if (pct >= 75) {
    return {
      tone: 'blue',
      label: 'On track',
      textClass: 'text-sky-400',
      barClass: 'bg-sky-400',
      badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
    };
  }
  if (pct >= 50) {
    return {
      tone: 'yellow',
      label: 'Streak safe',
      textClass: 'text-amber-300',
      barClass: 'bg-amber-400',
      badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    };
  }
  return {
    tone: 'red',
    label: 'Below 50%',
    textClass: 'text-rose-400',
    barClass: 'bg-rose-500',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
  };
}

export function formatSparks(amount: number): string {
  return `${amount.toLocaleString('en-US')} SPARKS`;
}

export function formatPrepCategory(category: PrepCategory): string {
  return category === 'full_time' ? 'Full-time Preparation' : 'Job + Preparation';
}

export const STREAK_MILESTONES = [7, 15, 30, 100] as const;

export function getStreakMilestoneProgress(currentStreak: number): {
  achieved: number[];
  nextMilestone: number | null;
  progressPct: number;
} {
  const achieved = STREAK_MILESTONES.filter((m) => currentStreak >= m);
  const nextMilestone = STREAK_MILESTONES.find((m) => currentStreak < m) ?? null;
  if (!nextMilestone) {
    return { achieved, nextMilestone: null, progressPct: 100 };
  }
  const prevMilestone = [...STREAK_MILESTONES].reverse().find((m) => currentStreak >= m) ?? 0;
  const span = nextMilestone - prevMilestone;
  const progressPct = span > 0 ? Math.min(100, Math.round(((currentStreak - prevMilestone) / span) * 100)) : 0;
  return { achieved, nextMilestone, progressPct };
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number | boolean | null | undefined)[][]): void {
  const escapeCell = (val: string | number | boolean | null | undefined) => {
    const str = val == null ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
