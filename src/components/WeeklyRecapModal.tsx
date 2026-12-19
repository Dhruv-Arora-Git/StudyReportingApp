import { useEffect, useRef, useState } from 'react';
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

  const totalHours = Math.round(entries.reduce((s, e) => s + Number(e.period_hours), 0) * 100) / 100;
  const visibleEntries = scope === 'all' ? entries : entries.slice(0, 3);
  const longestStreakEntry = [...entries].sort((a, b) => b.current_streak - a.current_streak)[0];
  const isSingleDay = mode === 'daily' || mode === 'yesterday';

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isCompactAll = scope === 'all' && visibleEntries.length > 3;
    const rowHeight = isCompactAll ? 88 : 102;
    const rowStep = isCompactAll ? 104 : 124;

    const W = 1080;
    const H = isCompactAll ? Math.max(1080, 570 + visibleEntries.length * rowStep + 130) : 1080;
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

    const mintGlow = ctx.createRadialGradient(900, 960, 20, 900, 960, 480);
    mintGlow.addColorStop(0, 'rgba(16, 185, 129, 0.12)');
    mintGlow.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = mintGlow;
    ctx.fillRect(0, 0, W, H);

    // Outer card border
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(48, 48, W - 96, H - 96, 36);
    ctx.stroke();

    // Header pill
    ctx.fillStyle = 'rgba(59, 130, 246, 0.16)';
    ctx.beginPath();
    ctx.roundRect(96, 100, 260, 48, 24);
    ctx.fill();
    ctx.fillStyle = '#60A5FA';
    ctx.font = 'bold 22px Inter, system-ui, sans-serif';
    ctx.fillText('STUDY LEAGUE', 132, 132);

    // Title & Period Label
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 60px Plus Jakarta Sans, Inter, system-ui, sans-serif';
    ctx.fillText(title, 96, 224);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 28px Inter, system-ui, sans-serif';
    ctx.fillText(periodLabel, 96, 272);

    // Group Total & Longest Streak KPI boxes
    const drawBox = (x: number, y: number, w: number, h: number, label: string, val: string, accent: string) => {
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 24);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 22px Inter, system-ui, sans-serif';
      ctx.fillText(label, x + 32, y + 48);

      ctx.fillStyle = accent;
      ctx.font = 'bold 48px JetBrains Mono, monospace';
      ctx.fillText(val, x + 32, y + 112);
    };

    drawBox(96, 324, 424, 150, 'GROUP TOTAL HOURS', `${formatHours(totalHours)} hrs`, '#34D399');
    drawBox(
      560,
      324,
      424,
      150,
      'TOP ACTIVE STREAK',
      longestStreakEntry ? `${longestStreakEntry.current_streak} days` : '0 days',
      '#FBBF24'
    );

    if (longestStreakEntry) {
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '500 20px Inter, system-ui, sans-serif';
      ctx.fillText(longestStreakEntry.full_name, 592, 456);
    }

    // Leaderboard Section
    const scopeSuffix = scope === 'all' ? 'STANDINGS' : 'TOP 3';
    const sectionHeading =
      mode === 'daily'
        ? `TODAY ${scopeSuffix}`
        : mode === 'yesterday'
          ? `YESTERDAY ${scopeSuffix}`
          : `${mode.toUpperCase()} ${scopeSuffix}`;
    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 22px Inter, system-ui, sans-serif';
    ctx.fillText(sectionHeading, 96, 540);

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

    visibleEntries.forEach((entry, i) => {
      const y = 570 + i * rowStep;
      const st = i < 3 ? tierStyles[i] : neutralStyle;
      const hrs = Number(entry.period_hours);
      const isMissedYesterday = mode === 'yesterday' && hrs <= 0 && !entry.is_sick_today;

      ctx.fillStyle = st.bg;
      ctx.strokeStyle = st.border;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(96, y, W - 192, rowHeight, 22);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = st.rankColor;
      ctx.font = isCompactAll ? 'bold 28px JetBrains Mono, monospace' : 'bold 34px JetBrains Mono, monospace';
      ctx.fillText(`#${entry.rank}`, 128, y + (isCompactAll ? 54 : 62));

      ctx.fillStyle = '#FFFFFF';
      ctx.font = isCompactAll ? 'bold 28px Inter, system-ui, sans-serif' : 'bold 32px Inter, system-ui, sans-serif';
      ctx.fillText(entry.full_name.slice(0, 21), 216, y + (isCompactAll ? 46 : 54));

      ctx.fillStyle = '#94A3B8';
      ctx.font = isCompactAll ? '500 20px Inter, system-ui, sans-serif' : '500 22px Inter, system-ui, sans-serif';
      ctx.fillText(`${entry.target_exam} · ${entry.current_streak}d streak`, 216, y + (isCompactAll ? 74 : 86));

      const hrsText =
        isSingleDay && entry.daily_target_hours
          ? `${formatHours(hrs)}/${formatHours(Number(entry.daily_target_hours))}h`
          : `${formatHours(hrs)} hrs`;
      ctx.fillStyle = '#FFFFFF';
      ctx.font = isCompactAll ? 'bold 28px JetBrains Mono, monospace' : 'bold 32px JetBrains Mono, monospace';
      const metrics = ctx.measureText(hrsText);
      ctx.fillText(hrsText, W - 128 - metrics.width, y + (isCompactAll ? 46 : 56));

      if (isMissedYesterday) {
        const missedText = 'No report';
        ctx.fillStyle = '#FB7185';
        ctx.font = isCompactAll ? '600 19px Inter, system-ui, sans-serif' : '600 21px Inter, system-ui, sans-serif';
        const missedMetrics = ctx.measureText(missedText);
        ctx.fillText(missedText, W - 128 - missedMetrics.width, y + (isCompactAll ? 74 : 86));
      } else if (isSingleDay && entry.completion_pct != null) {
        const pctText = `${entry.completion_pct}%`;
        ctx.fillStyle = '#34D399';
        ctx.font = isCompactAll ? '600 20px JetBrains Mono, monospace' : '600 22px JetBrains Mono, monospace';
        const pctMetrics = ctx.measureText(pctText);
        ctx.fillText(pctText, W - 128 - pctMetrics.width, y + (isCompactAll ? 74 : 86));
      }
    });

    // Footer
    ctx.fillStyle = '#64748B';
    ctx.font = '500 22px Inter, system-ui, sans-serif';
    ctx.fillText('Consistency compounds. Keep showing up.', 96, H - 96);

    setDataUrl(canvas.toDataURL('image/png'));
  }, [open, title, periodLabel, mode, isSingleDay, totalHours, visibleEntries, longestStreakEntry, scope]);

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
        text: `${title} (${periodLabel}): ${formatHours(totalHours)} hrs total!`,
        files: [file],
      });
    } catch {
      // user cancelled or unsupported
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className="glass-card animate-modal-pop w-full max-w-lg rounded-2xl p-5 sm:p-6">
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
