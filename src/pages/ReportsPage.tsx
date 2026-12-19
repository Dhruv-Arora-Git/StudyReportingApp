import React, { useCallback, useEffect, useState } from 'react';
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
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  createStudyReport,
  declareSickDay,
  deleteStudyReport,
  fetchAppSettings,
  fetchMyReports,
  fetchMySickDays,
  fetchUserEarnedBadges,
  updateStudyReport,
} from '../lib/api';
import {
  formatHours,
  formatIstDateLabel,
  formatMinutesToHrMin,
  getCurrentTimeIst,
  getTodayIst,
  shiftIstDate,
} from '../lib/dateIst';
import type { AppSettings, SickDay, StudyReport } from '../types/database';

export function ReportsPage() {
  const { profile, refreshProfile } = useAuth();
  const { pushToast } = useToast();

  const todayIst = getTodayIst();

  const [reports, setReports] = useState<StudyReport[]>([]);
  const [sickDays, setSickDays] = useState<SickDay[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);

  // Study report form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [studyDate, setStudyDate] = useState(todayIst);
  const [hoursInput, setHoursInput] = useState('0');
  const [minutesInput, setMinutesInput] = useState('0');
  const [sessionTime, setSessionTime] = useState(getCurrentTimeIst());
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Sick day form state
  const [sickDate, setSickDate] = useState(todayIst);
  const [sickReason, setSickReason] = useState('');
  const [submittingSick, setSubmittingSick] = useState(false);

  const loadData = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [repData, sickData, appSet] = await Promise.all([
        fetchMyReports(profile.id, 150),
        fetchMySickDays(profile.id),
        fetchAppSettings(),
      ]);
      setReports(repData);
      setSickDays(sickData);
      setSettings(appSet);
    } catch (err) {
      pushToast({
        title: 'Error loading reports',
        message: err instanceof Error ? err.message : 'Unable to fetch data',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [profile, pushToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!profile) return null;

  const totalMinutesInput = (Number(hoursInput) || 0) * 60 + (Number(minutesInput) || 0);

  const todayReports = reports.filter((r) => r.study_date === todayIst);
  const todayTotalMinutes = todayReports.reduce((sum, r) => sum + r.duration_minutes, 0);
  const todayTotalHours = Math.round((todayTotalMinutes / 60) * 100) / 100;
  const isTodaySick = sickDays.some((sd) => sd.sick_date === todayIst && sd.status === 'approved');

  const editWindowHours = settings?.report_edit_window_hours ?? 48;
  const maxBackdateDays = settings?.max_backdate_days ?? 3;
  const minAllowedDate = shiftIstDate(todayIst, -maxBackdateDays);

  const canEditOrDelete = (report: StudyReport) => {
    if (profile.role === 'admin') return true;
    const createdMs = new Date(report.created_at).getTime();
    return Date.now() - createdMs <= editWindowHours * 3600 * 1000;
  };

  const resetForm = () => {
    setEditingId(null);
    setStudyDate(todayIst);
    setHoursInput('0');
    setMinutesInput('0');
    setSessionTime(getCurrentTimeIst());
    setSubject('');
    setDescription('');
    setNotes('');
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (totalMinutesInput <= 0 || totalMinutesInput > 1440) {
      pushToast({
        title: 'Invalid duration',
        message: 'Study duration must be between 1 minute and 24 hours.',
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
          notes,
          session_time: `${sessionTime}:00`,
        });
        pushToast({ title: 'Study report updated', variant: 'success' });
      } else {
        await createStudyReport({
          user_id: profile.id,
          study_date: studyDate,
          duration_minutes: totalMinutesInput,
          subject: finalSubject,
          description: finalDescription,
          notes,
          session_time: `${sessionTime}:00`,
        });
        pushToast({
          title: 'Study session logged!',
          message: `Added ${formatMinutesToHrMin(totalMinutesInput)} for ${formatIstDateLabel(studyDate)}.`,
          variant: 'success',
        });
      }

      await Promise.all([loadData(), refreshProfile()]);

      // Check for newly unlocked badges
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
    setNotes(report.notes ?? '');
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
    setSubmittingSick(true);
    try {
      await declareSickDay({
        user_id: profile.id,
        sick_date: sickDate,
        reason: sickReason,
      });
      setSickReason('');
      await Promise.all([loadData(), refreshProfile()]);
      pushToast({
        title: 'Sick Day Recorded',
        message: `Your streak is preserved for ${formatIstDateLabel(sickDate)} with no penalty.`,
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

  // Group reports chronologically by study_date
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
          <p className="mt-1 text-sm text-zinc-400">
            Log multiple study sessions per day. Totals, SPARKS, streaks &amp; leaderboard update automatically (Asia/Kolkata).
          </p>
        </div>
        <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-[#111114] px-4 py-2.5 text-sm">
          <Clock className="h-4 w-4 text-emerald-400" />
          <span className="text-zinc-400">Today&apos;s Total:</span>
          <span className="font-mono-num font-bold text-white">
            {formatHours(todayTotalHours)} / {formatHours(Number(profile.daily_target_hours))} hrs
          </span>
        </div>
      </div>

      {isTodaySick && (
        <div className="flex items-center gap-3 rounded-2xl border border-sky-500/40 bg-sky-500/10 p-4 text-sm text-sky-200">
          <Thermometer className="h-5 w-5 shrink-0 text-sky-300" />
          <div>
            <p className="font-semibold">Sick Day active for today ({formatIstDateLabel(todayIst)})</p>
            <p className="text-xs text-sky-200/80">
              Your streak is preserved and you will not receive a missed-report penalty. Any study hours you log today still count toward your total and the leaderboard.
            </p>
          </div>
        </div>
      )}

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
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
              <div className="col-span-3 sm:col-span-1">
                <label htmlFor="rep-date" className="block text-xs font-medium text-slate-300">
                  Study Date (IST)
                </label>
                <input
                  id="rep-date"
                  type="date"
                  required
                  min={profile.role === 'admin' ? undefined : minAllowedDate}
                  max={todayIst}
                  value={studyDate}
                  onChange={(e) => setStudyDate(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#070B14] px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="rep-hours" className="block text-xs font-medium text-slate-300">
                  Hours
                </label>
                <input
                  id="rep-hours"
                  type="number"
                  min="0"
                  max="24"
                  required
                  value={hoursInput}
                  onChange={(e) => setHoursInput(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#070B14] px-3 py-2 text-sm font-mono-num text-white focus:border-violet-500 focus:outline-none"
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
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#070B14] px-3 py-2 text-sm font-mono-num text-white focus:border-violet-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="rep-time" className="block text-xs font-medium text-slate-300">
                  Session Time (IST)
                </label>
                <input
                  id="rep-time"
                  type="time"
                  required
                  value={sessionTime}
                  onChange={(e) => setSessionTime(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#070B14] px-3 py-2 text-sm font-mono-num text-white focus:border-violet-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#070B14]/70 px-3.5 py-2 text-xs">
              <span className="text-slate-400">Session duration:</span>
              <span className="font-mono-num font-semibold text-cyan-300">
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
                className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#070B14] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="rep-desc" className="block text-xs font-medium text-slate-300">
                What Was Studied <span className="text-slate-500">(optional)</span>
              </label>
              <textarea
                id="rep-desc"
                rows={3}
                maxLength={3000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Topics covered, chapters solved, mock test review..."
                className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#070B14] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="rep-notes" className="block text-xs font-medium text-slate-300">
                Today&apos;s Achievements <span className="text-slate-500">(optional)</span>
              </label>
              <input
                id="rep-notes"
                type="text"
                maxLength={1500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Mock score, chapters finished, or key win today..."
                className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#070B14] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-60 transition-all"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlusCircle className="h-4 w-4" />}
              <span>{editingId ? 'Save Report Changes' : 'Submit Study Report'}</span>
            </button>
          </form>
        </div>

        {/* Sick Day Card */}
        <div className="glass-card animate-fade-in-up rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/10 text-sky-300">
                <Thermometer className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold text-white">Declare Sick Day</h2>
                <p className="text-xs text-slate-400">One declaration per date</p>
              </div>
            </div>

            <ul className="mt-4 space-y-1.5 text-xs text-slate-400">
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>Preserves your current streak without resetting it.</span>
              </li>
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>Prevents the daily missed-report SPARKS penalty.</span>
              </li>
              <li className="flex items-start gap-1.5">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
                <span>Any study hours you still manage to log on a sick day are recorded and shown on the leaderboard.</span>
              </li>
            </ul>

            <form onSubmit={handleDeclareSickDay} className="mt-4 space-y-3">
              <div>
                <label htmlFor="sick-date" className="block text-xs font-medium text-slate-300">
                  Date (IST)
                </label>
                <input
                  id="sick-date"
                  type="date"
                  required
                  min={minAllowedDate}
                  max={todayIst}
                  value={sickDate}
                  onChange={(e) => setSickDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700/80 bg-[#070B14] px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
                />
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
                  className="mt-1 w-full rounded-xl border border-slate-700/80 bg-[#070B14] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submittingSick}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 px-4 py-2.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-60"
              >
                {submittingSick && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Mark as Sick Day</span>
              </button>
            </form>
          </div>

          {sickDays.length > 0 && (
            <div className="mt-5 pt-4 border-t border-slate-800/80">
              <p className="text-xs font-semibold text-slate-300">Recent Sick Days</p>
              <div className="mt-2 space-y-1.5 max-h-28 overflow-y-auto">
                {sickDays.slice(0, 5).map((sd) => (
                  <div key={sd.id} className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">{formatIstDateLabel(sd.sick_date)}</span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                        sd.status === 'approved'
                          ? 'bg-sky-500/15 text-sky-300'
                          : 'bg-rose-500/15 text-rose-300'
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
          <div className="mt-6 rounded-xl border border-dashed border-slate-800 p-8 text-center">
            <Calendar className="mx-auto h-8 w-8 text-slate-500" />
            <p className="mt-2 text-sm text-slate-300">No study reports submitted yet</p>
            <p className="mt-1 text-xs text-slate-500">Submit your first study session above to get started.</p>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {sortedDates.map((dateStr) => {
              const dayList = groupedByDate[dateStr];
              const dayMins = dayList.reduce((acc, item) => acc + item.duration_minutes, 0);

              return (
                <div key={dateStr} className="rounded-xl border border-slate-800/80 bg-[#070B14]/60 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-semibold text-white">
                        {formatIstDateLabel(dateStr)}
                      </span>
                      {dateStr === todayIst && (
                        <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-semibold text-violet-300">
                          TODAY
                        </span>
                      )}
                    </div>
                    <span className="font-mono-num text-xs font-semibold text-emerald-300">
                      Combined Total: {formatMinutesToHrMin(dayMins)}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-800/60">
                    {dayList.map((rep) => {
                      const editable = canEditOrDelete(rep);
                      return (
                        <div key={rep.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-slate-100">{rep.subject}</span>
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono-num text-[11px] text-cyan-300">
                                {formatMinutesToHrMin(rep.duration_minutes)}
                              </span>
                              <span className="font-mono-num text-[11px] text-slate-500">
                                @ {rep.session_time.slice(0, 5)} IST
                              </span>
                            </div>
                            <p className="text-xs text-slate-300 whitespace-pre-line">{rep.description}</p>
                            {rep.notes && (
                              <p className="text-xs text-emerald-300/90">Achievement: {rep.notes}</p>
                            )}
                          </div>

                          {editable && (
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleEditClick(rep)}
                                className="rounded-lg border border-slate-700/80 bg-slate-900 p-1.5 text-slate-300 hover:border-violet-500/50 hover:text-white"
                                title="Edit report"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteClick(rep.id)}
                                className="rounded-lg border border-slate-700/80 bg-slate-900 p-1.5 text-slate-300 hover:border-rose-500/50 hover:text-rose-300"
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
