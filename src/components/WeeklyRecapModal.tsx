import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Share2, X } from 'lucide-react';
import { formatHours } from '../lib/dateIst';
import type { LeaderboardEntry, LeaderboardMode } from '../types/database';

interface WeeklyRecapModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  periodLabel: string;
  mode: LeaderboardMode;
  entries: LeaderboardEntry[];
  fileSlug: string;
}

function sortByHours(list: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...list]
    .sort((a, b) => {
      const hrsDiff = Number(b.period_hours) - Number(a.period_hours);
      if (hrsDiff !== 0) return hrsDiff;
      const streakDiff = b.current_streak - a.current_streak;
      if (streakDiff !== 0) return streakDiff;
      const totalDiff = Number(b.total_study_hours) - Number(a.total_study_hours);
      if (totalDiff !== 0) return totalDiff;
      return a.full_name.localeCompare(b.full_name);
    })
    .map((item, idx) => ({ ...item, rank: idx + 1 }));
}

function sortByPct(list: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...list]
    .sort((a, b) => {
      const pctDiff = (b.completion_pct ?? 0) - (a.completion_pct ?? 0);
      if (pctDiff !== 0) return pctDiff;
      const hrsDiff = Number(b.period_hours) - Number(a.period_hours);
      if (hrsDiff !== 0) return hrsDiff;
      const streakDiff = b.current_streak - a.current_streak;
      if (streakDiff !== 0) return streakDiff;
      const totalDiff = Number(b.total_study_hours) - Number(a.total_study_hours);
      if (totalDiff !== 0) return totalDiff;
      return a.full_name.localeCompare(b.full_name);
    })
    .map((item, idx) => ({ ...item, rank: idx + 1 }));
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function splitTwoLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/);
  if (words.length <= 1) return [fitText(ctx, text, maxWidth)];

  let bestIdx = 1;
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const l1 = words.slice(0, i).join(' ');
    const l2 = words.slice(i).join(' ');
    const diff = Math.abs(ctx.measureText(l1).width - ctx.measureText(l2).width);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return [
    fitText(ctx, words.slice(0, bestIdx).join(' '), maxWidth),
    fitText(ctx, words.slice(bestIdx).join(' '), maxWidth),
  ];
}

export function WeeklyRecapModal({
  open,
  onClose,
  title,
  periodLabel,
  mode,
  entries,
  fileSlug,
}: WeeklyRecapModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [scope, setScope] = useState<'top3' | 'all'>('top3');

  const isSingleDay = mode === 'daily' || mode === 'yesterday';

  const hoursRanked = useMemo(() => sortByHours(entries), [entries]);
  const pctRanked = useMemo(() => sortByPct(entries), [entries]);

  const reportedCount = useMemo(
    () => entries.filter((e) => Number(e.period_hours) > 0).length,
    [entries]
  );
  const hitTargetCount = useMemo(
    () => entries.filter((e) => (e.completion_pct ?? 0) >= 100).length,
    [entries]
  );

  const topHoursEntry = hoursRanked[0] && Number(hoursRanked[0].period_hours) > 0 ? hoursRanked[0] : null;
  const topPctEntry = pctRanked[0] && (pctRanked[0].completion_pct ?? 0) > 0 ? pctRanked[0] : null;
  const longestStreakEntry = useMemo(
    () => [...entries].sort((a, b) => b.current_streak - a.current_streak)[0] ?? null,
    [entries]
  );

  const visibleHours = useMemo(
    () => (scope === 'all' ? hoursRanked : hoursRanked.slice(0, 3)),
    [scope, hoursRanked]
  );
  const visiblePct = useMemo(
    () => (scope === 'all' ? pctRanked : pctRanked.slice(0, 3)),
    [scope, pctRanked]
  );

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const count = visibleHours.length;
    const isCompactAll = scope === 'all' && count > 3;
    const marginX = 72;
    const W = isSingleDay ? 1240 : 1080;
    const innerW = W - marginX * 2;
    const rowHeight = isSingleDay ? (isCompactAll ? 104 : 128) : isCompactAll ? 104 : 124;
    const rowStep = isSingleDay ? (isCompactAll ? 120 : 148) : isCompactAll ? 120 : 144;
    const listTopY = 384;

    const H = Math.max(1080, listTopY + count * rowStep + 112);
    canvas.width = W;
    canvas.height = H;

    // Dark Slate Background
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#0A0D14');
    bgGrad.addColorStop(1, '#121722');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle Electric Blue & Mint ambient glows
    const blueGlow = ctx.createRadialGradient(180, 120, 20, 180, 120, 520);
    blueGlow.addColorStop(0, 'rgba(59, 130, 246, 0.16)');
    blueGlow.addColorStop(1, 'rgba(59, 130, 246, 0)');
    ctx.fillStyle = blueGlow;
    ctx.fillRect(0, 0, W, H);

    const mintGlow = ctx.createRadialGradient(900, H - 120, 20, 900, H - 120, 480);
    mintGlow.addColorStop(0, 'rgba(16, 185, 129, 0.12)');
    mintGlow.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = mintGlow;
    ctx.fillRect(0, 0, W, H);

    // Outer card border
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(36, 36, W - 72, H - 72, 32);
    ctx.stroke();

    // Compact Header: Title + Scope pill on left, STUDY LEAGUE badge on right
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 40px Plus Jakarta Sans, Inter, system-ui, sans-serif';
    ctx.fillText(title, marginX, 114);
    const titleW = ctx.measureText(title).width;

    const scopeLabel = scope === 'all' ? 'All' : 'Top 3';
    ctx.font = '600 17px Inter, system-ui, sans-serif';
    const scopeTextW = ctx.measureText(scopeLabel).width;
    const scopePillW = scopeTextW + 28;
    const scopePillX = marginX + titleW + 18;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(scopePillX, 84, scopePillW, 34, 17);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#CBD5E1';
    ctx.fillText(scopeLabel, scopePillX + 14, 107);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 22px Inter, system-ui, sans-serif';
    ctx.fillText(periodLabel, marginX, 148);

    const pillW = 200;
    const pillX = W - marginX - pillW;
    ctx.fillStyle = 'rgba(59, 130, 246, 0.16)';
    ctx.beginPath();
    ctx.roundRect(pillX, 82, pillW, 38, 19);
    ctx.fill();
    ctx.fillStyle = '#60A5FA';
    ctx.font = 'bold 17px Inter, system-ui, sans-serif';
    ctx.fillText('STUDY LEAGUE', pillX + 26, 107);

    // 3 Compact KPI Summary Boxes (value + 2-line name/detail side by side)
    const drawKpiBox = (
      x: number,
      y: number,
      w: number,
      h: number,
      label: string,
      val: string,
      sub: string,
      accent: string,
      subFontSize = 21,
      subColor = '#E2E8F0'
    ) => {
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 20);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#94A3B8';
      ctx.font = '700 14px Inter, system-ui, sans-serif';
      ctx.fillText(label, x + 22, y + 30);

      ctx.fillStyle = accent;
      ctx.font = 'bold 34px JetBrains Mono, monospace';
      ctx.fillText(val, x + 22, y + 80);
      const valWidth = ctx.measureText(val).width;

      const subX = x + 22 + valWidth + 16;
      const maxSubW = x + w - 20 - subX;
      if (maxSubW > 20) {
        ctx.fillStyle = subColor;
        ctx.font = `600 ${subFontSize}px Plus Jakarta Sans, Inter, system-ui, sans-serif`;
        const lines = splitTwoLines(ctx, sub, maxSubW);
        if (lines.length === 1) {
          ctx.fillText(lines[0], subX, y + 78);
        } else {
          ctx.fillText(lines[0], subX, y + 58);
          ctx.fillText(lines[1], subX, y + 84);
        }
      }
    };

    const kpiGap = 20;
    const boxW = (innerW - kpiGap * 2) / 3;
    const boxH = 106;
    const boxY = 182;

    drawKpiBox(
      marginX,
      boxY,
      boxW,
      boxH,
      isSingleDay ? 'REPORTED' : 'ACTIVE',
      `${reportedCount}/${entries.length}`,
      isSingleDay ? `${hitTargetCount} hit target hours` : `${entries.length} in group`,
      '#34D399',
      19,
      '#CBD5E1'
    );

    drawKpiBox(
      marginX + boxW + kpiGap,
      boxY,
      boxW,
      boxH,
      'TOP HOURS',
      topHoursEntry ? `${formatHours(Number(topHoursEntry.period_hours))}h` : '0h',
      topHoursEntry ? topHoursEntry.full_name : 'No reports',
      '#60A5FA',
      22,
      '#E2E8F0'
    );

    if (isSingleDay) {
      drawKpiBox(
        marginX + (boxW + kpiGap) * 2,
        boxY,
        boxW,
        boxH,
        'TOP TARGET %',
        topPctEntry ? `${topPctEntry.completion_pct ?? 0}%` : '0%',
        topPctEntry ? topPctEntry.full_name : 'No reports',
        '#FBBF24',
        22,
        '#E2E8F0'
      );
    } else {
      drawKpiBox(
        marginX + (boxW + kpiGap) * 2,
        boxY,
        boxW,
        boxH,
        'TOP STREAK',
        longestStreakEntry ? `${longestStreakEntry.current_streak}d` : '0d',
        longestStreakEntry ? longestStreakEntry.full_name : '—',
        '#FBBF24',
        21,
        '#E2E8F0'
      );
    }

    const tierStyles = [
      { bg: 'rgba(250, 204, 21, 0.1)', border: 'rgba(250, 204, 21, 0.45)', rankColor: '#FDE047' },
      { bg: 'rgba(226, 232, 240, 0.08)', border: 'rgba(226, 232, 240, 0.35)', rankColor: '#E2E8F0' },
      { bg: 'rgba(251, 146, 60, 0.09)', border: 'rgba(251, 146, 60, 0.35)', rankColor: '#FDBA74' },
    ];
    const neutralStyle = {
      bg: 'rgba(255, 255, 255, 0.035)',
      border: 'rgba(255, 255, 255, 0.1)',
      rankColor: '#94A3B8',
    };

    if (isSingleDay) {
      const colGap = 48;
      const colW = (innerW - colGap) / 2;
      const leftX = marginX;
      const rightX = marginX + colW + colGap;

      ctx.fillStyle = '#E2E8F0';
      ctx.font = 'bold 26px Plus Jakarta Sans, Inter, system-ui, sans-serif';
      ctx.fillText('By Hours', leftX, 354);
      ctx.fillText('By Target %', rightX, 354);

      // Subtle vertical divider between the two tables
      const dividerX = marginX + colW + colGap / 2;
      const dividerBottom = listTopY + count * rowStep - (rowStep - rowHeight);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(dividerX, 330);
      ctx.lineTo(dividerX, dividerBottom);
      ctx.stroke();

      const drawColumn = (
        list: LeaderboardEntry[],
        colX: number,
        metricMode: 'hours' | 'pct'
      ) => {
        list.forEach((entry, i) => {
          const y = listTopY + i * rowStep;
          const st = i < 3 ? tierStyles[i] : neutralStyle;
          const hrs = Number(entry.period_hours);
          const isMissedYesterday = mode === 'yesterday' && hrs <= 0 && !entry.is_sick_today;

          ctx.fillStyle = st.bg;
          ctx.strokeStyle = st.border;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(colX, y, colW, rowHeight, 20);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = st.rankColor;
          ctx.font = isCompactAll ? 'bold 26px JetBrains Mono, monospace' : 'bold 30px JetBrains Mono, monospace';
          ctx.fillText(`#${entry.rank}`, colX + 20, y + (isCompactAll ? 58 : 70));

          const metricText = isMissedYesterday
            ? 'No report'
            : metricMode === 'hours'
              ? entry.daily_target_hours
                ? `${formatHours(hrs)}/${formatHours(Number(entry.daily_target_hours))}h`
                : `${formatHours(hrs)}h`
              : `${entry.completion_pct ?? 0}%`;

          ctx.font = isMissedYesterday
            ? isCompactAll
              ? '600 20px Inter, system-ui, sans-serif'
              : '600 22px Inter, system-ui, sans-serif'
            : isCompactAll
              ? 'bold 24px JetBrains Mono, monospace'
              : 'bold 28px JetBrains Mono, monospace';
          ctx.fillStyle = isMissedYesterday
            ? '#FB7185'
            : metricMode === 'pct' && (entry.completion_pct ?? 0) >= 100
              ? '#34D399'
              : '#FFFFFF';
          const metricMetrics = ctx.measureText(metricText);
          ctx.fillText(metricText, colX + colW - 20 - metricMetrics.width, y + (isCompactAll ? 58 : 70));

          const nameMaxW = colW - 84 - metricMetrics.width - 26;
          ctx.fillStyle = '#FFFFFF';
          ctx.font = isCompactAll ? 'bold 25px Inter, system-ui, sans-serif' : 'bold 28px Inter, system-ui, sans-serif';
          ctx.fillText(fitText(ctx, entry.full_name, nameMaxW), colX + 82, y + (isCompactAll ? 44 : 52));

          ctx.fillStyle = '#94A3B8';
          ctx.font = isCompactAll ? '500 18px Inter, system-ui, sans-serif' : '500 20px Inter, system-ui, sans-serif';
          ctx.fillText(
            fitText(ctx, `${entry.target_exam} · ${entry.current_streak}d`, nameMaxW),
            colX + 82,
            y + (isCompactAll ? 74 : 88)
          );
        });
      };

      drawColumn(visibleHours, leftX, 'hours');
      drawColumn(visiblePct, rightX, 'pct');
    } else {
      ctx.fillStyle = '#E2E8F0';
      ctx.font = 'bold 26px Plus Jakarta Sans, Inter, system-ui, sans-serif';
      ctx.fillText('Standings', marginX, 354);

      visibleHours.forEach((entry, i) => {
        const y = listTopY + i * rowStep;
        const st = i < 3 ? tierStyles[i] : neutralStyle;
        const hrs = Number(entry.period_hours);

        ctx.fillStyle = st.bg;
        ctx.strokeStyle = st.border;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(marginX, y, innerW, rowHeight, 22);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = st.rankColor;
        ctx.font = isCompactAll ? 'bold 30px JetBrains Mono, monospace' : 'bold 34px JetBrains Mono, monospace';
        ctx.fillText(`#${entry.rank}`, marginX + 28, y + (isCompactAll ? 62 : 72));

        ctx.fillStyle = '#FFFFFF';
        ctx.font = isCompactAll ? 'bold 30px Inter, system-ui, sans-serif' : 'bold 34px Inter, system-ui, sans-serif';
        ctx.fillText(fitText(ctx, entry.full_name, 520), marginX + 116, y + (isCompactAll ? 50 : 58));

        ctx.fillStyle = '#94A3B8';
        ctx.font = isCompactAll ? '500 21px Inter, system-ui, sans-serif' : '500 23px Inter, system-ui, sans-serif';
        ctx.fillText(`${entry.target_exam} · ${entry.current_streak}d streak`, marginX + 116, y + (isCompactAll ? 82 : 94));

        const hrsText = `${formatHours(hrs)} hrs`;
        ctx.fillStyle = '#FFFFFF';
        ctx.font = isCompactAll ? 'bold 30px JetBrains Mono, monospace' : 'bold 34px JetBrains Mono, monospace';
        const metrics = ctx.measureText(hrsText);
        ctx.fillText(hrsText, W - marginX - 28 - metrics.width, y + (isCompactAll ? 62 : 72));
      });
    }

    // Footer
    ctx.fillStyle = '#64748B';
    ctx.font = '500 20px Inter, system-ui, sans-serif';
    ctx.fillText('Consistency compounds. Keep showing up.', marginX, H - 68);

    setDataUrl(canvas.toDataURL('image/png'));
  }, [
    open,
    title,
    periodLabel,
    mode,
    isSingleDay,
    entries.length,
    reportedCount,
    hitTargetCount,
    topHoursEntry,
    topPctEntry,
    longestStreakEntry,
    visibleHours,
    visiblePct,
    scope,
  ]);

  if (!open) return null;

  const exportFilename = `study-league-${fileSlug}${scope === 'all' ? '-all' : ''}.png`;

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = exportFilename;
    link.click();
  };

  const handleShare = async () => {
    if (!dataUrl || !navigator.share) return;
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const file = new File([blob], exportFilename, { type: 'image/png' });
      await navigator.share({
        title: `Study League — ${title}`,
        text: `${title} (${periodLabel}): ${reportedCount}/${entries.length} reported`,
        files: [file],
      });
    } catch {
      // user cancelled or unsupported
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className="glass-card animate-modal-pop w-full max-w-xl rounded-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-bold text-white">{title} Card</h3>
            <p className="text-xs text-slate-400">Ready to drop into your WhatsApp study group</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Close recap"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 inline-flex rounded-xl border border-white/10 bg-[#0A0D14] p-1">
          <button
            type="button"
            onClick={() => setScope('top3')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              scope === 'top3' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Top 3
          </button>
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              scope === 'all' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Everyone ({entries.length})
          </button>
        </div>

        <canvas ref={canvasRef} className="hidden" />

        {dataUrl && (
          <div className="mt-3 max-h-[60vh] overflow-y-auto rounded-xl border border-white/10">
            <img src={dataUrl} alt={`${title} Preview`} className="w-full h-auto block" />
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5">
          {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#0A0D14] px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
            >
              <Share2 className="h-4 w-4 text-blue-400" />
              <span>Share</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-400"
          >
            <Download className="h-4 w-4" />
            <span>Download PNG</span>
          </button>
        </div>
      </div>
    </div>
  );
}
