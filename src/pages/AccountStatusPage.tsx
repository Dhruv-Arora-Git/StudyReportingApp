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
    <div className="min-h-screen bg-[#F7F6F2] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg rounded-2xl border border-stone-200 bg-white p-8 shadow-lg">
        <div className="flex items-center gap-3">
          {isPending && (
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 border border-amber-200 text-amber-600">
              <Clock className="h-6 w-6" />
            </div>
          )}
          {isRejected && (
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-50 border border-rose-200 text-rose-600">
              <Ban className="h-6 w-6" />
            </div>
          )}
          {!isPending && !isRejected && isDeactivated && (
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-stone-100 border border-stone-200 text-zinc-600">
              <ShieldAlert className="h-6 w-6" />
            </div>
          )}
          <div>
            <h1 className="font-display text-xl font-bold text-zinc-900">
              {isPending
                ? 'Approval Pending'
                : isRejected
                  ? 'Registration Not Approved'
                  : 'Account Deactivated'}
            </h1>
            <p className="text-xs text-zinc-500">
              {isPending
                ? 'Your membership request is awaiting administrator review.'
                : isRejected
                  ? 'Your registration request was declined by the administrator.'
                  : 'Your account is currently deactivated by the administrator.'}
            </p>
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-stone-200 bg-stone-50 p-4 space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-zinc-500">Name</span>
            <span className="font-medium text-zinc-900">{profile.full_name}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">Category</span>
            <span className="font-medium text-zinc-900">{formatPrepCategory(profile.prep_category)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">Daily Target</span>
            <span className="font-mono-num font-medium text-zinc-900">{profile.daily_target_hours} hrs</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">Target Exam</span>
            <span className="font-medium text-zinc-900">{profile.target_exam}</span>
          </div>
          {profile.rejection_reason && (
            <div className="pt-2 border-t border-stone-200 text-rose-600">
              Reason: {profile.rejection_reason}
            </div>
          )}
        </div>

        <p className="mt-4 text-xs text-zinc-500">
          Pending or inactive accounts cannot access the leaderboard or submit daily study reports.
        </p>

        <div className="mt-6 flex flex-col sm:flex-row gap-3">
          {isPending && (
            <button
              type="button"
              onClick={handleRefresh}
              disabled={checking}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
              <span>Check Approval Status</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => signOut()}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-stone-50"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
