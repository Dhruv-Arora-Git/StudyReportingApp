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
  adminUpdateShopItem,
  adminUpdateStudent,
  deleteStudyReport,
  fetchAchievementsCatalog,
  fetchAppSettings,
  fetchLeaderboard,
  fetchShopItems,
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
  ShopItem,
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
  const [shopItems, setShopItems] = useState<ShopItem[]>([]);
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
      const [u, comp, rep, sd, tx, set, ach, logs, shop] = await Promise.all([
        adminFetchAllProfiles(),
        adminGetComplianceSummary(complianceDate),
        adminFetchAllReports(150),
        adminFetchAllSickDays(),
        adminFetchAllSparksTransactions(150),
        fetchAppSettings(),
        fetchAchievementsCatalog(),
        adminFetchAuditLogs(80),
        fetchShopItems().catch(() => [] as ShopItem[]),
      ]);
      setUsers(u);
      setCompliance(comp);
      setReports(rep);
      setSickDays(sd);
      setTransactions(tx);
      setSettings(set);
      setAchievements(ach);
      setAuditLogs(logs);
      setShopItems(shop);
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
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-300">
            <ShieldCheck className="h-4 w-4" />
            <span>Administrator Control Center</span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold text-white">Cohort Operations</h1>
          <p className="mt-1 text-xs text-slate-400">
            All permissions, approvals, and ledger reversals are enforced server-side via PostgreSQL RLS &amp; RPCs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportLeaderboardCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/[0.06]"
          >
            <Download className="h-3.5 w-3.5 text-cyan-400" />
            <span>Leaderboard CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportReportsCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/[0.06]"
          >
            <Download className="h-3.5 w-3.5 text-emerald-400" />
            <span>Reports CSV</span>
          </button>
        </div>
      </div>

      {/* Group Stat Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/[0.08] bg-[#121722] p-4">
          <p className="text-xs text-slate-400">Pending Approvals</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-amber-300">{pendingUsers.length}</p>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-[#121722] p-4">
          <p className="text-xs text-slate-400">Active Approved Students</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-emerald-300">{approvedCount}</p>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-[#121722] p-4">
          <p className="text-xs text-slate-400">Group Cumulative Hours</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-blue-300">{formatHours(groupHours)} hrs</p>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-[#121722] p-4">
          <p className="text-xs text-slate-400">Logged Sessions Loaded</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-white">{reports.length}</p>
        </div>
      </div>

      {/* Tab Bar */}
      <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1.5 rounded-2xl border border-white/[0.08] bg-[#121722] p-2">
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
                  ? 'bg-blue-500 text-white'
                  : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-200'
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
                <div className="rounded-2xl border border-amber-500/35 bg-[#121722] p-6">
                  <h2 className="font-display text-base font-bold text-amber-800">
                    Pending Registration Requests ({pendingUsers.length})
                  </h2>
                  <div className="mt-4 divide-y divide-white/[0.06]">
                    {pendingUsers.map((u) => (
                      <div key={u.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="text-sm font-semibold text-white">{u.full_name}</p>
                          <p className="text-xs text-slate-400">
                            {u.email} • {formatPrepCategory(u.prep_category)} • Target: {u.daily_target_hours}h • Exam: {u.target_exam}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleApprove(u.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500/150"
                          >
                            <Check className="h-3.5 w-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReject(u.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/100/15 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/100/25"
                          >
                            <X className="h-3.5 w-3.5" /> Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-white/[0.08] bg-[#121722] p-4 sm:p-6 overflow-x-auto">
                <h2 className="font-display text-base font-bold text-white">All Registered Users</h2>
                <table className="mt-4 w-full min-w-[640px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-slate-400">
                      <th className="pb-2.5 pr-4">Student</th>
                      <th className="pb-2.5 pr-4">Category / Exam</th>
                      <th className="pb-2.5 pr-4">Target</th>
                      <th className="pb-2.5 pr-4">Status</th>
                      <th className="pb-2.5 pr-4">Stats</th>
                      <th className="pb-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {users.map((u) => (
                      <tr key={u.id} className="hover:bg-[#0A0D14]/70">
                        <td className="py-3 pr-4">
                          <p className="font-semibold text-white">
                            {u.full_name}{' '}
                            {u.role === 'admin' && (
                              <span className="ml-1 rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] text-blue-300">
                                ADMIN
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-400">{u.email}</p>
                        </td>
                        <td className="py-3 pr-4 text-slate-300">
                          <p>{formatPrepCategory(u.prep_category)}</p>
                          <p className="text-[11px] text-slate-400">{u.target_exam}</p>
                        </td>
                        <td className="py-3 pr-4 font-mono-num text-slate-200">{u.daily_target_hours}h</td>
                        <td className="py-3 pr-4">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              !u.is_active
                                ? 'bg-slate-700 text-slate-300'
                                : u.status === 'approved'
                                  ? 'bg-emerald-500/150/15 text-emerald-300'
                                  : u.status === 'pending'
                                    ? 'bg-amber-500/100/15 text-amber-300'
                                    : 'bg-rose-500/100/15 text-rose-200'
                            }`}
                          >
                            {!u.is_active ? 'Deactivated' : u.status}
                          </span>
                        </td>
                        <td className="py-3 pr-4 font-mono-num text-slate-300">
                          {formatHours(Number(u.total_study_hours))}h • {u.current_streak}d • {u.sparks_balance} SPK
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditStudent(u)}
                              className="rounded-lg border border-white/[0.08] p-1.5 text-slate-300 hover:text-white"
                              title="Edit student"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            {u.id !== currentAdmin?.id && u.status === 'approved' && (
                              <button
                                type="button"
                                onClick={() => handleToggleActive(u)}
                                className="rounded-lg border border-white/[0.08] p-1.5 text-slate-300 hover:text-white"
                                title={u.is_active ? 'Deactivate account' : 'Reactivate account'}
                              >
                                {u.is_active ? <UserX className="h-3.5 w-3.5 text-rose-200" /> : <UserCheck className="h-3.5 w-3.5 text-emerald-300" />}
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
                <div className="rounded-2xl border border-white/[0.08] bg-[#121722] p-6 lg:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display text-base font-bold text-white">Daily Reporting Compliance</h2>
                    <input
                      type="date"
                      value={complianceDate}
                      max={todayIst}
                      onChange={(e) => setComplianceDate(e.target.value)}
                      className="rounded-lg border border-white/[0.08] bg-[#0A0D14] px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div className="mt-4 space-y-2">
                    {compliance.map((row) => (
                      <div
                        key={row.user_id}
                        className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#0A0D14]/70 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-white">{row.full_name}</span>
                          <span className="ml-2 text-slate-400">{row.target_exam}</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono-num text-slate-300">
                            {formatHours(Number(row.reported_hours))} / {formatHours(Number(row.daily_target))}h
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              row.compliance_status === 'target_met'
                                ? 'bg-emerald-500/150/15 text-emerald-300'
                                : row.compliance_status === 'streak_safe'
                                  ? 'bg-amber-500/100/15 text-amber-300'
                                  : row.compliance_status === 'sick_day'
                                    ? 'bg-sky-500/100/15 text-sky-300'
                                    : row.compliance_status === 'missing'
                                      ? 'bg-rose-500/100/15 text-rose-200'
                                      : 'bg-slate-700 text-slate-300'
                            }`}
                          >
                            {row.compliance_status.replace('_', ' ')}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/[0.08] bg-[#121722] p-6 space-y-5">
                  <div>
                    <h2 className="font-display text-base font-bold text-white">Missed-Report Evaluator</h2>
                    <p className="mt-1 text-xs text-slate-400">
                      Automated daily via Edge Function cron. Run manually here for a specific past IST date if needed.
                    </p>
                    <div className="mt-3 flex gap-2">
                      <input
                        type="date"
                        max={shiftIstDate(todayIst, -1)}
                        value={evalDate}
                        onChange={(e) => setEvalDate(e.target.value)}
                        className="flex-1 rounded-lg border border-white/[0.08] bg-[#0A0D14] px-2.5 py-2 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={handleRunEvaluation}
                        disabled={runningEval}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-500/100 disabled:opacity-60"
                      >
                        {runningEval ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                        <span>Evaluate</span>
                      </button>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-white/[0.08]">
                    <h3 className="font-display text-sm font-bold text-white">Sick-Day Declarations</h3>
                    <div className="mt-3 space-y-2 max-h-60 overflow-y-auto">
                      {sickDays.map((sd) => (
                        <div key={sd.id} className="rounded-xl border border-white/[0.08] bg-[#0A0D14]/70 p-2.5 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-white">{sd.profiles?.full_name ?? sd.user_id}</span>
                            <span className="text-slate-400">{formatIstDateLabel(sd.sick_date)}</span>
                          </div>
                          {sd.reason && <p className="mt-1 text-slate-400">{sd.reason}</p>}
                          <div className="mt-2 flex items-center justify-between">
                            <span className={sd.status === 'approved' ? 'text-sky-300' : 'text-rose-200'}>
                              {sd.status}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleOverrideSick(sd)}
                              className="text-[11px] font-semibold text-blue-300 hover:underline"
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
              <div className="rounded-2xl border border-white/[0.08] bg-[#121722] p-6">
                <h2 className="font-display text-base font-bold text-white">All Study Reports</h2>
                <div className="mt-4 divide-y divide-white/[0.06] max-h-[500px] overflow-y-auto">
                  {reports.map((r) => (
                    <div key={r.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-white">{r.profiles?.full_name ?? r.user_id}</span>
                          <span className="text-slate-400">• {formatIstDateLabel(r.study_date)}</span>
                          <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono-num text-blue-300">
                            {formatMinutesToHrMin(r.duration_minutes)}
                          </span>
                          <span className="text-blue-300 font-medium">{r.subject}</span>
                        </div>
                        <p className="mt-1 text-xs text-slate-400">{r.description}</p>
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
                          className="rounded-lg border border-white/[0.08] p-1.5 text-slate-300 hover:text-white"
                          title="Correct report"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteReport(r.id)}
                          className="rounded-lg border border-white/[0.08] p-1.5 text-slate-300 hover:text-rose-200"
                          title="Delete report"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {shopItems.length > 0 && (
                <div className="rounded-2xl border border-white/[0.08] bg-[#121722] p-6 lg:col-span-2">
                  <h2 className="font-display text-base font-bold text-white">Shop &amp; Perks Catalog</h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Configure SPARKS cost, monthly purchase caps, and availability for perks and cosmetics.
                  </p>
                  <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                    {shopItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-col justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0A0D14]/70 p-3.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold text-white">
                              {item.name}{' '}
                              <span className="text-[11px] uppercase text-slate-400">({item.category})</span>
                            </p>
                            <p className="mt-0.5 text-slate-400">{item.description}</p>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const updated = await adminUpdateShopItem({
                                  itemId: item.id,
                                  cost: item.cost,
                                  monthlyLimit: item.monthly_limit,
                                  isActive: !item.is_active,
                                });
                                setShopItems((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
                                pushToast({ title: `${item.name} ${updated.is_active ? 'enabled' : 'disabled'}`, variant: 'success' });
                              } catch (err) {
                                pushToast({ title: 'Update failed', message: err instanceof Error ? err.message : 'Error', variant: 'error' });
                              }
                            }}
                            className={`shrink-0 rounded-lg px-2.5 py-1 font-semibold ${
                              item.is_active
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-white/[0.06] text-slate-400'
                            }`}
                          >
                            {item.is_active ? 'Active' : 'Disabled'}
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.06]">
                          <label className="flex items-center gap-1.5 text-slate-400">
                            <span>Cost:</span>
                            <input
                              type="number"
                              min={1}
                              value={item.cost}
                              onChange={(e) => {
                                const val = Number(e.target.value) || 1;
                                setShopItems((prev) =>
                                  prev.map((x) => (x.id === item.id ? { ...x, cost: val } : x))
                                );
                              }}
                              className="w-20 rounded-lg border border-white/10 bg-[#121722] px-2 py-1 font-mono-num text-white"
                            />
                          </label>
                          <label className="flex items-center gap-1.5 text-slate-400">
                            <span>Mo. limit:</span>
                            <input
                              type="number"
                              min={1}
                              placeholder="None"
                              value={item.monthly_limit ?? ''}
                              onChange={(e) => {
                                const val = e.target.value === '' ? null : Math.max(1, Number(e.target.value));
                                setShopItems((prev) =>
                                  prev.map((x) => (x.id === item.id ? { ...x, monthly_limit: val } : x))
                                );
                              }}
                              className="w-16 rounded-lg border border-white/10 bg-[#121722] px-2 py-1 font-mono-num text-white"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const updated = await adminUpdateShopItem({
                                  itemId: item.id,
                                  cost: item.cost,
                                  monthlyLimit: item.monthly_limit,
                                  isActive: item.is_active,
                                });
                                setShopItems((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
                                pushToast({ title: `Saved ${item.name}`, variant: 'success' });
                              } catch (err) {
                                pushToast({ title: 'Save failed', message: err instanceof Error ? err.message : 'Error', variant: 'error' });
                              }
                            }}
                            className="ml-auto rounded-lg bg-blue-500 px-3 py-1 font-semibold text-white hover:bg-blue-400"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: SPARKS LEDGER & ADJUSTMENTS */}
          {tab === 'sparks' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="rounded-2xl border border-white/[0.08] bg-[#121722] p-6">
                <h2 className="font-display text-base font-bold text-white">Manual SPARKS Adjustment</h2>
                <p className="mt-1 text-xs text-slate-400">
                  Award bonus SPARKS or apply manual corrections with an audit record.
                </p>
                <form onSubmit={handleManualAdjust} className="mt-4 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300">Student</label>
                    <select
                      value={adjUserId}
                      onChange={(e) => setAdjUserId(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3 py-2 text-xs text-white"
                    >
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.full_name} ({formatSparks(u.sparks_balance)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300">Amount (+ or -)</label>
                    <input
                      type="number"
                      required
                      value={adjAmount}
                      onChange={(e) => setAdjAmount(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3 py-2 text-xs font-mono-num text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300">Audit Reason</label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      value={adjReason}
                      onChange={(e) => setAdjReason(e.target.value)}
                      placeholder="e.g. Mock test topper bonus"
                      className="mt-1 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-blue-500 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500"
                  >
                    Apply SPARKS Adjustment
                  </button>
                </form>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#121722] p-6 lg:col-span-2">
                <h2 className="font-display text-base font-bold text-white">All SPARKS Transactions</h2>
                <div className="mt-4 divide-y divide-white/[0.06] max-h-[540px] overflow-y-auto">
                  {transactions.map((tx) => (
                    <div key={tx.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <p className={`font-medium text-slate-200 ${tx.is_reversed ? 'line-through opacity-60' : ''}`}>
                          <span className="text-white font-semibold">{tx.profiles?.full_name ?? tx.user_id}:</span>{' '}
                          {tx.description}
                        </p>
                        <p className="text-[10px] text-slate-400">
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
                            className="rounded-lg border border-white/[0.08] px-2 py-1 text-[11px] text-amber-300 hover:border-amber-400/50"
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

              {shopItems.length > 0 && (
                <div className="rounded-2xl border border-white/[0.08] bg-[#121722] p-6 lg:col-span-2">
                  <h2 className="font-display text-base font-bold text-white">Shop &amp; Perks Catalog</h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Configure SPARKS cost, monthly purchase caps, and availability for perks and cosmetics.
                  </p>
                  <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                    {shopItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-col justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0A0D14]/70 p-3.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold text-white">
                              {item.name}{' '}
                              <span className="text-[11px] uppercase text-slate-400">({item.category})</span>
                            </p>
                            <p className="mt-0.5 text-slate-400">{item.description}</p>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const updated = await adminUpdateShopItem({
                                  itemId: item.id,
                                  cost: item.cost,
                                  monthlyLimit: item.monthly_limit,
                                  isActive: !item.is_active,
                                });
                                setShopItems((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
                                pushToast({ title: `${item.name} ${updated.is_active ? 'enabled' : 'disabled'}`, variant: 'success' });
                              } catch (err) {
                                pushToast({ title: 'Update failed', message: err instanceof Error ? err.message : 'Error', variant: 'error' });
                              }
                            }}
                            className={`shrink-0 rounded-lg px-2.5 py-1 font-semibold ${
                              item.is_active
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-white/[0.06] text-slate-400'
                            }`}
                          >
                            {item.is_active ? 'Active' : 'Disabled'}
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.06]">
                          <label className="flex items-center gap-1.5 text-slate-400">
                            <span>Cost:</span>
                            <input
                              type="number"
                              min={1}
                              value={item.cost}
                              onChange={(e) => {
                                const val = Number(e.target.value) || 1;
                                setShopItems((prev) =>
                                  prev.map((x) => (x.id === item.id ? { ...x, cost: val } : x))
                                );
                              }}
                              className="w-20 rounded-lg border border-white/10 bg-[#121722] px-2 py-1 font-mono-num text-white"
                            />
                          </label>
                          <label className="flex items-center gap-1.5 text-slate-400">
                            <span>Mo. limit:</span>
                            <input
                              type="number"
                              min={1}
                              placeholder="None"
                              value={item.monthly_limit ?? ''}
                              onChange={(e) => {
                                const val = e.target.value === '' ? null : Math.max(1, Number(e.target.value));
                                setShopItems((prev) =>
                                  prev.map((x) => (x.id === item.id ? { ...x, monthly_limit: val } : x))
                                );
                              }}
                              className="w-16 rounded-lg border border-white/10 bg-[#121722] px-2 py-1 font-mono-num text-white"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const updated = await adminUpdateShopItem({
                                  itemId: item.id,
                                  cost: item.cost,
                                  monthlyLimit: item.monthly_limit,
                                  isActive: item.is_active,
                                });
                                setShopItems((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
                                pushToast({ title: `Saved ${item.name}`, variant: 'success' });
                              } catch (err) {
                                pushToast({ title: 'Save failed', message: err instanceof Error ? err.message : 'Error', variant: 'error' });
                              }
                            }}
                            className="ml-auto rounded-lg bg-blue-500 px-3 py-1 font-semibold text-white hover:bg-blue-400"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: CONFIGURE SPARKS RULES & ACHIEVEMENTS */}
          {tab === 'rules' && settings && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <form onSubmit={handleSaveSettings} className="rounded-2xl border border-white/[0.08] bg-[#121722] p-6 space-y-4">
                <h2 className="font-display text-base font-bold text-white">SPARKS &amp; Reporting Configuration</h2>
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
                      <label className="block text-slate-300">{field.label}</label>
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
                        className="mt-1 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3 py-2 font-mono-num text-white"
                      />
                    </div>
                  ))}
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-blue-500 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-400"
                >
                  Save Configuration
                </button>
              </form>

              <div className="rounded-2xl border border-white/[0.08] bg-[#121722] p-6">
                <h2 className="font-display text-base font-bold text-white">Achievement Rules</h2>
                <div className="mt-4 space-y-2.5 max-h-[480px] overflow-y-auto">
                  {achievements.map((ach) => (
                    <div key={ach.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0A0D14]/70 p-3 text-xs">
                      <div>
                        <p className="font-semibold text-white">
                          {ach.name} <span className="text-slate-400">({ach.category})</span>
                        </p>
                        <p className="text-slate-400">{ach.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleAchievement(ach)}
                        className={`shrink-0 rounded-lg px-2.5 py-1 font-semibold ${
                          ach.is_active
                            ? 'bg-emerald-500/150/15 text-emerald-300'
                            : 'bg-white/[0.06] text-slate-400'
                        }`}
                      >
                        {ach.is_active ? 'Active' : 'Disabled'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {shopItems.length > 0 && (
                <div className="rounded-2xl border border-white/[0.08] bg-[#121722] p-6 lg:col-span-2">
                  <h2 className="font-display text-base font-bold text-white">Shop &amp; Perks Catalog</h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Configure SPARKS cost, monthly purchase caps, and availability for perks and cosmetics.
                  </p>
                  <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                    {shopItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-col justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0A0D14]/70 p-3.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold text-white">
                              {item.name}{' '}
                              <span className="text-[11px] uppercase text-slate-400">({item.category})</span>
                            </p>
                            <p className="mt-0.5 text-slate-400">{item.description}</p>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const updated = await adminUpdateShopItem({
                                  itemId: item.id,
                                  cost: item.cost,
                                  monthlyLimit: item.monthly_limit,
                                  isActive: !item.is_active,
                                });
                                setShopItems((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
                                pushToast({ title: `${item.name} ${updated.is_active ? 'enabled' : 'disabled'}`, variant: 'success' });
                              } catch (err) {
                                pushToast({ title: 'Update failed', message: err instanceof Error ? err.message : 'Error', variant: 'error' });
                              }
                            }}
                            className={`shrink-0 rounded-lg px-2.5 py-1 font-semibold ${
                              item.is_active
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-white/[0.06] text-slate-400'
                            }`}
                          >
                            {item.is_active ? 'Active' : 'Disabled'}
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.06]">
                          <label className="flex items-center gap-1.5 text-slate-400">
                            <span>Cost:</span>
                            <input
                              type="number"
                              min={1}
                              value={item.cost}
                              onChange={(e) => {
                                const val = Number(e.target.value) || 1;
                                setShopItems((prev) =>
                                  prev.map((x) => (x.id === item.id ? { ...x, cost: val } : x))
                                );
                              }}
                              className="w-20 rounded-lg border border-white/10 bg-[#121722] px-2 py-1 font-mono-num text-white"
                            />
                          </label>
                          <label className="flex items-center gap-1.5 text-slate-400">
                            <span>Mo. limit:</span>
                            <input
                              type="number"
                              min={1}
                              placeholder="None"
                              value={item.monthly_limit ?? ''}
                              onChange={(e) => {
                                const val = e.target.value === '' ? null : Math.max(1, Number(e.target.value));
                                setShopItems((prev) =>
                                  prev.map((x) => (x.id === item.id ? { ...x, monthly_limit: val } : x))
                                );
                              }}
                              className="w-16 rounded-lg border border-white/10 bg-[#121722] px-2 py-1 font-mono-num text-white"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const updated = await adminUpdateShopItem({
                                  itemId: item.id,
                                  cost: item.cost,
                                  monthlyLimit: item.monthly_limit,
                                  isActive: item.is_active,
                                });
                                setShopItems((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
                                pushToast({ title: `Saved ${item.name}`, variant: 'success' });
                              } catch (err) {
                                pushToast({ title: 'Save failed', message: err instanceof Error ? err.message : 'Error', variant: 'error' });
                              }
                            }}
                            className="ml-auto rounded-lg bg-blue-500 px-3 py-1 font-semibold text-white hover:bg-blue-400"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: AUDIT LOGS */}
          {tab === 'audit' && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#121722] p-6">
              <h2 className="font-display text-base font-bold text-white">Admin Audit Trail</h2>
              <div className="mt-4 divide-y divide-white/[0.06] max-h-[520px] overflow-y-auto text-xs">
                {auditLogs.map((log) => (
                  <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                    <div>
                      <span className="rounded bg-blue-500/15 px-1.5 py-0.5 font-mono-num text-[11px] text-blue-300">
                        {log.action}
                      </span>
                      <span className="ml-2 text-slate-300">{log.entity_type}</span>
                      <span className="ml-2 text-slate-400">{JSON.stringify(log.details)}</span>
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-400">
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
          <div className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#121722] p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-white">Edit Student</h3>
            <form onSubmit={handleSaveStudent} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-slate-300">Full Name</label>
                <input
                  type="text"
                  required
                  value={sName}
                  onChange={(e) => setSName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3 py-2 text-sm text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300">Category</label>
                  <select
                    value={sCat}
                    onChange={(e) => setSCat(e.target.value as PrepCategory)}
                    className="mt-1 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3 py-2 text-sm text-white"
                  >
                    <option value="full_time">Full-time Preparation</option>
                    <option value="job_prep">Job + Preparation</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300">Daily Target (hrs)</label>
                  <input
                    type="number"
                    step="0.25"
                    min="0.25"
                    max="24"
                    required
                    value={sTarget}
                    onChange={(e) => setSTarget(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3 py-2 text-sm font-mono-num text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300">Target Exam</label>
                  <input
                    type="text"
                    required
                    value={sExam}
                    onChange={(e) => setSExam(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300">Role</label>
                  <select
                    value={sRole}
                    onChange={(e) => setSRole(e.target.value as 'student' | 'admin')}
                    className="mt-1 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3 py-2 text-sm text-white"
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
                  className="rounded-xl border border-white/[0.08] px-4 py-2 font-semibold text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-blue-500 px-4 py-2 font-semibold text-white hover:bg-blue-400"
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
          <div className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#121722] p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-white">Correct Study Report</h3>
            <form onSubmit={handleSaveReportEdit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-slate-300">Duration (minutes)</label>
                <input
                  type="number"
                  min="1"
                  max="1440"
                  required
                  value={rMins}
                  onChange={(e) => setRMins(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3 py-2 text-sm font-mono-num text-white"
                />
              </div>
              <div>
                <label className="block text-slate-300">Subject</label>
                <input
                  type="text"
                  required
                  value={rSubject}
                  onChange={(e) => setRSubject(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-slate-300">Description</label>
                <textarea
                  rows={3}
                  required
                  value={rDesc}
                  onChange={(e) => setRDesc(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3 py-2 text-sm text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingReport(null)}
                  className="rounded-xl border border-white/[0.08] px-4 py-2 font-semibold text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-blue-500 px-4 py-2 font-semibold text-white hover:bg-blue-400"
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
