import { Clock, ShieldAlert, Ban, RefreshCw, LogOut } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { formatPrepCategory } from '../lib/gamification';
import { useState } from 'react';

export function AccountStatusPage() {
  const { profile, refreshProfile, signOut } = useAuth();
  const [checking, setChecking] = useState(false);

  if (!profile) return null;

  const handleRefresh = async () => {
    setChecking(true);
    try {
      await refreshProfile();
    } finally {
      setChecking(false);
    }
  };

  const isPending = profile.status === 'pending';
  const isRejected = profile.status === 'rejected';
  const isDeactivated = !profile.is_active;

  return (
    <div className="min-h-screen bg-[#070B14] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#0D1424] p-8 shadow-2xl">
        <div className="flex items-center gap-3">
          {isPending && (
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300">
              <Clock className="h-6 w-6" />
            </div>
          )}
          {isRejected && (
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300">
              <Ban className="h-6 w-6" />
            </div>
          )}
          {!isPending && !isRejected && isDeactivated && (
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-700/40 border border-slate-600/40 text-slate-300">
              <ShieldAlert className="h-6 w-6" />
            </div>
          )}
          <div>
            <h1 className="font-display text-xl font-bold text-white">
              {isPending
                ? 'Approval Pending'
                : isRejected
                  ? 'Registration Not Approved'
                  : 'Account Deactivated'}
            </h1>
            <p className="text-xs text-slate-400">
              {isPending
                ? 'Your membership request is awaiting administrator review.'
                : isRejected
                  ? 'Your registration request was declined by the administrator.'
                  : 'Your account is currently deactivated by the administrator.'}
            </p>
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-slate-800 bg-[#070B14]/70 p-4 space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-400">Name</span>
            <span className="font-medium text-slate-200">{profile.full_name}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Category</span>
            <span className="font-medium text-slate-200">{formatPrepCategory(profile.prep_category)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Daily Target</span>
            <span className="font-mono-num font-medium text-slate-200">{profile.daily_target_hours} hrs</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Target Exam</span>
            <span className="font-medium text-slate-200">{profile.target_exam}</span>
          </div>
          {profile.rejection_reason && (
            <div className="pt-2 border-t border-slate-800 text-rose-300">
              Reason: {profile.rejection_reason}
            </div>
          )}
        </div>

        <p className="mt-4 text-xs text-slate-400">
          Pending or inactive accounts cannot access the leaderboard or submit daily study reports.
        </p>

        <div className="mt-6 flex flex-col sm:flex-row gap-3">
          {isPending && (
            <button
              type="button"
              onClick={handleRefresh}
              disabled={checking}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
              <span>Check Approval Status</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => signOut()}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
