import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { getTodayIst } from '../lib/dateIst';
import {
  findScheduledTarget,
  resolveEffectiveTarget,
  type TargetHistoryRow,
} from '../lib/targetResolution';
import type { PrepCategory, Profile } from '../types/database';

export interface RegisterPayload {
  fullName: string;
  email: string;
  password: string;
  prepCategory: PrepCategory;
  dailyTargetHours: number;
  targetExam: string;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  scheduledTarget?: TargetHistoryRow | null;
  loading: boolean;
  isRecoveryMode: boolean;
  clearRecoveryMode: () => void;
  refreshProfile: () => Promise<Profile | null>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (payload: RegisterPayload) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [scheduledTarget, setScheduledTarget] = useState<TargetHistoryRow | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isRecoveryMode, setIsRecoveryMode] = useState<boolean>(false);

  const fetchProfile = useCallback(async (uid: string): Promise<Profile | null> => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', uid)
      .maybeSingle();

    if (error) {
      console.error('Failed to fetch profile:', error.message);
      return null;
    }
    if (!data) {
      setProfile(null);
      setScheduledTarget(null);
      return null;
    }

    const todayIst = getTodayIst();
    const [{ data: historyRows }, { data: flexRows }] = await Promise.all([
      supabase
        .from('target_history')
        .select('daily_target_hours, effective_from, created_at')
        .eq('user_id', uid)
        .order('effective_from', { ascending: false }),
      supabase
        .from('perk_usages')
        .select('id')
        .eq('user_id', uid)
        .eq('item_id', 'target_flex')
        .eq('target_date', todayIst)
        .limit(1),
    ]);

    const history = (historyRows ?? []) as TargetHistoryRow[];
    const hasFlexToday = (flexRows?.length ?? 0) > 0;
    const effectiveToday = resolveEffectiveTarget(
      history,
      Number((data as Profile).daily_target_hours),
      todayIst,
      hasFlexToday
    );
    const nextScheduled = findScheduledTarget(history, todayIst);

    const resolvedProfile: Profile = {
      ...(data as Profile),
      daily_target_hours: effectiveToday,
    };

    setScheduledTarget(nextScheduled);
    setProfile(resolvedProfile);
    return resolvedProfile;
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!user?.id) return null;
    return fetchProfile(user.id);
  }, [user?.id, fetchProfile]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let mounted = true;

    const init = async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!mounted) return;
        setSession(data.session);
        setUser(data.session?.user ?? null);
        if (data.session?.user) {
          await fetchProfile(data.session.user.id);
        } else {
          setProfile(null);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    init();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, nextSession) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY') {
        setIsRecoveryMode(true);
      }
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        await fetchProfile(nextSession.user.id);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [fetchProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw error;
  }, []);

  const signUp = useCallback(async (payload: RegisterPayload) => {
    const redirectBase = `${window.location.origin}${import.meta.env.BASE_URL}`;
    const { data, error } = await supabase.auth.signUp({
      email: payload.email.trim(),
      password: payload.password,
      options: {
        emailRedirectTo: redirectBase,
        data: {
          full_name: payload.fullName.trim(),
          prep_category: payload.prepCategory,
          daily_target_hours: payload.dailyTargetHours,
          target_exam: payload.targetExam.trim(),
        },
      },
    });
    if (error) throw error;
    return { needsEmailConfirmation: !data.session };
  }, []);

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setProfile(null);
    setScheduledTarget(null);
    setSession(null);
    setUser(null);
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    const redirectTo = `${window.location.origin}${import.meta.env.BASE_URL}reset-password`;
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo,
    });
    if (error) throw error;
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
    setIsRecoveryMode(false);
  }, []);

  const clearRecoveryMode = useCallback(() => setIsRecoveryMode(false), []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        scheduledTarget,
        loading,
        isRecoveryMode,
        clearRecoveryMode,
        refreshProfile,
        signIn,
        signUp,
        signOut,
        requestPasswordReset,
        updatePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
