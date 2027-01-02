import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Check, Copy, Download, Share2, X } from 'lucide-react';
import { formatHoursToHrMin } from '../lib/dateIst';
import type { LeaderboardEntry, LeaderboardMode } from '../types/database';

interface WeeklyRecapModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  periodLabel: string;
  mode: LeaderboardMode;
  entries: LeaderboardEntry[];
  fileSlug: string;
  activeDate?: string;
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
  activeDate,
}: WeeklyRecapModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [scope, setScope] = useState<'top3' | 'all'>('top3');
  const [copiedCaption, setCopiedCaption] = useState(false);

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
    const isCompactAll = false; // Always use full generous row sizing regardless of student count
    const marginX = 88;
    const W = 1600;
    const innerW = W - marginX * 2;
    const rowHeight = 148;
    const rowStep = 170;
    const listTopY = 436;

    const H = Math.max(1240, listTopY + count * rowStep + 128);
    const SCALE = 2; // 2x HiDPI for crisp HD PNG output
    canvas.width = W * SCALE;
    canvas.height = H * SCALE;
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);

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
    ctx.roundRect(40, 40, W - 80, H - 80, 36);
    ctx.stroke();

    // Compact Header: Title + Scope pill on left, STUDY LEAGUE badge on right
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 46px Plus Jakarta Sans, Inter, system-ui, sans-serif';
    ctx.fillText(title, marginX, 126);
    const titleW = ctx.measureText(title).width;

    const scopeLabel = scope === 'all' ? 'All' : 'Top 3';
    ctx.font = '600 20px Inter, system-ui, sans-serif';
    const scopeTextW = ctx.measureText(scopeLabel).width;
    const scopePillW = scopeTextW + 32;
    const scopePillX = marginX + titleW + 20;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(scopePillX, 92, scopePillW, 40, 20);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#CBD5E1';
    ctx.fillText(scopeLabel, scopePillX + 16, 119);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 25px Inter, system-ui, sans-serif';
    ctx.fillText(periodLabel, marginX, 166);

    const pillW = 230;
    const pillX = W - marginX - pillW;
    ctx.fillStyle = 'rgba(59, 130, 246, 0.16)';
    ctx.beginPath();
    ctx.roundRect(pillX, 90, pillW, 44, 22);
    ctx.fill();
    ctx.fillStyle = '#60A5FA';
    ctx.font = 'bold 20px Inter, system-ui, sans-serif';
    ctx.fillText('STUDY LEAGUE', pillX + 30, 119);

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
      subFontSize = 24,
      subColor = '#E2E8F0'
    ) => {
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 22);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#94A3B8';
      ctx.font = '700 16px Inter, system-ui, sans-serif';
      ctx.fillText(label, x + 26, y + 34);

      ctx.fillStyle = accent;
      const valFontSize = val.length >= 6 ? 34 : 40;
      ctx.font = `bold ${valFontSize}px JetBrains Mono, monospace`;
      ctx.fillText(val, x + 26, y + 92);
      const valWidth = ctx.measureText(val).width;

      const subX = x + 26 + valWidth + 18;
      const maxSubW = x + w - 22 - subX;
      if (maxSubW > 20) {
        ctx.fillStyle = subColor;
        ctx.font = `600 ${subFontSize}px Plus Jakarta Sans, Inter, system-ui, sans-serif`;
        const lines = splitTwoLines(ctx, sub, maxSubW);
        if (lines.length === 1) {
          ctx.fillText(lines[0], subX, y + 90);
        } else {
          ctx.fillText(lines[0], subX, y + 66);
          ctx.fillText(lines[1], subX, y + 96);
        }
      }
    };

    const kpiGap = 24;
    const boxW = (innerW - kpiGap * 2) / 3;
    const boxH = 122;
    const boxY = 204;

    drawKpiBox(
      marginX,
      boxY,
      boxW,
      boxH,
      isSingleDay ? 'REPORTED' : 'ACTIVE',
      `${reportedCount}/${entries.length}`,
      isSingleDay ? `${hitTargetCount} hit target hours` : `${entries.length} in group`,
      '#34D399',
      22,
      '#CBD5E1'
    );

    drawKpiBox(
      marginX + boxW + kpiGap,
      boxY,
      boxW,
      boxH,
      'TOP HOURS',
      topHoursEntry ? formatHoursToHrMin(Number(topHoursEntry.period_hours)) : '0h',
      topHoursEntry ? topHoursEntry.full_name : 'No reports',
      '#60A5FA',
      25,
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
        25,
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
        24,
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
      const colGap = 56;
      const colW = (innerW - colGap) / 2;
      const leftX = marginX;
      const rightX = marginX + colW + colGap;

      ctx.fillStyle = '#E2E8F0';
      ctx.font = 'bold 30px Plus Jakarta Sans, Inter, system-ui, sans-serif';
      ctx.fillText('By Hours', leftX, 396);
      ctx.fillText('By Target %', rightX, 396);

      // Subtle vertical divider between the two tables
      const dividerX = marginX + colW + colGap / 2;
      const dividerBottom = listTopY + count * rowStep - (rowStep - rowHeight);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(dividerX, 368);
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
          ctx.roundRect(colX, y, colW, rowHeight, 22);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = st.rankColor;
          ctx.font = isCompactAll ? 'bold 30px JetBrains Mono, monospace' : 'bold 34px JetBrains Mono, monospace';
          ctx.fillText(`#${entry.rank}`, colX + 24, y + (isCompactAll ? 68 : 82));

          const isSickZero = isSingleDay && hrs <= 0 && entry.is_sick_today;
          const missedDays = entry.consecutive_missed_days ?? 0;
          const metricText = isMissedYesterday
            ? missedDays > 0
              ? `${missedDays}d missed`
              : 'No report'
            : isSickZero
              ? 'Sick Day'
              : metricMode === 'hours'
                ? formatHoursToHrMin(hrs)
                : `${entry.completion_pct ?? 0}%`;

          const targetSubText =
            !isMissedYesterday && !isSickZero && metricMode === 'hours' && entry.daily_target_hours
              ? `/ ${formatHoursToHrMin(Number(entry.daily_target_hours))}`
              : null;

          ctx.font = isMissedYesterday || isSickZero
            ? isCompactAll
              ? '600 23px Inter, system-ui, sans-serif'
              : '600 25px Inter, system-ui, sans-serif'
            : isCompactAll
              ? 'bold 28px JetBrains Mono, monospace'
              : 'bold 32px JetBrains Mono, monospace';
          ctx.fillStyle = isMissedYesterday
            ? '#FB7185'
            : isSickZero
              ? '#38BDF8'
              : metricMode === 'pct' && (entry.completion_pct ?? 0) >= 100
                ? '#34D399'
                : '#FFFFFF';
          const metricMetrics = ctx.measureText(metricText);
          const metricY = targetSubText ? y + (isCompactAll ? 52 : 62) : y + (isCompactAll ? 68 : 82);
          ctx.fillText(metricText, colX + colW - 24 - metricMetrics.width, metricY);

          let rightBlockW = metricMetrics.width;
          if (targetSubText) {
            ctx.fillStyle = '#94A3B8';
            ctx.font = isCompactAll ? '500 20px JetBrains Mono, monospace' : '500 22px JetBrains Mono, monospace';
            const subMetrics = ctx.measureText(targetSubText);
            rightBlockW = Math.max(rightBlockW, subMetrics.width);
            ctx.fillText(targetSubText, colX + colW - 24 - subMetrics.width, y + (isCompactAll ? 86 : 102));
          }

          const showSickBadge = isSingleDay && entry.is_sick_today && !isMissedYesterday;
          const sickBadgeRadius = isCompactAll ? 17 : 19;
          const sickReserve = showSickBadge ? sickBadgeRadius * 2 + 16 : 0;

          if (showSickBadge) {
            const cx = colX + colW - 24 - rightBlockW - 16 - sickBadgeRadius;
            const cy = y + rowHeight / 2;
            ctx.save();
            ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, cy, sickBadgeRadius, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Bold thermometer icon
            ctx.strokeStyle = '#38BDF8';
            ctx.fillStyle = '#38BDF8';
            ctx.lineWidth = 3;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(cx, cy - 10);
            ctx.lineTo(cx, cy + 4);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(cx, cy + 7, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          const nameMaxW = colW - 96 - rightBlockW - 26 - sickReserve;
          const nameY = y + (isCompactAll ? 52 : 62);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = isCompactAll ? 'bold 28px Inter, system-ui, sans-serif' : 'bold 32px Inter, system-ui, sans-serif';
          const fittedName = fitText(ctx, entry.full_name, nameMaxW);
          ctx.fillText(fittedName, colX + 96, nameY);

          ctx.fillStyle = '#94A3B8';
          ctx.font = isCompactAll ? '500 21px Inter, system-ui, sans-serif' : '500 23px Inter, system-ui, sans-serif';
          ctx.fillText(
            fitText(ctx, `${entry.target_exam} · ${entry.current_streak}d`, nameMaxW),
            colX + 96,
            y + (isCompactAll ? 86 : 102)
          );
        });
      };

      drawColumn(visibleHours, leftX, 'hours');
      drawColumn(visiblePct, rightX, 'pct');
    } else {
      ctx.fillStyle = '#E2E8F0';
      ctx.font = 'bold 30px Plus Jakarta Sans, Inter, system-ui, sans-serif';
      ctx.fillText('Standings', marginX, 396);

      const avgDays =
        mode === 'weekly'
          ? 7
          : mode === 'monthly'
            ? 30
            : null;

      visibleHours.forEach((entry, i) => {
        const y = listTopY + i * rowStep;
        const st = i < 3 ? tierStyles[i] : neutralStyle;
        const hrs = Number(entry.period_hours);

        ctx.fillStyle = st.bg;
        ctx.strokeStyle = st.border;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(marginX, y, innerW, rowHeight, 24);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = st.rankColor;
        ctx.font = isCompactAll ? 'bold 34px JetBrains Mono, monospace' : 'bold 38px JetBrains Mono, monospace';
        ctx.fillText(`#${entry.rank}`, marginX + 32, y + (isCompactAll ? 72 : 84));

        ctx.fillStyle = '#FFFFFF';
        ctx.font = isCompactAll ? 'bold 33px Inter, system-ui, sans-serif' : 'bold 36px Inter, system-ui, sans-serif';
        ctx.fillText(fitText(ctx, entry.full_name, 500), marginX + 132, y + (isCompactAll ? 56 : 66));

        ctx.fillStyle = '#94A3B8';
        ctx.font = isCompactAll ? '500 23px Inter, system-ui, sans-serif' : '500 25px Inter, system-ui, sans-serif';
        ctx.fillText(`${entry.target_exam} · ${entry.current_streak}d streak`, marginX + 132, y + (isCompactAll ? 92 : 106));

        const hrsText = avgDays
          ? `${formatHoursToHrMin(hrs)} | ${formatHoursToHrMin(hrs / avgDays)}/d`
          : formatHoursToHrMin(hrs);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = isCompactAll ? 'bold 30px JetBrains Mono, monospace' : 'bold 33px JetBrains Mono, monospace';
        const metrics = ctx.measureText(hrsText);
        ctx.fillText(hrsText, W - marginX - 32 - metrics.width, y + (isCompactAll ? 72 : 84));
      });
    }

    // Footer
    ctx.fillStyle = '#64748B';
    ctx.font = '500 23px Inter, system-ui, sans-serif';
    ctx.fillText('Consistency compounds. Keep showing up.', marginX, H - 72);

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

  const whatsappCaption = useMemo(() => {
    let headerText = periodLabel;
    if (isSingleDay && activeDate) {
      const [y, m, d] = activeDate.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      const dateStr = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'UTC',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(dt);
      const weekday = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'UTC',
        weekday: 'long',
      }).format(dt);
      headerText = `${dateStr} (${weekday})`;
    }

    const lines: string[] = [`📊  \`\`\`Study Leaderboard - ${headerText}\`\`\``];

    if (isSingleDay) {
      const topHours = hoursRanked.find((e) => Number(e.period_hours) > 0) ?? null;
      const topPct = pctRanked.find((e) => (e.completion_pct ?? 0) > 0) ?? null;
      const sickList = entries.filter((e) => e.is_sick_today);
      const noReportList = entries.filter(
        (e) => Number(e.period_hours) <= 0 && !e.is_sick_today
      );

      if (topHours || topPct) {
        lines.push('', '🏆 *Top Performers*');
        if (topHours) {
          lines.push(
            `⏱️ ${topHours.full_name} - *${formatHoursToHrMin(Number(topHours.period_hours))} Study Time*`
          );
        }
        if (topPct) {
          lines.push(`🎯 ${topPct.full_name} - *${topPct.completion_pct}% Completion*`);
        }
      }

      if (sickList.length > 0) {
        lines.push('', '🌡️ *Sick/Busy Day*');
        sickList.forEach((e) => {
          const hrs = Number(e.period_hours);
          lines.push(`🩹 ${e.full_name} - *${hrs > 0 ? formatHoursToHrMin(hrs) : '0h'}*`);
        });
      }

      if (noReportList.length > 0) {
        lines.push('', '🔍 *Not Reported*');
        noReportList.forEach((e) => {
          const missed = e.consecutive_missed_days ?? 0;
          lines.push(
            missed > 0
              ? `⚠️ ${e.full_name} - *Since ${missed} ${missed === 1 ? 'day' : 'days'}*`
              : `⚠️ ${e.full_name} - *Not reported*`
          );
        });
      }
    } else {
      const activeTop = hoursRanked.filter((e) => Number(e.period_hours) > 0).slice(0, 3);
      const inactive = hoursRanked.filter((e) => Number(e.period_hours) <= 0);

      if (activeTop.length > 0) {
        lines.push('', '🏆 *Top Performers*');
        activeTop.forEach((e) => {
          lines.push(
            `⏱️ #${e.rank} ${e.full_name} - *${formatHoursToHrMin(Number(e.period_hours))} Study Time*`
          );
        });
      }

      if (inactive.length > 0) {
        lines.push('', '🔍 *Not Reported*');
        inactive.forEach((e) => {
          lines.push(`⚠️ ${e.full_name}`);
        });
      }
    }

    return lines.join('\n');
  }, [entries, hoursRanked, pctRanked, isSingleDay, periodLabel, activeDate]);

  if (!open) return null;

  const exportFilename = `study-league-${fileSlug}${scope === 'all' ? '-all' : ''}.png`;

  const handleCopyCaption = async (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(whatsappCaption);
      } else {
        const ta = document.createElement('textarea');
        ta.value = whatsappCaption;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedCaption(true);
      setTimeout(() => setCopiedCaption(false), 2000);
    } catch {
      // ignore clipboard failures
    }
  };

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
        text: whatsappCaption,
        files: [file],
      });
    } catch {
      // user cancelled or unsupported
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className="glass-card animate-modal-pop w-full max-w-4xl rounded-2xl p-5 sm:p-6">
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
          <div className="mt-3 max-h-[52vh] overflow-y-auto rounded-xl border border-white/10">
            <img src={dataUrl} alt={`${title} Preview`} className="w-full h-auto block" />
          </div>
        )}

        {/* WhatsApp Caption */}
        <div className="mt-3 rounded-xl border border-white/10 bg-[#0A0D14] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              WhatsApp Caption
            </span>
            <button
              type="button"
              onClick={handleCopyCaption}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/[0.08] transition-colors"
            >
              {copiedCaption ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-slate-400" />
                  <span>Copy Caption</span>
                </>
              )}
            </button>
          </div>
          <pre className="mt-2 max-h-32 overflow-y-auto whitespace-pre-wrap font-mono-num text-xs leading-relaxed text-slate-300 select-text">
            {whatsappCaption}
          </pre>
        </div>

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
