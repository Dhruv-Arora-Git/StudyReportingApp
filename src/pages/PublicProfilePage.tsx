import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Flame,
  Sparkles,
  Trophy,
  Clock,
  Award,
  BookOpen,
  Thermometer,
  Loader2,
  Pencil,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { fetchPublicProfile, updateOwnAvatarIcon } from '../lib/api';
import { formatHoursToHrMin, formatIstDateLabel, formatMinutesToHrMin } from '../lib/dateIst';
import { formatPrepCategory, formatSparks, getPerformanceTheme } from '../lib/gamification';
import { AVATAR_PRESETS, Avatar, getPresetForUser } from '../components/Avatar';
import { BadgeGlyph } from '../components/BadgeIcon';
import type { PublicProfileData } from '../types/database';

export function PublicProfilePage() {
  const { userId } = useParams<{ userId: string }>();
  const { profile: currentUser, refreshProfile } = useAuth();
  const { pushToast } = useToast();
  const [data, setData] = useState<PublicProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pickingIcon, setPickingIcon] = useState(false);
  const [savingIcon, setSavingIcon] = useState(false);

  const loadProfile = useCallback(() => {
    if (!userId) return;
    setLoading(true);
    setErrorMsg(null);
    fetchPublicProfile(userId)
      .then((res) => setData(res))
      .catch((err) => {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load student profile.');
      })
      .finally(() => setLoading(false));
  }, [userId]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-slate-400">
        <Loader2 className="h-7 w-7 animate-spin text-violet-400" />
        <p className="mt-3 text-xs">Loading student profile...</p>
      </div>
    );
  }

  if (errorMsg || !data) {
    return (
      <div className="rounded-2xl border border-rose-500/35 bg-rose-500/100/10 p-8 text-center">
        <p className="text-sm text-rose-200">{errorMsg ?? 'Student profile not found.'}</p>
        <Link
          to="/leaderboard"
          className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-violet-300 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Leaderboard
        </Link>
      </div>
    );
  }

  const { profile, current_rank, stats, badges, reports, sick_days } = data;
  const todayTheme = getPerformanceTheme(stats.today_hours, stats.today_target);
  const isOwnProfile = currentUser?.id === profile.id;
  const activePreset = getPresetForUser(profile.full_name, profile.avatar_url);

  const handleSelectIcon = async (iconId: string) => {
    if (!isOwnProfile) return;
    setSavingIcon(true);
    try {
      await updateOwnAvatarIcon(profile.id, iconId);
      await Promise.all([refreshProfile(), loadProfile()]);
      setPickingIcon(false);
      pushToast({ title: 'Profile icon updated', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Could not update icon',
        message: err instanceof Error ? err.message : 'Unknown error',
        variant: 'error',
      });
    } finally {
      setSavingIcon(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/leaderboard"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Leaderboard</span>
        </Link>
        {isOwnProfile && (
          <Link
            to="/profile"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/[0.08] transition-colors"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>Edit My Profile</span>
          </Link>
        )}
      </div>

      {/* Profile Header Card */}
      <div className="glass-card animate-fade-in-up rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="relative">
              <Avatar
                name={profile.full_name}
                avatarUrl={profile.avatar_url}
                color={profile.avatar_color}
                frame={profile.equipped_frame}
                size="xl"
              />
              {isOwnProfile && (
                <button
                  type="button"
                  onClick={() => setPickingIcon((v) => !v)}
                  className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-zinc-900 text-zinc-200 shadow-md hover:bg-zinc-800"
                  title="Change profile icon"
                  aria-label="Change profile icon"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
                  {profile.full_name}
                </h1>
                {profile.equipped_flair && (
                  <span className="rounded-full border border-violet-400/30 bg-violet-500/15 px-2.5 py-0.5 text-xs font-semibold text-violet-200">
                    {profile.equipped_flair}
                  </span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full border border-blue-500/30 bg-blue-500/15 px-2.5 py-0.5 font-medium text-blue-300">
                  {profile.target_exam}
                </span>
                <span className="rounded-full border border-white/[0.08] bg-white/[0.06] px-2.5 py-0.5 text-slate-300">
                  {formatPrepCategory(profile.prep_category)}
                </span>
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 font-mono-num text-emerald-300">
                  Target: {formatHoursToHrMin(Number(stats.today_target || profile.daily_target_hours))}/day
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl border border-white/[0.08] bg-[#0A0D14]/70 px-4 py-2.5 text-center">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Today Rank</p>
              <p className="mt-0.5 font-mono-num text-xl font-bold text-amber-600 flex items-center justify-center gap-1">
                <Trophy className="h-4 w-4" />
                {current_rank ? `#${current_rank}` : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-center">
              <p className="text-[10px] uppercase tracking-wider text-amber-200/80">Balance</p>
              <p className="mt-0.5 font-mono-num text-sm font-bold text-white flex items-center justify-center gap-1">
                <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                {formatSparks(profile.sparks_balance)}
              </p>
            </div>
          </div>
        </div>

        {isOwnProfile && pickingIcon && (
          <div className="mt-6 pt-5 border-t border-white/[0.08]">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Choose Your Profile Icon
            </p>
            <div className="mt-3 grid grid-cols-4 gap-2.5 sm:grid-cols-6 md:grid-cols-12">
              {AVATAR_PRESETS.map((preset) => {
                const Icon = preset.Icon;
                const selected = activePreset.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={savingIcon}
                    onClick={() => handleSelectIcon(preset.id)}
                    title={preset.label}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-2 transition-all ${
                      selected
                        ? 'border-emerald-400 bg-emerald-500/150/10'
                        : 'border-white/[0.08] bg-zinc-900/60 hover:border-white/25'
                    }`}
                  >
                    <div
                      style={{ background: `linear-gradient(135deg, ${preset.from}, ${preset.to})` }}
                      className="flex h-9 w-9 items-center justify-center rounded-full text-white"
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="text-[11px] text-zinc-300">{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Stats Grid: Daily, Weekly, Monthly, Total & Streaks */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Today</p>
          <p className={`mt-1.5 font-mono-num text-xl font-bold ${todayTheme.textClass}`}>
            {formatHoursToHrMin(stats.today_hours)} / {formatHoursToHrMin(stats.today_target)}
          </p>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">This Week</p>
          <p className="mt-1.5 font-mono-num text-xl font-bold text-white">
            {formatHoursToHrMin(stats.week_hours)}
          </p>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">This Month</p>
          <p className="mt-1.5 font-mono-num text-xl font-bold text-white">
            {formatHoursToHrMin(stats.month_hours)}
          </p>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Clock className="h-3 w-3 text-emerald-600" /> All-Time
          </p>
          <p className="mt-1.5 font-mono-num text-xl font-bold text-emerald-300">
            {formatHoursToHrMin(Number(profile.total_study_hours))}
          </p>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Flame className="h-3 w-3 text-amber-500" /> Current Streak
          </p>
          <p className="mt-1.5 font-mono-num text-xl font-bold text-amber-600">
            {profile.current_streak} days
          </p>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Longest Streak</p>
          <p className="mt-1.5 font-mono-num text-xl font-bold text-white">
            {profile.longest_streak} days
          </p>
        </div>
      </div>

      {/* Earned Badges Section */}
      <div className="glass-card rounded-2xl p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-blue-400" />
            <h2 className="font-display text-lg font-semibold text-white">
              Earned Achievement Badges ({badges.length})
            </h2>
          </div>
        </div>

        {badges.length === 0 ? (
          <p className="mt-4 text-xs text-slate-400">No achievement badges earned yet.</p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {badges.map((badge) => (
              <div
                key={badge.id}
                className="flex items-start gap-3 rounded-xl border border-white/[0.08] bg-[#0A0D14]/70 p-3.5"
              >
                <BadgeGlyph iconKey={badge.icon_key} category={badge.category} size="md" />
                <div className="min-w-0">
                  <p className="font-display text-xs font-bold tracking-wide text-white">
                    {badge.name}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">{badge.description}</p>
                  <p className="mt-1 text-[10px] font-medium text-blue-400">
                    Earned {formatIstDateLabel(badge.earned_date)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent Study Report History & Sick Days */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="glass-card rounded-2xl p-6 lg:col-span-2">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-blue-400" />
            <h2 className="font-display text-lg font-semibold text-white">Recent Study Reports</h2>
          </div>

          {reports.length === 0 ? (
            <p className="mt-4 text-xs text-slate-400">No study sessions logged yet.</p>
          ) : (
            <div className="mt-4 divide-y divide-white/[0.06] max-h-[480px] overflow-y-auto pr-1">
              {reports.map((r) => (
                <div key={r.id} className="py-3 first:pt-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white">{r.subject}</span>
                      <span className="rounded bg-white/[0.06] px-2 py-0.5 font-mono-num text-[11px] text-slate-400">
                        {formatIstDateLabel(r.study_date)}
                      </span>
                    </div>
                    <span className="font-mono-num text-xs font-semibold text-emerald-300">
                      {formatMinutesToHrMin(r.duration_minutes)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400 whitespace-pre-line">{r.description}</p>
                  {r.notes && <p className="mt-1 text-xs text-emerald-300">Achievement: {r.notes}</p>}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-card rounded-2xl p-6">
          <div className="flex items-center gap-2">
            <Thermometer className="h-5 w-5 text-sky-600" />
            <h2 className="font-display text-lg font-semibold text-white">Approved Sick Days</h2>
          </div>
          {sick_days.length === 0 ? (
            <p className="mt-4 text-xs text-slate-400">No sick days declared.</p>
          ) : (
            <div className="mt-4 space-y-2">
              {sick_days.map((sd) => (
                <div
                  key={sd.id}
                  className="flex items-center justify-between rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs"
                >
                  <span className="font-medium text-sky-200">{formatIstDateLabel(sd.sick_date)}</span>
                  <span className="text-[11px] text-sky-300">Streak Preserved</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
