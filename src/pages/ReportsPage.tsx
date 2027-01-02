import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  PlusCircle,
  Pencil,
  Trash2,
  Thermometer,
  Clock,
  Calendar,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Save,
  Lock,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  createStudyReport,
  declareSickDay,
  deleteStudyReport,
  fetchAppSettings,
  fetchDailyAchievement,
  fetchMyReports,
  fetchMySickDays,
  fetchUserEarnedBadges,
  submitYesterdayStudyReport,
  updateStudyReport,
  upsertDailyAchievement,
} from '../lib/api';
import {
  formatHoursToHrMin,
  formatIstDateLabel,
  formatMinutesToHrMin,
  getCurrentTimeIst,
  getTodayIst,
  shiftIstDate,
} from '../lib/dateIst';
import { StudyTimer } from '../components/StudyTimer';
import type { AppSettings, SickDay, StudyReport } from '../types/database';

export function ReportsPage() {
  const { profile, refreshProfile } = useAuth();
  const { pushToast } = useToast();

  const todayIst = getTodayIst();
  const yesterdayIst = shiftIstDate(todayIst, -1);

  const [reports, setReports] = useState<StudyReport[]>([]);
  const [sickDays, setSickDays] = useState<SickDay[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);

  // Standalone Today's Achievements (1 editable summary per day)
  const [dailyAchievementText, setDailyAchievementText] = useState('');
  const [savingAchievement, setSavingAchievement] = useState(false);

  // Study report form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [reportDayMode, setReportDayMode] = useState<'today' | 'yesterday'>('today');
  const [studyDate, setStudyDate] = useState(todayIst);
  const [hoursInput, setHoursInput] = useState('0');
  const [minutesInput, setMinutesInput] = useState('0');
  const [sessionTime, setSessionTime] = useState(getCurrentTimeIst());
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Sick day form state
  const [sickReason, setSickReason] = useState('');
  const [submittingSick, setSubmittingSick] = useState(false);

  const loadData = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [repData, sickData, appSet, dayAch] = await Promise.all([
        fetchMyReports(profile.id, 150),
        fetchMySickDays(profile.id),
        fetchAppSettings(),
        fetchDailyAchievement(profile.id, todayIst),
      ]);
      setReports(repData);
      setSickDays(sickData);
      setSettings(appSet);
      setDailyAchievementText(dayAch?.content ?? '');
    } catch (err) {
      pushToast({
        title: 'Error loading reports',
        message: err instanceof Error ? err.message : 'Unable to fetch data',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [profile, todayIst, pushToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Unique saved subjects from user's past reports
  const savedSubjects = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const r of reports) {
      const subj = r.subject.trim();
      if (!subj || subj.toLowerCase() === 'general study') continue;
      const key = subj.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(subj);
        if (list.length >= 8) break;
      }
    }
    return list;
  }, [reports]);

  if (!profile) return null;

  const totalMinutesInput = (Number(hoursInput) || 0) * 60 + (Number(minutesInput) || 0);
  const todayReports = reports.filter((r) => r.study_date === todayIst);
  const todayTotalMinutes = todayReports.reduce((sum, r) => sum + r.duration_minutes, 0);
  const todayTotalHours = Math.round((todayTotalMinutes / 60) * 100) / 100;
  const yesterdayTotalMinutes = reports
    .filter((r) => r.study_date === yesterdayIst)
    .reduce((sum, r) => sum + r.duration_minutes, 0);
  const isTodaySick = sickDays.some((sd) => sd.sick_date === todayIst && sd.status === 'approved');

  const editWindowHours = settings?.report_edit_window_hours ?? 48;

  const canEditOrDelete = (report: StudyReport) => {
    if (profile.role === 'admin') return true;
    const createdMs = new Date(report.created_at).getTime();
    return Date.now() - createdMs <= editWindowHours * 3600 * 1000;
  };

  const resetForm = () => {
    setEditingId(null);
    setReportDayMode('today');
    setStudyDate(todayIst);
    setHoursInput('0');
    setMinutesInput('0');
    setSessionTime(getCurrentTimeIst());
    setSubject('');
    setDescription('');
  };

  const addQuickMinutes = (deltaMins: number) => {
    const nextTotal = Math.min(1440, Math.max(0, totalMinutesInput + deltaMins));
    setHoursInput(String(Math.floor(nextTotal / 60)));
    setMinutesInput(String(nextTotal % 60));
  };

  const handleSaveDailyAchievement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAchievement(true);
    try {
      await upsertDailyAchievement(profile.id, todayIst, dailyAchievementText);
      pushToast({
        title: "Today's achievements saved",
        message: 'Shown on your Today leaderboard card.',
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Could not save achievements',
        message: err instanceof Error ? err.message : 'Run migration 005 in Supabase SQL Editor first.',
        variant: 'error',
      });
    } finally {
      setSavingAchievement(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    const hoursNum = Number(hoursInput);
    const minsNum = Number(minutesInput);
    if (
      !Number.isInteger(hoursNum) ||
      hoursNum < 0 ||
      hoursNum > 18 ||
      !Number.isInteger(minsNum) ||
      minsNum < 0 ||
      minsNum > 59
    ) {
      pushToast({
        title: 'Invalid duration',
        message: 'Hours must be 0–18 and Minutes must be 0–59.',
        variant: 'error',
      });
      return;
    }

    if (totalMinutesInput <= 0 || totalMinutesInput > 1080) {
      pushToast({
        title: 'Invalid duration',
        message: 'Study duration must be between 1 minute and 18 hours (1080 minutes).',
        variant: 'error',
      });
      return;
    }

    const existingForSelectedDay =
      reportDayMode === 'yesterday' ? yesterdayTotalMinutes : todayTotalMinutes;

    if (!editingId && existingForSelectedDay + totalMinutesInput > 1080) {
      pushToast({
        title: 'Daily limit reached',
        message: `Total study duration for ${reportDayMode} cannot exceed 18 hours (1080 minutes).`,
        variant: 'error',
      });
      return;
    }

    if (!editingId && reportDayMode === 'yesterday' && profile.sparks_balance < 50) {
      pushToast({
        title: 'Insufficient SPARKS',
        message: `Logging for yesterday costs 50 SPARKS (you have ${profile.sparks_balance} SPARKS).`,
        variant: 'error',
      });
      return;
    }

    const finalSubject = subject.trim() || 'General Study';
    const finalDescription = description.trim() || 'Study session';

    setSubmitting(true);
    try {
      const beforeBadges = await fetchUserEarnedBadges(profile.id);
      const beforeIds = new Set(beforeBadges.map((b) => b.id));

      if (editingId) {
        await updateStudyReport(editingId, {
          study_date: studyDate,
          duration_minutes: totalMinutesInput,
          subject: finalSubject,
          description: finalDescription,
          session_time: `${sessionTime}:00`,
        });
        pushToast({ title: 'Study report updated', variant: 'success' });
      } else if (reportDayMode === 'yesterday') {
        const activeYesterdayDate = shiftIstDate(getTodayIst(), -1);
        await submitYesterdayStudyReport({
          duration_minutes: totalMinutesInput,
          subject: finalSubject,
          description: finalDescription,
          session_time: `${sessionTime}:00`,
        });
        pushToast({
          title: 'Yesterday report logged!',
          message: `Added ${formatMinutesToHrMin(totalMinutesInput)} for ${formatIstDateLabel(activeYesterdayDate)} (-50 SPARKS fee, 0 SPARKS earned, streak recalculated).`,
          variant: 'success',
        });
      } else {
        const activeStudyDate = getTodayIst();
        await createStudyReport({
          user_id: profile.id,
          study_date: activeStudyDate,
          duration_minutes: totalMinutesInput,
          subject: finalSubject,
          description: finalDescription,
          session_time: `${sessionTime}:00`,
        });
        pushToast({
          title: 'Study session logged!',
          message: `Added ${formatMinutesToHrMin(totalMinutesInput)} for ${formatIstDateLabel(activeStudyDate)}.`,
          variant: 'success',
        });
      }

      await Promise.all([loadData(), refreshProfile()]);

      const afterBadges = await fetchUserEarnedBadges(profile.id);
      const unlocked = afterBadges.filter((b) => !beforeIds.has(b.id));
      for (const badge of unlocked) {
        pushToast({
          title: `Badge Unlocked: ${badge.name}!`,
          message: badge.description,
          variant: 'badge',
        });
      }

      resetForm();
    } catch (err) {
      pushToast({
        title: 'Submission blocked',
        message: err instanceof Error ? err.message : 'Unable to save study report',
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditClick = (report: StudyReport) => {
    setEditingId(report.id);
    setStudyDate(report.study_date);
    setHoursInput(String(Math.floor(report.duration_minutes / 60)));
    setMinutesInput(String(report.duration_minutes % 60));
    setSessionTime(report.session_time.slice(0, 5));
    setSubject(report.subject);
    setDescription(report.description);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteClick = async (reportId: string) => {
    if (!window.confirm('Delete this study report? Your SPARKS and streak will recalculate automatically.')) {
      return;
    }
    try {
      await deleteStudyReport(reportId);
      await Promise.all([loadData(), refreshProfile()]);
      pushToast({ title: 'Study report deleted', variant: 'info' });
    } catch (err) {
      pushToast({
        title: 'Could not delete report',
        message: err instanceof Error ? err.message : 'Unknown error',
        variant: 'error',
      });
    }
  };

  const handleDeclareSickDay = async (e: React.FormEvent) => {
    e.preventDefault();
    const activeSickDate = getTodayIst();
    setSubmittingSick(true);
    try {
      await declareSickDay({
        user_id: profile.id,
        sick_date: activeSickDate,
        reason: sickReason,
      });
      setSickReason('');
      await Promise.all([loadData(), refreshProfile()]);
      pushToast({
        title: 'Sick Day Recorded',
        message: `Your streak is preserved for ${formatIstDateLabel(activeSickDate)} with no penalty.`,
        variant: 'info',
      });
    } catch (err) {
      pushToast({
        title: 'Cannot mark Sick Day',
        message: err instanceof Error ? err.message : 'Unknown error',
        variant: 'error',
      });
    } finally {
      setSubmittingSick(false);
    }
  };

  const groupedByDate = reports.reduce<Record<string, StudyReport[]>>((acc, rep) => {
    if (!acc[rep.study_date]) acc[rep.study_date] = [];
    acc[rep.study_date].push(rep);
    return acc;
  }, {});
  const sortedDates = Object.keys(groupedByDate).sort((a, b) => (a > b ? -1 : 1));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">Study Reporting</h1>
          <p className="mt-1 text-sm text-slate-400">
            Start the timer or log a quick session. Totals, SPARKS &amp; leaderboard update automatically.
          </p>
        </div>
        <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-[#0A0D14] px-4 py-2.5 text-sm shadow-2xs">
          <Clock className="h-4 w-4 text-blue-400" />
          <span className="text-slate-400">Today&apos;s Total:</span>
          <span className="font-mono-num font-bold text-white">
            {formatHoursToHrMin(todayTotalHours)} / {formatHoursToHrMin(Number(profile.daily_target_hours))}
          </span>
        </div>
      </div>

      {isTodaySick && (
        <div className="flex items-center gap-3 rounded-2xl border border-sky-500/30 bg-sky-500/10 p-4 text-sm text-sky-100">
          <Thermometer className="h-5 w-5 shrink-0 text-sky-600" />
          <div>
            <p className="font-semibold">Sick Day active for today ({formatIstDateLabel(todayIst)})</p>
            <p className="text-xs text-sky-200">
              Your streak is preserved and you will not receive a missed-report penalty. Any study hours you log today still count toward your total and the leaderboard.
            </p>
          </div>
        </div>
      )}

      {/* Top Row: Live Timer + Standalone Daily Achievements */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <StudyTimer
          onApplyDuration={({ hours, minutes, sessionTimeIst }) => {
            setHoursInput(String(hours));
            setMinutesInput(String(minutes));
            setSessionTime(sessionTimeIst);
            pushToast({
              title: 'Timer applied to form',
              message: `Filled ${formatMinutesToHrMin(hours * 60 + minutes)} starting at ${sessionTimeIst} IST.`,
              variant: 'info',
            });
          }}
        />

        <form onSubmit={handleSaveDailyAchievement} className="glass-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-emerald-600" />
                <h2 className="font-display text-sm sm:text-base font-semibold text-white">
                  Today&apos;s Achievements <span className="text-xs font-normal text-slate-400">(optional)</span>
                </h2>
              </div>
              <span className="text-[11px] text-slate-400">{formatIstDateLabel(todayIst)}</span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              One editable summary for today — shown on the Today &amp; Yesterday leaderboard.
            </p>
            <input
              type="text"
              maxLength={1500}
              value={dailyAchievementText}
              onChange={(e) => setDailyAchievementText(e.target.value)}
              placeholder="e.g. Finished Linear Algebra PYQs, scored 78% in mock test"
              className="mt-3 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="mt-3 flex justify-end">
            <button
              type="submit"
              disabled={savingAchievement}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-100 disabled:opacity-60 transition-colors"
            >
              {savingAchievement ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              <span>Save Achievements</span>
            </button>
          </div>
        </form>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Study Report Form */}
        <div className="glass-card animate-fade-in-up rounded-2xl p-6 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">
              {editingId ? 'Edit Study Session' : 'Log Study Session'}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-medium text-slate-400 hover:text-white"
              >
                Cancel edit
              </button>
            )}
          </div>

          <form onSubmit={handleSubmitReport} className="mt-4 space-y-4">
            {!editingId && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#0A0D14]/70 p-2">
                <div className="inline-flex rounded-lg bg-[#121722] p-0.5 border border-white/[0.06] text-xs">
                  <button
                    type="button"
                    onClick={() => setReportDayMode('today')}
                    className={`rounded-md px-3 py-1.5 font-semibold transition-colors ${
                      reportDayMode === 'today'
                        ? 'bg-blue-500 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Today ({formatIstDateLabel(todayIst)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportDayMode('yesterday')}
                    className={`rounded-md px-3 py-1.5 font-semibold transition-colors ${
                      reportDayMode === 'yesterday'
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Yesterday (-50 SPARKS)
                  </button>
                </div>
                <span className="text-[11px] text-slate-400 px-1">
                  Balance: <span className="font-mono-num font-semibold text-amber-300">{profile.sparks_balance} SPARKS</span>
                </span>
              </div>
            )}

            {!editingId && reportDayMode === 'yesterday' && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                <p className="font-semibold">
                  Late Report for {formatIstDateLabel(yesterdayIst)} · Costs 50 SPARKS
                </p>
                <p className="mt-0.5 text-amber-200/80">
                  No SPARKS are awarded for yesterday&apos;s report, but your hours are recorded and your streak remains intact if total hours meet 50% of your target.
                </p>
              </div>
            )}

            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
              <div className="col-span-3 sm:col-span-1">
                <span className="block text-xs font-medium text-slate-300">
                  Study Date (IST)
                </span>
                <div
                  className="mt-1.5 flex w-full items-center justify-between rounded-xl border border-white/[0.08] bg-[#0A0D14]/80 px-3 py-2 text-sm text-slate-200"
                  aria-label="Locked study date"
                >
                  <span className="font-medium">
                    {formatIstDateLabel(
                      editingId
                        ? studyDate
                        : reportDayMode === 'yesterday'
                          ? yesterdayIst
                          : todayIst
                    )}
                  </span>
                  <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  {reportDayMode === 'yesterday' && !editingId
                    ? 'Yesterday late log (-50 SPARKS)'
                    : "Locked to today's study day (resets 3:00 AM IST)"}
                </p>
              </div>

              <div>
                <label htmlFor="rep-hours" className="block text-xs font-medium text-slate-300">
                  Hours
                </label>
                <input
                  id="rep-hours"
                  type="number"
                  min="0"
                  max="18"
                  required
                  value={hoursInput}
                  onChange={(e) => setHoursInput(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3 py-2 text-sm font-mono-num text-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="rep-mins" className="block text-xs font-medium text-slate-300">
                  Minutes
                </label>
                <input
                  id="rep-mins"
                  type="number"
                  min="0"
                  max="59"
                  required
                  value={minutesInput}
                  onChange={(e) => setMinutesInput(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3 py-2 text-sm font-mono-num text-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="rep-time" className="block text-xs font-medium text-slate-300">
                  Start Time (IST)
                </label>
                <input
                  id="rep-time"
                  type="time"
                  required
                  value={sessionTime}
                  onChange={(e) => setSessionTime(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3 py-2 text-sm font-mono-num text-white focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Quick Duration Chips + Session Duration */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#0A0D14]/70 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-slate-400 mr-1">Quick add:</span>
                {[
                  { label: '+30m', mins: 30 },
                  { label: '+1h', mins: 60 },
                  { label: '+2h', mins: 120 },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => addQuickMinutes(chip.mins)}
                    className="rounded-lg border border-white/[0.08] bg-[#0A0D14] px-2.5 py-1 text-xs font-mono-num font-semibold text-slate-300 hover:border-blue-400/50 hover:text-blue-300 transition-colors"
                  >
                    {chip.label}
                  </button>
                ))}
                {totalMinutesInput > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setHoursInput('0');
                      setMinutesInput('0');
                    }}
                    className="ml-1 text-xs text-slate-400 hover:text-slate-200"
                  >
                    Clear
                  </button>
                )}
              </div>
              <span className="font-mono-num text-xs font-semibold text-blue-300">
                {formatMinutesToHrMin(totalMinutesInput)}
              </span>
            </div>

            <div>
              <label htmlFor="rep-subject" className="block text-xs font-medium text-slate-300">
                Subject / Topic <span className="text-slate-500">(optional)</span>
              </label>
              <input
                id="rep-subject"
                type="text"
                maxLength={120}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Engineering Mathematics — Linear Algebra"
                className="mt-1.5 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
              {savedSubjects.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-400">Recent:</span>
                  {savedSubjects.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSubject(s)}
                      className={`rounded-lg border px-2 py-0.5 text-[11px] transition-colors ${
                        subject === s
                          ? 'border-blue-400/50 bg-blue-500/15 text-blue-300 font-medium'
                          : 'border-white/[0.08] bg-[#0A0D14]/70 text-slate-300 hover:border-white/15'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label htmlFor="rep-desc" className="block text-xs font-medium text-slate-300">
                What Was Studied <span className="text-slate-500">(optional)</span>
              </label>
              <textarea
                id="rep-desc"
                rows={2}
                maxLength={3000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Topics covered, chapters solved, mock test review..."
                className="mt-1.5 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || (!editingId && reportDayMode === 'yesterday' && profile.sparks_balance < 50)}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold shadow-sm disabled:opacity-60 transition-all ${
                !editingId && reportDayMode === 'yesterday'
                  ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                  : 'bg-blue-500 text-white shadow-indigo-600/20 hover:bg-blue-400'
              }`}
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlusCircle className="h-4 w-4" />}
              <span>
                {editingId
                  ? 'Save Report Changes'
                  : reportDayMode === 'yesterday'
                    ? 'Submit Yesterday Report (-50 SPARKS)'
                    : 'Submit Study Report'}
              </span>
            </button>
          </form>
        </div>

        {/* Sick Day Card */}
        <div className="glass-card animate-fade-in-up rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/10 text-sky-600">
                <Thermometer className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold text-white">Declare Sick Day</h2>
                <p className="text-xs text-slate-400">One declaration per date</p>
              </div>
            </div>

            <ul className="mt-4 space-y-1.5 text-xs text-slate-400">
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span>Preserves your current streak without resetting it.</span>
              </li>
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span>Prevents the daily missed-report SPARKS penalty.</span>
              </li>
              <li className="flex items-start gap-1.5">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600" />
                <span>Any study hours you still manage to log on a sick day are recorded and shown on the leaderboard.</span>
              </li>
            </ul>

            <form onSubmit={handleDeclareSickDay} className="mt-4 space-y-3">
              <div>
                <span className="block text-xs font-medium text-slate-300">
                  Date (IST)
                </span>
                <div className="mt-1 flex w-full items-center justify-between rounded-xl border border-white/[0.08] bg-[#0A0D14]/80 px-3 py-2 text-sm text-slate-200">
                  <span className="font-medium">{formatIstDateLabel(todayIst)}</span>
                  <Lock className="h-3.5 w-3.5 shrink-0 text-sky-300/80" />
                </div>
                <p className="mt-1.5 text-[11px] text-slate-400">
                  Missed a past day? Use a Missed-Report Waiver in{' '}
                  <Link to="/sparks" className="text-sky-300 underline hover:text-sky-200">
                    Shop &amp; Perks
                  </Link>
                  .
                </p>
              </div>
              <div>
                <label htmlFor="sick-reason" className="block text-xs font-medium text-slate-300">
                  Reason (optional)
                </label>
                <input
                  id="sick-reason"
                  type="text"
                  maxLength={500}
                  value={sickReason}
                  onChange={(e) => setSickReason(e.target.value)}
                  placeholder="Fever / medical rest"
                  className="mt-1 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submittingSick}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-2.5 text-xs font-semibold text-sky-300 hover:bg-sky-100 disabled:opacity-60"
              >
                {submittingSick && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Mark as Sick Day</span>
              </button>
            </form>
          </div>

          {sickDays.length > 0 && (
            <div className="mt-5 pt-4 border-t border-white/[0.08]">
              <p className="text-xs font-semibold text-slate-300">Recent Sick Days</p>
              <div className="mt-2 space-y-1.5 max-h-28 overflow-y-auto">
                {sickDays.slice(0, 5).map((sd) => (
                  <div key={sd.id} className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">{formatIstDateLabel(sd.sick_date)}</span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                        sd.status === 'approved'
                          ? 'bg-sky-500/10 text-sky-300'
                          : 'bg-rose-500/10 text-rose-200'
                      }`}
                    >
                      {sd.status === 'approved' ? 'Approved' : 'Overridden'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Chronological Report History */}
      <div className="glass-card animate-fade-in-up rounded-2xl p-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-display text-lg font-semibold text-white">Report History</h2>
          <p className="text-xs text-slate-400">
            Edit/delete allowed within {editWindowHours} hours of submission
          </p>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
          </div>
        ) : sortedDates.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-white/15 p-8 text-center">
            <Calendar className="mx-auto h-8 w-8 text-slate-500" />
            <p className="mt-2 text-sm text-slate-300">No study reports submitted yet</p>
            <p className="mt-1 text-xs text-slate-400">Submit your first study session above to get started.</p>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {sortedDates.map((dateStr) => {
              const dayList = groupedByDate[dateStr];
              const dayMins = dayList.reduce((acc, item) => acc + item.duration_minutes, 0);

              return (
                <div key={dateStr} className="rounded-xl border border-white/[0.08] bg-[#0A0D14]/60 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-semibold text-white">
                        {formatIstDateLabel(dateStr)}
                      </span>
                      {dateStr === todayIst && (
                        <span className="rounded-full bg-blue-500/15 border border-blue-500/30 px-2 py-0.5 text-[10px] font-semibold text-blue-300">
                          TODAY
                        </span>
                      )}
                    </div>
                    <span className="font-mono-num text-xs font-semibold text-emerald-300">
                      Combined Total: {formatMinutesToHrMin(dayMins)}
                    </span>
                  </div>

                  <div className="divide-y divide-white/[0.06]">
                    {dayList.map((rep) => {
                      const editable = canEditOrDelete(rep);
                      return (
                        <div key={rep.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-white">{rep.subject}</span>
                              <span className="rounded bg-white border border-white/[0.08] px-1.5 py-0.5 font-mono-num text-[11px] text-blue-300">
                                {formatMinutesToHrMin(rep.duration_minutes)}
                              </span>
                              <span className="font-mono-num text-[11px] text-slate-400">
                                @ {rep.session_time.slice(0, 5)} IST
                              </span>
                              {rep.is_late_log && (
                                <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                                  Late (-50)
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-400 whitespace-pre-line">{rep.description}</p>
                            {rep.notes && (
                              <p className="text-xs text-emerald-300">Achievement: {rep.notes}</p>
                            )}
                          </div>

                          {editable && (
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleEditClick(rep)}
                                className="rounded-lg border border-white/[0.08] bg-[#121722] p-1.5 text-slate-400 hover:border-blue-400/50 hover:text-blue-300"
                                title="Edit report"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteClick(rep.id)}
                                className="rounded-lg border border-white/[0.08] bg-[#121722] p-1.5 text-slate-400 hover:border-rose-300 hover:text-rose-400"
                                title="Delete report"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
