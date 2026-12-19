import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  Users,
  ClipboardCheck,
  Sparkles,
  Download,
  Check,
  X,
  Pencil,
  Trash2,
  UserCheck,
  UserX,
  RotateCcw,
  Play,
  Loader2,
  Award,
  ScrollText,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  adminAdjustSparks,
  adminApproveUser,
  adminFetchAllProfiles,
  adminFetchAllReports,
  adminFetchAllSickDays,
  adminFetchAllSparksTransactions,
  adminFetchAuditLogs,
  adminGetComplianceSummary,
  adminOverrideSickDay,
  adminRejectUser,
  adminReverseSparksTransaction,
  adminRunMissedReports,
  adminSetUserActive,
  adminUpdateAchievementRule,
  adminUpdateSettings,
  adminUpdateStudent,
  deleteStudyReport,
  fetchAchievementsCatalog,
  fetchAppSettings,
  fetchLeaderboard,
  updateStudyReport,
} from '../lib/api';
import {
  formatHours,
  formatIstDateLabel,
  formatIstTimestampLabel,
  formatMinutesToHrMin,
  getTodayIst,
  shiftIstDate,
} from '../lib/dateIst';
import { exportToCsv, formatPrepCategory, formatSparks } from '../lib/gamification';
import type {
  Achievement,
  AdminAuditLog,
  AdminComplianceRow,
  AppSettings,
  PrepCategory,
  Profile,
  SickDay,
  SparksTransaction,
  StudyReport,
} from '../types/database';

type AdminTab = 'users' | 'compliance' | 'sparks' | 'rules' | 'audit';

export function AdminDashboardPage() {
  const { profile: currentAdmin, refreshProfile } = useAuth();
  const { pushToast } = useToast();
  const todayIst = getTodayIst();

  const [tab, setTab] = useState<AdminTab>('users');
  const [loading, setLoading] = useState(true);

  const [users, setUsers] = useState<Profile[]>([]);
  const [complianceDate, setComplianceDate] = useState(todayIst);
  const [compliance, setCompliance] = useState<AdminComplianceRow[]>([]);
  const [reports, setReports] = useState<
    (StudyReport & { profiles?: { full_name: string; target_exam: string } | null })[]
  >([]);
  const [sickDays, setSickDays] = useState<
    (SickDay & { profiles?: { full_name: string } | null })[]
  >([]);
  const [transactions, setTransactions] = useState<
    (SparksTransaction & { profiles?: { full_name: string } | null })[]
  >([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);

  // Student Edit Modal
  const [editingStudent, setEditingStudent] = useState<Profile | null>(null);
  const [sName, setSName] = useState('');
  const [sCat, setSCat] = useState<PrepCategory>('full_time');
  const [sTarget, setSTarget] = useState('');
  const [sExam, setSExam] = useState('');
  const [sRole, setSRole] = useState<'student' | 'admin'>('student');

  // Report Edit Modal
  const [editingReport, setEditingReport] = useState<StudyReport | null>(null);
  const [rMins, setRMins] = useState('');
  const [rSubject, setRSubject] = useState('');
  const [rDesc, setRDesc] = useState('');

  // Manual SPARKS Adjustment Form
  const [adjUserId, setAdjUserId] = useState('');
  const [adjAmount, setAdjAmount] = useState('25');
  const [adjReason, setAdjReason] = useState('');

  // Missed Reports Evaluation Date
  const [evalDate, setEvalDate] = useState(() => shiftIstDate(todayIst, -1));
  const [runningEval, setRunningEval] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [u, comp, rep, sd, tx, set, ach, logs] = await Promise.all([
        adminFetchAllProfiles(),
        adminGetComplianceSummary(complianceDate),
        adminFetchAllReports(150),
        adminFetchAllSickDays(),
        adminFetchAllSparksTransactions(150),
        fetchAppSettings(),
        fetchAchievementsCatalog(),
        adminFetchAuditLogs(80),
      ]);
      setUsers(u);
      setCompliance(comp);
      setReports(rep);
      setSickDays(sd);
      setTransactions(tx);
      setSettings(set);
      setAchievements(ach);
      setAuditLogs(logs);
      if (!adjUserId && u.length > 0) {
        const firstApproved = u.find((x) => x.status === 'approved') ?? u[0];
        setAdjUserId(firstApproved.id);
      }
    } catch (err) {
      pushToast({
        title: 'Admin load failed',
        message: err instanceof Error ? err.message : 'Unable to fetch admin data',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [complianceDate, adjUserId, pushToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const pendingUsers = users.filter((u) => u.status === 'pending');
  const approvedCount = users.filter((u) => u.status === 'approved' && u.is_active).length;
  const groupHours = users.reduce((s, u) => s + Number(u.total_study_hours), 0);

  // Actions
  const handleApprove = async (userId: string) => {
    try {
      await adminApproveUser(userId);
      pushToast({ title: 'Student approved', variant: 'success' });
      await loadAll();
    } catch (err) {
      pushToast({ title: 'Approve failed', message: (err as Error).message, variant: 'error' });
    }
  };

  const handleReject = async (userId: string) => {
    const reason = window.prompt('Optional rejection reason:') ?? undefined;
    try {
      await adminRejectUser(userId, reason);
      pushToast({ title: 'Registration rejected', variant: 'info' });
      await loadAll();
    } catch (err) {
      pushToast({ title: 'Reject failed', message: (err as Error).message, variant: 'error' });
    }
  };

  const handleToggleActive = async (u: Profile) => {
    try {
      await adminSetUserActive(u.id, !u.is_active);
      pushToast({
        title: u.is_active ? 'Account deactivated' : 'Account reactivated',
        variant: 'info',
      });
      await loadAll();
    } catch (err) {
      pushToast({ title: 'Action failed', message: (err as Error).message, variant: 'error' });
    }
  };

  const openEditStudent = (u: Profile) => {
    setEditingStudent(u);
    setSName(u.full_name);
    setSCat(u.prep_category);
    setSTarget(String(u.daily_target_hours));
    setSExam(u.target_exam);
    setSRole(u.role);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;
    try {
      await adminUpdateStudent({
        userId: editingStudent.id,
        fullName: sName,
        prepCategory: sCat,
        dailyTargetHours: Number(sTarget),
        targetExam: sExam,
        role: sRole,
      });
      setEditingStudent(null);
      await Promise.all([loadAll(), refreshProfile()]);
      pushToast({ title: 'Student profile updated', variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Update failed', message: (err as Error).message, variant: 'error' });
    }
  };

  const handleSaveReportEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReport) return;
    try {
      await updateStudyReport(editingReport.id, {
        study_date: editingReport.study_date,
        duration_minutes: Number(rMins),
        subject: rSubject,
        description: rDesc,
        notes: editingReport.notes ?? undefined,
        session_time: editingReport.session_time,
      });
      setEditingReport(null);
      await loadAll();
      pushToast({ title: 'Report corrected & SPARKS recalculated', variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Update failed', message: (err as Error).message, variant: 'error' });
    }
  };

  const handleDeleteReport = async (reportId: string) => {
    if (!window.confirm('Delete this study report as admin? Rewards and streaks will recalculate.')) return;
    try {
      await deleteStudyReport(reportId);
      await loadAll();
      pushToast({ title: 'Report deleted', variant: 'info' });
    } catch (err) {
      pushToast({ title: 'Delete failed', message: (err as Error).message, variant: 'error' });
    }
  };

  const handleOverrideSick = async (sd: SickDay) => {
    const nextStatus = sd.status === 'approved' ? 'overridden_rejected' : 'approved';
    const note = window.prompt('Admin review note (optional):') ?? undefined;
    try {
      await adminOverrideSickDay(sd.id, nextStatus, note);
      await loadAll();
      pushToast({ title: `Sick day marked ${nextStatus}`, variant: 'info' });
    } catch (err) {
      pushToast({ title: 'Override failed', message: (err as Error).message, variant: 'error' });
    }
  };

  const handleReverseTx = async (tx: SparksTransaction) => {
    const reason = window.prompt('Enter mandatory audit reason for reversing this transaction:');
    if (!reason || reason.trim().length < 3) return;
    try {
      await adminReverseSparksTransaction(tx.id, reason);
      await Promise.all([loadAll(), refreshProfile()]);
      pushToast({ title: 'Transaction reversed with audit record', variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Reversal failed', message: (err as Error).message, variant: 'error' });
    }
  };

  const handleManualAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminAdjustSparks(adjUserId, Number(adjAmount), adjReason);
      setAdjReason('');
      await Promise.all([loadAll(), refreshProfile()]);
      pushToast({ title: 'SPARKS adjusted', variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Adjustment failed', message: (err as Error).message, variant: 'error' });
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    try {
      await adminUpdateSettings({
        sparks_per_hour: settings.sparks_per_hour,
        sparks_per_report: settings.sparks_per_report,
        sparks_daily_target_bonus: settings.sparks_daily_target_bonus,
        sparks_streak_7: settings.sparks_streak_7,
        sparks_streak_15: settings.sparks_streak_15,
        sparks_streak_30: settings.sparks_streak_30,
        sparks_streak_100: settings.sparks_streak_100,
        sparks_missed_penalty: settings.sparks_missed_penalty,
        report_edit_window_hours: settings.report_edit_window_hours,
        max_backdate_days: settings.max_backdate_days,
      });
      await loadAll();
      pushToast({ title: 'SPARKS & penalty settings saved', variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Save failed', message: (err as Error).message, variant: 'error' });
    }
  };

  const handleToggleAchievement = async (ach: Achievement) => {
    try {
      await adminUpdateAchievementRule({
        id: ach.id,
        name: ach.name,
        description: ach.description,
        threshold: ach.threshold,
        isActive: !ach.is_active,
      });
      await loadAll();
      pushToast({ title: `Rule ${ach.name} updated`, variant: 'info' });
    } catch (err) {
      pushToast({ title: 'Rule update failed', message: (err as Error).message, variant: 'error' });
    }
  };

  const handleRunEvaluation = async () => {
    setRunningEval(true);
    try {
      const res = await adminRunMissedReports(evalDate);
      await loadAll();
      pushToast({
        title: 'Daily evaluation complete',
        message: `Date ${res.eval_date}: ${res.processed} processed, ${res.penalized} penalized, ${res.sick_days} sick days.`,
        variant: 'success',
      });
    } catch (err) {
      pushToast({ title: 'Evaluation failed', message: (err as Error).message, variant: 'error' });
    } finally {
      setRunningEval(false);
    }
  };

  const handleExportLeaderboardCsv = async () => {
    try {
      const lb = await fetchLeaderboard({ mode: 'monthly', category: 'all' });
      exportToCsv(
        `study-league-leaderboard-${todayIst}.csv`,
        ['Rank', 'Name', 'Exam', 'Category', 'Month Hours', 'Current Streak', 'Longest Streak', 'Total Hours', 'SPARKS'],
        lb.map((r) => [
          r.rank,
          r.full_name,
          r.target_exam,
          formatPrepCategory(r.prep_category),
          r.period_hours,
          r.current_streak,
          r.longest_streak,
          r.total_study_hours,
          r.sparks_balance,
        ])
      );
      pushToast({ title: 'Leaderboard CSV exported', variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Export failed', message: (err as Error).message, variant: 'error' });
    }
  };

  const handleExportReportsCsv = () => {
    exportToCsv(
      `study-league-reports-${todayIst}.csv`,
      ['Date', 'Student', 'Exam', 'Subject', 'Minutes', 'Hours', 'Session Time IST', 'Description', 'Notes'],
      reports.map((r) => [
        r.study_date,
        r.profiles?.full_name ?? r.user_id,
        r.profiles?.target_exam ?? '',
        r.subject,
        r.duration_minutes,
        r.duration_hours,
        r.session_time,
        r.description,
        r.notes ?? '',
      ])
    );
    pushToast({ title: 'Study reports CSV exported', variant: 'success' });
  };

  return (
    <div className="space-y-6">
      {/* Header & Group Overview Stats */}
      <div className="glass-card animate-fade-in-up flex flex-col gap-4 rounded-2xl p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-700">
            <ShieldCheck className="h-4 w-4" />
            <span>Administrator Control Center</span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold text-zinc-900">Cohort Operations</h1>
          <p className="mt-1 text-xs text-zinc-500">
            All permissions, approvals, and ledger reversals are enforced server-side via PostgreSQL RLS &amp; RPCs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportLeaderboardCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 hover:bg-stone-100"
          >
            <Download className="h-3.5 w-3.5 text-cyan-400" />
            <span>Leaderboard CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportReportsCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 hover:bg-stone-100"
          >
            <Download className="h-3.5 w-3.5 text-emerald-400" />
            <span>Reports CSV</span>
          </button>
        </div>
      </div>

      {/* Group Stat Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-4">
          <p className="text-xs text-zinc-500">Pending Approvals</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-amber-700">{pendingUsers.length}</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4">
          <p className="text-xs text-zinc-500">Active Approved Students</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-emerald-700">{approvedCount}</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4">
          <p className="text-xs text-zinc-500">Group Cumulative Hours</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-indigo-700">{formatHours(groupHours)} hrs</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4">
          <p className="text-xs text-zinc-500">Logged Sessions Loaded</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-zinc-900">{reports.length}</p>
        </div>
      </div>

      {/* Tab Bar */}
      <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1.5 rounded-2xl border border-stone-200 bg-white p-2">
        {[
          { id: 'users', label: `Users & Approvals (${pendingUsers.length})`, icon: Users },
          { id: 'compliance', label: 'Compliance, Reports & Sick Days', icon: ClipboardCheck },
          { id: 'sparks', label: 'SPARKS Ledger & Adjustments', icon: Sparkles },
          { id: 'rules', label: 'Rules & Achievements', icon: Award },
          { id: 'audit', label: 'Audit Logs', icon: ScrollText },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as AdminTab)}
              className={`shrink-0 inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                tab === item.id
                  ? 'bg-indigo-600 text-white'
                  : 'text-zinc-500 hover:bg-stone-100 hover:text-zinc-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-7 w-7 animate-spin text-violet-400" />
        </div>
      ) : (
        <>
          {/* TAB 1: USERS & APPROVALS */}
          {tab === 'users' && (
            <div className="space-y-6">
              {pendingUsers.length > 0 && (
                <div className="rounded-2xl border border-amber-500/35 bg-white p-6">
                  <h2 className="font-display text-base font-bold text-amber-800">
                    Pending Registration Requests ({pendingUsers.length})
                  </h2>
                  <div className="mt-4 divide-y divide-stone-200">
                    {pendingUsers.map((u) => (
                      <div key={u.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="text-sm font-semibold text-zinc-900">{u.full_name}</p>
                          <p className="text-xs text-zinc-500">
                            {u.email} • {formatPrepCategory(u.prep_category)} • Target: {u.daily_target_hours}h • Exam: {u.target_exam}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleApprove(u.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                          >
                            <Check className="h-3.5 w-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReject(u.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
                          >
                            <X className="h-3.5 w-3.5" /> Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 overflow-x-auto">
                <h2 className="font-display text-base font-bold text-zinc-900">All Registered Users</h2>
                <table className="mt-4 w-full min-w-[640px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 text-zinc-500">
                      <th className="pb-2.5 pr-4">Student</th>
                      <th className="pb-2.5 pr-4">Category / Exam</th>
                      <th className="pb-2.5 pr-4">Target</th>
                      <th className="pb-2.5 pr-4">Status</th>
                      <th className="pb-2.5 pr-4">Stats</th>
                      <th className="pb-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {users.map((u) => (
                      <tr key={u.id} className="hover:bg-stone-50">
                        <td className="py-3 pr-4">
                          <p className="font-semibold text-zinc-900">
                            {u.full_name}{' '}
                            {u.role === 'admin' && (
                              <span className="ml-1 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] text-indigo-700">
                                ADMIN
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-zinc-500">{u.email}</p>
                        </td>
                        <td className="py-3 pr-4 text-zinc-700">
                          <p>{formatPrepCategory(u.prep_category)}</p>
                          <p className="text-[11px] text-zinc-500">{u.target_exam}</p>
                        </td>
                        <td className="py-3 pr-4 font-mono-num text-zinc-800">{u.daily_target_hours}h</td>
                        <td className="py-3 pr-4">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              !u.is_active
                                ? 'bg-slate-700 text-zinc-700'
                                : u.status === 'approved'
                                  ? 'bg-emerald-500/15 text-emerald-700'
                                  : u.status === 'pending'
                                    ? 'bg-amber-500/15 text-amber-700'
                                    : 'bg-rose-500/15 text-rose-700'
                            }`}
                          >
                            {!u.is_active ? 'Deactivated' : u.status}
                          </span>
                        </td>
                        <td className="py-3 pr-4 font-mono-num text-zinc-700">
                          {formatHours(Number(u.total_study_hours))}h • {u.current_streak}d • {u.sparks_balance} SPK
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditStudent(u)}
                              className="rounded-lg border border-stone-200 p-1.5 text-zinc-700 hover:text-zinc-900"
                              title="Edit student"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            {u.id !== currentAdmin?.id && u.status === 'approved' && (
                              <button
                                type="button"
                                onClick={() => handleToggleActive(u)}
                                className="rounded-lg border border-stone-200 p-1.5 text-zinc-700 hover:text-zinc-900"
                                title={u.is_active ? 'Deactivate account' : 'Reactivate account'}
                              >
                                {u.is_active ? <UserX className="h-3.5 w-3.5 text-rose-700" /> : <UserCheck className="h-3.5 w-3.5 text-emerald-700" />}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: COMPLIANCE, REPORTS & SICK DAYS */}
          {tab === 'compliance' && (
            <div className="space-y-6">
              {/* Compliance + Missed-Report Evaluator */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <div className="rounded-2xl border border-stone-200 bg-white p-6 lg:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display text-base font-bold text-zinc-900">Daily Reporting Compliance</h2>
                    <input
                      type="date"
                      value={complianceDate}
                      max={todayIst}
                      onChange={(e) => setComplianceDate(e.target.value)}
                      className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900"
                    />
                  </div>
                  <div className="mt-4 space-y-2">
                    {compliance.map((row) => (
                      <div
                        key={row.user_id}
                        className="flex items-center justify-between rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-zinc-900">{row.full_name}</span>
                          <span className="ml-2 text-zinc-500">{row.target_exam}</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono-num text-zinc-700">
                            {formatHours(Number(row.reported_hours))} / {formatHours(Number(row.daily_target))}h
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              row.compliance_status === 'target_met'
                                ? 'bg-emerald-500/15 text-emerald-700'
                                : row.compliance_status === 'streak_safe'
                                  ? 'bg-amber-500/15 text-amber-700'
                                  : row.compliance_status === 'sick_day'
                                    ? 'bg-sky-500/15 text-sky-700'
                                    : row.compliance_status === 'missing'
                                      ? 'bg-rose-500/15 text-rose-700'
                                      : 'bg-slate-700 text-zinc-700'
                            }`}
                          >
                            {row.compliance_status.replace('_', ' ')}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-5">
                  <div>
                    <h2 className="font-display text-base font-bold text-zinc-900">Missed-Report Evaluator</h2>
                    <p className="mt-1 text-xs text-zinc-500">
                      Automated daily via Edge Function cron. Run manually here for a specific past IST date if needed.
                    </p>
                    <div className="mt-3 flex gap-2">
                      <input
                        type="date"
                        max={shiftIstDate(todayIst, -1)}
                        value={evalDate}
                        onChange={(e) => setEvalDate(e.target.value)}
                        className="flex-1 rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-xs text-zinc-900"
                      />
                      <button
                        type="button"
                        onClick={handleRunEvaluation}
                        disabled={runningEval}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-60"
                      >
                        {runningEval ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                        <span>Evaluate</span>
                      </button>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-stone-200">
                    <h3 className="font-display text-sm font-bold text-zinc-900">Sick-Day Declarations</h3>
                    <div className="mt-3 space-y-2 max-h-60 overflow-y-auto">
                      {sickDays.map((sd) => (
                        <div key={sd.id} className="rounded-xl border border-stone-200 bg-stone-50 p-2.5 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-zinc-900">{sd.profiles?.full_name ?? sd.user_id}</span>
                            <span className="text-zinc-500">{formatIstDateLabel(sd.sick_date)}</span>
                          </div>
                          {sd.reason && <p className="mt-1 text-zinc-500">{sd.reason}</p>}
                          <div className="mt-2 flex items-center justify-between">
                            <span className={sd.status === 'approved' ? 'text-sky-700' : 'text-rose-700'}>
                              {sd.status}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleOverrideSick(sd)}
                              className="text-[11px] font-semibold text-indigo-700 hover:underline"
                            >
                              Toggle Override
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* All Study Reports Management */}
              <div className="rounded-2xl border border-stone-200 bg-white p-6">
                <h2 className="font-display text-base font-bold text-zinc-900">All Study Reports</h2>
                <div className="mt-4 divide-y divide-stone-200 max-h-[500px] overflow-y-auto">
                  {reports.map((r) => (
                    <div key={r.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-zinc-900">{r.profiles?.full_name ?? r.user_id}</span>
                          <span className="text-zinc-500">• {formatIstDateLabel(r.study_date)}</span>
                          <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono-num text-indigo-700">
                            {formatMinutesToHrMin(r.duration_minutes)}
                          </span>
                          <span className="text-indigo-700 font-medium">{r.subject}</span>
                        </div>
                        <p className="mt-1 text-xs text-zinc-500">{r.description}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingReport(r);
                            setRMins(String(r.duration_minutes));
                            setRSubject(r.subject);
                            setRDesc(r.description);
                          }}
                          className="rounded-lg border border-stone-200 p-1.5 text-zinc-700 hover:text-zinc-900"
                          title="Correct report"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteReport(r.id)}
                          className="rounded-lg border border-stone-200 p-1.5 text-zinc-700 hover:text-rose-700"
                          title="Delete report"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: SPARKS LEDGER & ADJUSTMENTS */}
          {tab === 'sparks' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="rounded-2xl border border-stone-200 bg-white p-6">
                <h2 className="font-display text-base font-bold text-zinc-900">Manual SPARKS Adjustment</h2>
                <p className="mt-1 text-xs text-zinc-500">
                  Award bonus SPARKS or apply manual corrections with an audit record.
                </p>
                <form onSubmit={handleManualAdjust} className="mt-4 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700">Student</label>
                    <select
                      value={adjUserId}
                      onChange={(e) => setAdjUserId(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-zinc-900"
                    >
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.full_name} ({formatSparks(u.sparks_balance)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700">Amount (+ or -)</label>
                    <input
                      type="number"
                      required
                      value={adjAmount}
                      onChange={(e) => setAdjAmount(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-mono-num text-zinc-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700">Audit Reason</label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      value={adjReason}
                      onChange={(e) => setAdjReason(e.target.value)}
                      placeholder="e.g. Mock test topper bonus"
                      className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-zinc-900"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500"
                  >
                    Apply SPARKS Adjustment
                  </button>
                </form>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-6 lg:col-span-2">
                <h2 className="font-display text-base font-bold text-zinc-900">All SPARKS Transactions</h2>
                <div className="mt-4 divide-y divide-stone-200 max-h-[540px] overflow-y-auto">
                  {transactions.map((tx) => (
                    <div key={tx.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <p className={`font-medium text-zinc-800 ${tx.is_reversed ? 'line-through opacity-60' : ''}`}>
                          <span className="text-zinc-900 font-semibold">{tx.profiles?.full_name ?? tx.user_id}:</span>{' '}
                          {tx.description}
                        </p>
                        <p className="text-[10px] text-zinc-500">
                          {formatIstTimestampLabel(tx.created_at, true)} • {tx.transaction_type}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2.5">
                        <span className={`font-mono-num font-bold ${tx.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                        </span>
                        {!tx.is_reversed && tx.transaction_type !== 'admin_reversal' && (
                          <button
                            type="button"
                            onClick={() => handleReverseTx(tx)}
                            className="rounded-lg border border-stone-200 px-2 py-1 text-[11px] text-amber-700 hover:border-amber-400/50"
                            title="Reverse transaction"
                          >
                            <RotateCcw className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: CONFIGURE SPARKS RULES & ACHIEVEMENTS */}
          {tab === 'rules' && settings && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <form onSubmit={handleSaveSettings} className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
                <h2 className="font-display text-base font-bold text-zinc-900">SPARKS &amp; Reporting Configuration</h2>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  {[
                    { key: 'sparks_per_hour', label: 'SPARKS per hour' },
                    { key: 'sparks_per_report', label: 'SPARKS per daily report' },
                    { key: 'sparks_daily_target_bonus', label: 'Daily target bonus' },
                    { key: 'sparks_missed_penalty', label: 'Missed report penalty' },
                    { key: 'sparks_streak_7', label: '7-day streak bonus' },
                    { key: 'sparks_streak_15', label: '15-day streak bonus' },
                    { key: 'sparks_streak_30', label: '30-day streak bonus' },
                    { key: 'sparks_streak_100', label: '100-day streak bonus' },
                    { key: 'report_edit_window_hours', label: 'Edit window (hours)' },
                    { key: 'max_backdate_days', label: 'Max backdate (days)' },
                  ].map((field) => (
                    <div key={field.key}>
                      <label className="block text-zinc-700">{field.label}</label>
                      <input
                        type="number"
                        min="0"
                        value={settings[field.key as keyof AppSettings] as number}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            [field.key]: Number(e.target.value),
                          })
                        }
                        className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 font-mono-num text-zinc-900"
                      />
                    </div>
                  ))}
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-zinc-900 hover:bg-indigo-700"
                >
                  Save Configuration
                </button>
              </form>

              <div className="rounded-2xl border border-stone-200 bg-white p-6">
                <h2 className="font-display text-base font-bold text-zinc-900">Achievement Rules</h2>
                <div className="mt-4 space-y-2.5 max-h-[480px] overflow-y-auto">
                  {achievements.map((ach) => (
                    <div key={ach.id} className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
                      <div>
                        <p className="font-semibold text-zinc-900">
                          {ach.name} <span className="text-zinc-500">({ach.category})</span>
                        </p>
                        <p className="text-zinc-500">{ach.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleAchievement(ach)}
                        className={`shrink-0 rounded-lg px-2.5 py-1 font-semibold ${
                          ach.is_active
                            ? 'bg-emerald-500/15 text-emerald-700'
                            : 'bg-stone-100 text-zinc-500'
                        }`}
                      >
                        {ach.is_active ? 'Active' : 'Disabled'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: AUDIT LOGS */}
          {tab === 'audit' && (
            <div className="rounded-2xl border border-stone-200 bg-white p-6">
              <h2 className="font-display text-base font-bold text-zinc-900">Admin Audit Trail</h2>
              <div className="mt-4 divide-y divide-stone-200 max-h-[520px] overflow-y-auto text-xs">
                {auditLogs.map((log) => (
                  <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                    <div>
                      <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono-num text-[11px] text-indigo-700">
                        {log.action}
                      </span>
                      <span className="ml-2 text-zinc-700">{log.entity_type}</span>
                      <span className="ml-2 text-zinc-500">{JSON.stringify(log.details)}</span>
                    </div>
                    <span className="shrink-0 text-[11px] text-zinc-500">
                      {formatIstTimestampLabel(log.created_at, true)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Edit Student Modal */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-zinc-900">Edit Student</h3>
            <form onSubmit={handleSaveStudent} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-zinc-700">Full Name</label>
                <input
                  type="text"
                  required
                  value={sName}
                  onChange={(e) => setSName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-zinc-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-700">Category</label>
                  <select
                    value={sCat}
                    onChange={(e) => setSCat(e.target.value as PrepCategory)}
                    className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-zinc-900"
                  >
                    <option value="full_time">Full-time Preparation</option>
                    <option value="job_prep">Job + Preparation</option>
                  </select>
                </div>
                <div>
                  <label className="block text-zinc-700">Daily Target (hrs)</label>
                  <input
                    type="number"
                    step="0.25"
                    min="0.25"
                    max="24"
                    required
                    value={sTarget}
                    onChange={(e) => setSTarget(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-mono-num text-zinc-900"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-700">Target Exam</label>
                  <input
                    type="text"
                    required
                    value={sExam}
                    onChange={(e) => setSExam(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-zinc-900"
                  />
                </div>
                <div>
                  <label className="block text-zinc-700">Role</label>
                  <select
                    value={sRole}
                    onChange={(e) => setSRole(e.target.value as 'student' | 'admin')}
                    className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-zinc-900"
                  >
                    <option value="student">Student</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="rounded-xl border border-stone-200 px-4 py-2 font-semibold text-zinc-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700"
                >
                  Save Student
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Report Modal */}
      {editingReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-zinc-900">Correct Study Report</h3>
            <form onSubmit={handleSaveReportEdit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-zinc-700">Duration (minutes)</label>
                <input
                  type="number"
                  min="1"
                  max="1440"
                  required
                  value={rMins}
                  onChange={(e) => setRMins(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-mono-num text-zinc-900"
                />
              </div>
              <div>
                <label className="block text-zinc-700">Subject</label>
                <input
                  type="text"
                  required
                  value={rSubject}
                  onChange={(e) => setRSubject(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-zinc-900"
                />
              </div>
              <div>
                <label className="block text-zinc-700">Description</label>
                <textarea
                  rows={3}
                  required
                  value={rDesc}
                  onChange={(e) => setRDesc(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-zinc-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingReport(null)}
                  className="rounded-xl border border-stone-200 px-4 py-2 font-semibold text-zinc-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700"
                >
                  Save Correction
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
