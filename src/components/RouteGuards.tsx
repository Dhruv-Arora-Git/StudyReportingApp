import React from 'react';
import { Navigate } from 'react-router-dom';
import { Loader2, Database } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { isSupabaseConfigured } from '../lib/supabase';
import { AppShell } from './AppShell';

export function SetupNotice() {
  return (
    <div className="min-h-screen bg-[#070B14] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-xl rounded-2xl border border-amber-500/30 bg-[#0D1424] p-8 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/100/15 text-amber-300">
            <Database className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-white">Supabase Configuration Needed</h1>
            <p className="text-xs text-slate-400">Connect your cloud PostgreSQL backend to run Study League.</p>
          </div>
        </div>
        <ol className="mt-6 space-y-2.5 text-sm text-slate-300 list-decimal list-inside">
          <li>Create a free Supabase project and run the SQL migrations in <code className="text-cyan-300">supabase/migrations/</code>.</li>
          <li>Copy <code className="text-cyan-300">.env.example</code> to <code className="text-cyan-300">.env</code>.</li>
          <li>Set <code className="text-cyan-300">VITE_SUPABASE_URL</code> and <code className="text-cyan-300">VITE_SUPABASE_ANON_KEY</code>.</li>
          <li>Restart the Vite dev server.</li>
        </ol>
      </div>
    </div>
  );
}

function FullscreenLoader() {
  return (
    <div className="min-h-screen bg-[#0A0D14] flex flex-col items-center justify-center gap-3 text-slate-400">
      <Loader2 className="h-7 w-7 animate-spin text-blue-400" />
      <p className="text-xs font-medium tracking-wide">Loading Study League...</p>
    </div>
  );
}

export function GuestOnly({ children }: { children: React.ReactNode }) {
  const { session, profile, loading, isRecoveryMode } = useAuth();
  if (!isSupabaseConfigured) return <SetupNotice />;
  if (loading) return <FullscreenLoader />;
  if (isRecoveryMode) return <Navigate to="/reset-password" replace />;
  if (session && profile) {
    if (profile.status !== 'approved' || !profile.is_active) {
      return <Navigate to="/status" replace />;
    }
    return <Navigate to="/leaderboard" replace />;
  }
  return <>{children}</>;
}

export function RequireStatusGate({ children }: { children: React.ReactNode }) {
  const { session, profile, loading } = useAuth();
  if (!isSupabaseConfigured) return <SetupNotice />;
  if (loading) return <FullscreenLoader />;
  if (!session) return <Navigate to="/login" replace />;
  if (profile && profile.status === 'approved' && profile.is_active) {
    return <Navigate to="/leaderboard" replace />;
  }
  return <>{children}</>;
}

export function RequireApproved({ children }: { children: React.ReactNode }) {
  const { session, profile, loading, isRecoveryMode } = useAuth();
  if (!isSupabaseConfigured) return <SetupNotice />;
  if (loading) return <FullscreenLoader />;
  if (isRecoveryMode) return <Navigate to="/reset-password" replace />;
  if (!session) return <Navigate to="/login" replace />;
  if (!profile) return <FullscreenLoader />;
  if (profile.status !== 'approved' || !profile.is_active) {
    return <Navigate to="/status" replace />;
  }
  return <AppShell>{children}</AppShell>;
}

export function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { profile, loading } = useAuth();
  if (loading) return <FullscreenLoader />;
  if (!profile || profile.role !== 'admin') {
    return <Navigate to="/leaderboard" replace />;
  }
  return <>{children}</>;
}
