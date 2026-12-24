import { useMemo, useState } from 'react';
import { Calendar, Loader2 } from 'lucide-react';
import {
  formatHoursToHrMin,
  formatIstDateLabel,
  formatShortDayLabel,
  shiftIstDate,
} from '../lib/dateIst';
import { getPerformanceTheme } from '../lib/gamification';
import type { SickDay, StudyReport } from '../types/database';

export type ChartRangeMode = '7d' | '30d' | 'custom';

interface StudyTrendChartProps {
  todayIst: string;
  dailyTarget: number;
  reports: StudyReport[];
  sickDays: SickDay[];
  loading: boolean;
  rangeMode: ChartRangeMode;
  customStart: string;
  customEnd: string;
  onRangeModeChange: (mode: ChartRangeMode) => void;
  onCustomStartChange: (date: string) => void;
  onCustomEndChange: (date: string) => void;
  currentStreak: number;
  nextMilestone: number | null;
}

interface DayPoint {
  date: string;
  shortLabel: string;
  fullLabel: string;
  hours: number;
  isToday: boolean;
  isSick: boolean;
  pct: number;
}

export function StudyTrendChart({
  todayIst,
  dailyTarget,
  reports,
  sickDays,
  loading,
  rangeMode,
  customStart,
  customEnd,
  onRangeModeChange,
  onCustomStartChange,
  onCustomEndChange,
  currentStreak,
  nextMilestone,
}: StudyTrendChartProps) {
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);

  const { startDate, endDate, days } = useMemo(() => {
    const end = rangeMode === 'custom' ? (customEnd >= customStart ? customEnd : customStart) : todayIst;
    const start =
      rangeMode === '7d'
        ? shiftIstDate(todayIst, -6)
        : rangeMode === '30d'
          ? shiftIstDate(todayIst, -29)
          : customStart;

    const list: DayPoint[] = [];
    let cursor = start;
    let guard = 0;
    while (cursor <= end && guard < 90) {
      const mins = reports
        .filter((r) => r.study_date === cursor)
        .reduce((sum, r) => sum + r.duration_minutes, 0);
      const hrs = Math.round((mins / 60) * 100) / 100;
      const isSick = sickDays.some((sd) => sd.sick_date === cursor && sd.status === 'approved');
      const pct = dailyTarget > 0 ? Math.round((hrs / dailyTarget) * 100) : 0;

      list.push({
        date: cursor,
        shortLabel:
          cursor === todayIst
            ? 'Today'
            : rangeMode === '7d'
              ? formatShortDayLabel(cursor)
              : cursor.slice(8, 10),
        fullLabel: formatIstDateLabel(cursor),
        hours: hrs,
        isToday: cursor === todayIst,
        isSick,
        pct,
      });

      cursor = shiftIstDate(cursor, 1);
      guard += 1;
    }

    return { startDate: start, endDate: end, days: list };
  }, [rangeMode, customStart, customEnd, todayIst, reports, sickDays, dailyTarget]);

  const totalHours = useMemo(
    () => Math.round(days.reduce((s, d) => s + d.hours, 0) * 100) / 100,
    [days]
  );
  const avgHours = days.length > 0 ? Math.round((totalHours / days.length) * 100) / 100 : 0;
  const targetHitDays = useMemo(
    () => days.filter((d) => dailyTarget > 0 && d.hours >= dailyTarget).length,
    [days, dailyTarget]
  );

  const yMax = useMemo(() => {
    const rawMax = Math.max(dailyTarget * 1.15, ...days.map((d) => d.hours), 4);
    return Math.ceil(rawMax / 2) * 2;
  }, [dailyTarget, days]);

  const targetBottomPct = Math.min(96, Math.max(4, (dailyTarget / yMax) * 100));
  const isDense = days.length > 10;
  const hoveredDay = hoveredDate ? days.find((d) => d.date === hoveredDate) ?? null : null;

  return (
    <div className="glass-card animate-fade-in-up rounded-2xl p-3.5 sm:p-6" style={{ animationDelay: '160ms' }}>
      {/* Header + Range Tabs */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base sm:text-lg font-semibold text-white">Study Consistency</h2>
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-mono-num text-[11px] text-slate-300 whitespace-nowrap">
              {targetHitDays}/{days.length}d target hit
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-slate-400">
            <span className="whitespace-nowrap">
              {formatIstDateLabel(startDate)} – {formatIstDateLabel(endDate)}
            </span>
            <span className="text-slate-600">·</span>
            <span className="font-mono-num font-semibold text-slate-200 whitespace-nowrap">
              {formatHoursToHrMin(totalHours)} total
            </span>
            <span className="text-slate-600">|</span>
            <span className="font-mono-num font-semibold text-emerald-300 whitespace-nowrap">
              {formatHoursToHrMin(avgHours)}/day avg
            </span>
            {nextMilestone && (
              <>
                <span className="text-slate-600">·</span>
                <span className="whitespace-nowrap">
                  Milestone:{' '}
                  <span className="font-mono-num font-semibold text-amber-300">
                    {currentStreak}/{nextMilestone}d
                  </span>
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center">
          <div className="grid w-full grid-cols-3 sm:inline-flex sm:w-auto rounded-xl border border-white/[0.08] bg-[#0A0D14] p-1 text-xs">
            {(
              [
                { id: '7d', label: 'Last 7 Days' },
                { id: '30d', label: 'Last 30 Days' },
                { id: 'custom', label: 'Custom' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onRangeModeChange(tab.id)}
                className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                  rangeMode === tab.id
                    ? 'bg-blue-500 text-white font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {rangeMode === 'custom' && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-3">
          <Calendar className="h-4 w-4 text-slate-400" />
          <input
            type="date"
            value={customStart}
            max={customEnd}
            onChange={(e) => onCustomStartChange(e.target.value)}
            className="rounded-lg border border-white/10 bg-[#0A0D14] px-2.5 py-1 text-xs text-white focus:border-blue-500 focus:outline-none"
            aria-label="Chart start date"
          />
          <span className="text-xs text-slate-500">to</span>
          <input
            type="date"
            value={customEnd}
            min={customStart}
            max={todayIst}
            onChange={(e) => onCustomEndChange(e.target.value)}
            className="rounded-lg border border-white/10 bg-[#0A0D14] px-2.5 py-1 text-xs text-white focus:border-blue-500 focus:outline-none"
            aria-label="Chart end date"
          />
        </div>
      )}

      {/* Plot Area */}
      {loading ? (
        <div className="flex h-56 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
        </div>
      ) : (
        <div className="mt-5">
          {/* Interactive Hover/Tap Readout */}
          <div className="mb-2 flex min-h-[20px] flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs">
            <span className="text-slate-500 whitespace-nowrap">
              Daily target:{' '}
              <span className="font-mono-num font-semibold text-slate-300">
                {formatHoursToHrMin(dailyTarget)}
              </span>
            </span>
            {hoveredDay ? (
              <span className="font-mono-num text-slate-200 whitespace-nowrap">
                {hoveredDay.fullLabel}:{' '}
                <span className="font-bold text-white">{formatHoursToHrMin(hoveredDay.hours)}</span>{' '}
                <span className="text-slate-400">({hoveredDay.pct}%)</span>
                {hoveredDay.isSick && <span className="ml-1.5 text-sky-300">· Sick Day</span>}
              </span>
            ) : (
              <>
                <span className="text-[11px] text-slate-500 sm:hidden">Tap any bar for details</span>
                <span className="hidden text-[11px] text-slate-500 sm:inline">Hover any bar for details</span>
              </>
            )}
          </div>

          <div className="flex gap-1.5 sm:gap-3">
            {/* Y-axis labels */}
            <div className="flex h-44 sm:h-48 flex-col justify-between py-0.5 text-right font-mono-num text-[10px] text-slate-500 shrink-0 w-5 sm:w-7">
              <span>{yMax}h</span>
              <span>{Math.round(yMax / 2)}h</span>
              <span>0h</span>
            </div>

            {/* Bars + Gridlines */}
            <div className="relative flex-1 min-w-0">
              <div className="relative flex h-44 sm:h-48 items-end gap-1.5 sm:gap-2 border-b border-l border-white/[0.08] px-1 sm:px-2">
                {/* Horizontal gridlines */}
                <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-white/[0.05]" />
                <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-white/[0.05]" />

                {/* Accurate Daily Target Line */}
                <div
                  className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-emerald-400/45"
                  style={{ bottom: `${targetBottomPct}%` }}
                />

                {days.map((day, idx) => {
                  const barPct = Math.min(100, (day.hours / yMax) * 100);
                  const barTheme = getPerformanceTheme(day.hours, dailyTarget);
                  const isHovered = hoveredDate === day.date;

                  return (
                    <div
                      key={day.date}
                      onClick={() => setHoveredDate((prev) => (prev === day.date ? null : day.date))}
                      onMouseEnter={() => setHoveredDate(day.date)}
                      onMouseLeave={() => setHoveredDate(null)}
                      className="group relative flex h-full flex-1 min-w-0 cursor-pointer flex-col items-center justify-end"
                    >
                      {!isDense && (
                        <span
                          className={`mb-1 whitespace-nowrap font-mono-num text-[9.5px] sm:text-[11px] leading-none tracking-tight transition-opacity ${
                            day.hours > 0 ? 'text-slate-300' : 'text-slate-600'
                          }`}
                        >
                          {day.hours > 0 ? formatHoursToHrMin(day.hours) : '0h'}
                        </span>
                      )}

                      <div
                        className={`animate-bar-grow w-full transition-all duration-150 ${
                          isDense ? 'max-w-[16px] rounded-t-sm' : 'max-w-[38px] rounded-t-lg'
                        } ${
                          day.hours > 0
                            ? `${barTheme.barClass} ${isHovered ? 'brightness-125' : 'opacity-90'}`
                            : day.isSick
                              ? 'bg-sky-400/35'
                              : 'bg-white/[0.06]'
                        } ${day.isSick ? 'ring-1 ring-sky-400/60' : ''}`}
                        style={{
                          height: `${day.hours > 0 ? Math.max(4, barPct) : 2}%`,
                          animationDelay: `${Math.min(idx * 20, 300)}ms`,
                        }}
                      />
                    </div>
                  );
                })}
              </div>

              {/* X-axis Labels */}
              <div className="mt-2 flex items-center gap-1.5 sm:gap-2 px-1 sm:px-2">
                {days.map((day, idx) => {
                  const showTick =
                    !isDense ||
                    idx === 0 ||
                    idx === days.length - 1 ||
                    idx % Math.ceil(days.length / 6) === 0;

                  return (
                    <div key={day.date} className="flex flex-1 flex-col items-center min-w-0">
                      <span
                        className={`text-[10px] sm:text-[11px] whitespace-nowrap ${
                          day.isToday ? 'font-semibold text-blue-300' : 'text-slate-400'
                        }`}
                      >
                        {showTick ? day.shortLabel : ''}
                      </span>
                      {day.isSick && !isDense && (
                        <span className="mt-0.5 rounded bg-sky-500/20 px-1 text-[9px] font-semibold text-sky-300">
                          Sick
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="mt-4 flex flex-wrap items-center gap-x-3 sm:gap-x-4 gap-y-1.5 border-t border-white/[0.08] pt-3 text-[11px] sm:text-xs text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-amber-500" /> Yellow = 50% streak
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-sky-500" /> Blue = 75%+
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-500" /> Green = 100% target
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full border border-sky-400 bg-sky-400/30" /> Sky ring = Sick Day
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 border-t border-dashed border-emerald-400/70" /> Target ({formatHoursToHrMin(dailyTarget)})
        </span>
      </div>
    </div>
  );
}
