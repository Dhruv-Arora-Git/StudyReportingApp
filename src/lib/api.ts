import { supabase } from './supabase';
import { getTodayIst } from './dateIst';
import type {
  Achievement,
  AdminAuditLog,
  AdminComplianceRow,
  AppSettings,
  DailyAchievement,
  EarnedBadge,
  LeaderboardCategory,
  LeaderboardEntry,
  LeaderboardMode,
  PerkUsage,
  PersonalReward,
  PrepCategory,
  Profile,
  PublicProfileData,
  ReactionType,
  ShopItem,
  SickDay,
  SparksTransaction,
  StudyReaction,
  StudyReport,
  UserInventoryItem,
} from '../types/database';

function throwIfError<T>(data: T | null, error: { message: string } | null): T {
  if (error) {
    throw new Error(error.message);
  }
  return data as T;
}

export async function fetchAppSettings(): Promise<AppSettings> {
  const { data, error } = await supabase.from('app_settings').select('*').eq('id', 1).single();
  return throwIfError<AppSettings>(data as AppSettings, error);
}

export async function fetchLeaderboard(params: {
  mode: LeaderboardMode;
  category: LeaderboardCategory;
  startDate?: string;
  endDate?: string;
}): Promise<LeaderboardEntry[]> {
  const { data, error } = await supabase.rpc('get_leaderboard', {
    p_mode: params.mode,
    p_category: params.category,
    p_start_date: params.mode === 'custom' ? params.startDate ?? null : null,
    p_end_date: params.mode === 'custom' ? params.endDate ?? null : null,
  });
  return throwIfError<LeaderboardEntry[]>(data as LeaderboardEntry[], error) ?? [];
}

export async function fetchPublicProfile(userId: string): Promise<PublicProfileData> {
  const { data, error } = await supabase.rpc('get_public_profile', {
    p_user_id: userId,
  });
  return throwIfError<PublicProfileData>(data as PublicProfileData, error);
}

export async function fetchMyReports(userId: string, limit = 100): Promise<StudyReport[]> {
  const { data, error } = await supabase
    .from('study_reports')
    .select('*')
    .eq('user_id', userId)
    .order('study_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit);
  return throwIfError<StudyReport[]>(data as StudyReport[], error) ?? [];
}

export async function fetchMyReportsInRange(
  userId: string,
  startDate: string,
  endDate: string
): Promise<StudyReport[]> {
  const { data, error } = await supabase
    .from('study_reports')
    .select('*')
    .eq('user_id', userId)
    .gte('study_date', startDate)
    .lte('study_date', endDate)
    .order('study_date', { ascending: true })
    .order('created_at', { ascending: true });
  return throwIfError<StudyReport[]>(data as StudyReport[], error) ?? [];
}

export async function createStudyReport(payload: {
  user_id: string;
  study_date: string;
  duration_minutes: number;
  subject: string;
  description: string;
  notes?: string;
  session_time: string;
}): Promise<StudyReport> {
  if (payload.study_date !== getTodayIst()) {
    throw new Error(
      'Backdated and future study logs are not allowed. You can only log sessions for the current study day.'
    );
  }
  const { data, error } = await supabase
    .from('study_reports')
    .insert({
      user_id: payload.user_id,
      study_date: payload.study_date,
      duration_minutes: payload.duration_minutes,
      subject: payload.subject,
      description: payload.description,
      notes: payload.notes || null,
      session_time: payload.session_time,
    })
    .select('*')
    .single();
  return throwIfError<StudyReport>(data as StudyReport, error);
}

export async function submitYesterdayStudyReport(payload: {
  duration_minutes: number;
  subject: string;
  description: string;
  session_time: string;
}): Promise<StudyReport> {
  const { data, error } = await supabase.rpc('submit_yesterday_study_report', {
    p_duration_minutes: payload.duration_minutes,
    p_subject: payload.subject,
    p_description: payload.description,
    p_session_time: payload.session_time,
  });
  return throwIfError<StudyReport>(data as StudyReport, error);
}

export async function updateStudyReport(
  reportId: string,
  payload: {
    study_date: string;
    duration_minutes: number;
    subject: string;
    description: string;
    notes?: string;
    session_time: string;
  }
): Promise<StudyReport> {
  const { data, error } = await supabase
    .from('study_reports')
    .update({
      study_date: payload.study_date,
      duration_minutes: payload.duration_minutes,
      subject: payload.subject,
      description: payload.description,
      notes: payload.notes || null,
      session_time: payload.session_time,
    })
    .eq('id', reportId)
    .select('*')
    .single();
  return throwIfError<StudyReport>(data as StudyReport, error);
}

export async function deleteStudyReport(reportId: string): Promise<void> {
  const { error } = await supabase.from('study_reports').delete().eq('id', reportId);
  if (error) throw new Error(error.message);
}

export async function fetchMySickDays(userId: string): Promise<SickDay[]> {
  const { data, error } = await supabase
    .from('sick_days')
    .select('*')
    .eq('user_id', userId)
    .order('sick_date', { ascending: false })
    .limit(60);
  return throwIfError<SickDay[]>(data as SickDay[], error) ?? [];
}

export async function declareSickDay(payload: {
  user_id: string;
  sick_date: string;
  reason?: string;
}): Promise<SickDay> {
  if (payload.sick_date !== getTodayIst()) {
    throw new Error(
      'Backdated and future sick days are not allowed. You can only declare a sick day for the current study day.'
    );
  }
  const { data, error } = await supabase
    .from('sick_days')
    .insert({
      user_id: payload.user_id,
      sick_date: payload.sick_date,
      reason: payload.reason?.trim() || null,
    })
    .select('*')
    .single();
  return throwIfError<SickDay>(data as SickDay, error);
}

export async function updateOwnAvatarIcon(userId: string, iconId: string): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ avatar_url: `icon:${iconId}` })
    .eq('id', userId);
  if (error) throw new Error(error.message);
}

export async function updateOwnProfile(payload: {
  fullName: string;
  prepCategory: PrepCategory;
  dailyTargetHours: number;
  targetExam: string;
  avatarColor?: string;
}): Promise<Profile> {
  const { data, error } = await supabase.rpc('update_own_profile', {
    p_full_name: payload.fullName,
    p_prep_category: payload.prepCategory,
    p_daily_target_hours: payload.dailyTargetHours,
    p_target_exam: payload.targetExam,
    p_avatar_color: payload.avatarColor ?? null,
  });
  return throwIfError<Profile>(data as Profile, error);
}

export async function fetchAchievementsCatalog(): Promise<Achievement[]> {
  const { data, error } = await supabase
    .from('achievements')
    .select('*')
    .order('sort_order', { ascending: true });
  return throwIfError<Achievement[]>(data as Achievement[], error) ?? [];
}

export async function fetchUserEarnedBadges(userId: string): Promise<EarnedBadge[]> {
  const { data, error } = await supabase
    .from('user_achievements')
    .select('earned_date, earned_at, achievements(id, name, description, category, icon_key)')
    .eq('user_id', userId)
    .order('earned_at', { ascending: true });

  if (error) throw new Error(error.message);

  return (data ?? []).map((row: Record<string, unknown>) => {
    const ach = row.achievements as Record<string, unknown>;
    return {
      id: String(ach.id),
      name: String(ach.name),
      description: String(ach.description),
      category: ach.category as EarnedBadge['category'],
      icon_key: String(ach.icon_key),
      earned_date: String(row.earned_date),
      earned_at: String(row.earned_at),
    };
  });
}

export async function fetchMySparksTransactions(userId: string, limit = 100): Promise<SparksTransaction[]> {
  const { data, error } = await supabase
    .from('sparks_transactions')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  return throwIfError<SparksTransaction[]>(data as SparksTransaction[], error) ?? [];
}

// ============================================================================
// Daily Achievements, Peer Details & Reactions
// ============================================================================

export async function fetchDailyAchievement(
  userId: string,
  studyDate: string
): Promise<DailyAchievement | null> {
  const { data, error } = await supabase
    .from('daily_achievements')
    .select('*')
    .eq('user_id', userId)
    .eq('study_date', studyDate)
    .maybeSingle();
  if (error) {
    // Graceful fallback if 005 migration hasn't been applied yet
    return null;
  }
  return (data as DailyAchievement | null) ?? null;
}

export async function upsertDailyAchievement(
  userId: string,
  studyDate: string,
  content: string
): Promise<DailyAchievement> {
  const { data, error } = await supabase
    .from('daily_achievements')
    .upsert(
      {
        user_id: userId,
        study_date: studyDate,
        content: content.trim(),
      },
      { onConflict: 'user_id,study_date' }
    )
    .select('*')
    .single();
  return throwIfError<DailyAchievement>(data as DailyAchievement, error);
}

export async function fetchDayStudyReportsForUser(
  userId: string,
  studyDate: string
): Promise<StudyReport[]> {
  const { data, error } = await supabase
    .from('study_reports')
    .select('*')
    .eq('user_id', userId)
    .eq('study_date', studyDate)
    .order('created_at', { ascending: true });
  return throwIfError<StudyReport[]>(data as StudyReport[], error) ?? [];
}

export async function fetchReactionsForDate(reactionDate: string): Promise<StudyReaction[]> {
  const { data, error } = await supabase
    .from('study_reactions')
    .select('*')
    .eq('reaction_date', reactionDate);
  if (error) {
    // Graceful fallback if 005 migration hasn't been applied yet
    return [];
  }
  return (data as StudyReaction[]) ?? [];
}

export async function toggleStudyReaction(params: {
  reactorId: string;
  targetUserId: string;
  reactionDate: string;
  reactionType: ReactionType;
  currentlyActive: boolean;
}): Promise<void> {
  if (params.currentlyActive) {
    const { error } = await supabase
      .from('study_reactions')
      .delete()
      .eq('reactor_id', params.reactorId)
      .eq('target_user_id', params.targetUserId)
      .eq('reaction_date', params.reactionDate)
      .eq('reaction_type', params.reactionType);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from('study_reactions').insert({
      reactor_id: params.reactorId,
      target_user_id: params.targetUserId,
      reaction_date: params.reactionDate,
      reaction_type: params.reactionType,
    });
    if (error) throw new Error(error.message);
  }
}

// ============================================================================
// Admin APIs
// ============================================================================

export async function adminFetchAllProfiles(): Promise<Profile[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false });
  return throwIfError<Profile[]>(data as Profile[], error) ?? [];
}

export async function adminApproveUser(userId: string): Promise<Profile> {
  const { data, error } = await supabase.rpc('admin_approve_user', { p_user_id: userId });
  return throwIfError<Profile>(data as Profile, error);
}

export async function adminRejectUser(userId: string, reason?: string): Promise<Profile> {
  const { data, error } = await supabase.rpc('admin_reject_user', {
    p_user_id: userId,
    p_reason: reason ?? null,
  });
  return throwIfError<Profile>(data as Profile, error);
}

export async function adminSetUserActive(userId: string, isActive: boolean): Promise<Profile> {
  const { data, error } = await supabase.rpc('admin_set_user_active', {
    p_user_id: userId,
    p_is_active: isActive,
  });
  return throwIfError<Profile>(data as Profile, error);
}

export async function adminUpdateStudent(payload: {
  userId: string;
  fullName: string;
  prepCategory: PrepCategory;
  dailyTargetHours: number;
  targetExam: string;
  role?: 'student' | 'admin';
}): Promise<Profile> {
  const { data, error } = await supabase.rpc('admin_update_student', {
    p_user_id: payload.userId,
    p_full_name: payload.fullName,
    p_prep_category: payload.prepCategory,
    p_daily_target_hours: payload.dailyTargetHours,
    p_target_exam: payload.targetExam,
    p_role: payload.role ?? null,
  });
  return throwIfError<Profile>(data as Profile, error);
}

export async function adminFetchAllReports(limit = 150): Promise<
  (StudyReport & { profiles?: { full_name: string; target_exam: string } | null })[]
> {
  const { data, error } = await supabase
    .from('study_reports')
    .select('*, profiles(full_name, target_exam)')
    .order('study_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as (StudyReport & {
    profiles?: { full_name: string; target_exam: string } | null;
  })[];
}

export async function adminFetchAllSickDays(): Promise<
  (SickDay & { profiles?: { full_name: string } | null })[]
> {
  const { data, error } = await supabase
    .from('sick_days')
    .select('*, profiles!sick_days_user_id_fkey(full_name)')
    .order('sick_date', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []) as (SickDay & { profiles?: { full_name: string } | null })[];
}

export async function adminOverrideSickDay(
  sickDayId: string,
  status: 'approved' | 'overridden_rejected',
  adminNote?: string
): Promise<SickDay> {
  const { data, error } = await supabase.rpc('admin_override_sick_day', {
    p_sick_day_id: sickDayId,
    p_status: status,
    p_admin_note: adminNote ?? null,
  });
  return throwIfError<SickDay>(data as SickDay, error);
}

export async function adminFetchAllSparksTransactions(limit = 150): Promise<
  (SparksTransaction & { profiles?: { full_name: string } | null })[]
> {
  const { data, error } = await supabase
    .from('sparks_transactions')
    .select('*, profiles!sparks_transactions_user_id_fkey(full_name)')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as (SparksTransaction & { profiles?: { full_name: string } | null })[];
}

export async function adminReverseSparksTransaction(
  txId: string,
  reason: string
): Promise<SparksTransaction> {
  const { data, error } = await supabase.rpc('admin_reverse_sparks_transaction', {
    p_transaction_id: txId,
    p_reason: reason,
  });
  return throwIfError<SparksTransaction>(data as SparksTransaction, error);
}

export async function adminAdjustSparks(
  userId: string,
  amount: number,
  reason: string
): Promise<SparksTransaction> {
  const { data, error } = await supabase.rpc('admin_adjust_sparks', {
    p_user_id: userId,
    p_amount: amount,
    p_reason: reason,
  });
  return throwIfError<SparksTransaction>(data as SparksTransaction, error);
}

export async function adminUpdateSettings(settings: Omit<AppSettings, 'id' | 'updated_at'>): Promise<AppSettings> {
  const { data, error } = await supabase.rpc('admin_update_settings', {
    p_sparks_per_hour: settings.sparks_per_hour,
    p_sparks_per_report: settings.sparks_per_report,
    p_sparks_daily_target_bonus: settings.sparks_daily_target_bonus,
    p_sparks_streak_7: settings.sparks_streak_7,
    p_sparks_streak_15: settings.sparks_streak_15,
    p_sparks_streak_30: settings.sparks_streak_30,
    p_sparks_streak_100: settings.sparks_streak_100,
    p_sparks_missed_penalty: settings.sparks_missed_penalty,
    p_report_edit_window_hours: settings.report_edit_window_hours,
    p_max_backdate_days: settings.max_backdate_days,
  });
  return throwIfError<AppSettings>(data as AppSettings, error);
}

export async function adminUpdateAchievementRule(payload: {
  id: string;
  name: string;
  description: string;
  threshold: number;
  isActive: boolean;
}): Promise<Achievement> {
  const { data, error } = await supabase.rpc('admin_update_achievement_rule', {
    p_id: payload.id,
    p_name: payload.name,
    p_description: payload.description,
    p_threshold: payload.threshold,
    p_is_active: payload.isActive,
  });
  return throwIfError<Achievement>(data as Achievement, error);
}

export async function adminRunMissedReports(targetDate?: string): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.rpc('admin_run_missed_reports', {
    p_date: targetDate ?? null,
  });
  return throwIfError<Record<string, unknown>>(data as Record<string, unknown>, error);
}

export async function adminGetComplianceSummary(targetDate?: string): Promise<AdminComplianceRow[]> {
  const { data, error } = await supabase.rpc('admin_get_compliance_summary', {
    p_date: targetDate ?? null,
  });
  return throwIfError<AdminComplianceRow[]>(data as AdminComplianceRow[], error) ?? [];
}

export async function adminFetchAuditLogs(limit = 100): Promise<AdminAuditLog[]> {
  const { data, error } = await supabase
    .from('admin_audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  return throwIfError<AdminAuditLog[]>(data as AdminAuditLog[], error) ?? [];
}

// ============================================================================
// SPARKS Shop, Perks, Cosmetics & Personal Rewards
// ============================================================================

export async function fetchShopItems(): Promise<ShopItem[]> {
  const { data, error } = await supabase
    .from('shop_items')
    .select('*')
    .order('sort_order', { ascending: true });
  return throwIfError<ShopItem[]>(data as ShopItem[], error) ?? [];
}

export async function fetchMyInventory(userId: string): Promise<UserInventoryItem[]> {
  const { data, error } = await supabase
    .from('user_inventory')
    .select('*')
    .eq('user_id', userId);
  return throwIfError<UserInventoryItem[]>(data as UserInventoryItem[], error) ?? [];
}

export async function fetchMyPerkUsages(userId: string): Promise<PerkUsage[]> {
  const { data, error } = await supabase
    .from('perk_usages')
    .select('*')
    .eq('user_id', userId)
    .order('target_date', { ascending: false })
    .limit(30);
  return throwIfError<PerkUsage[]>(data as PerkUsage[], error) ?? [];
}

export async function purchaseShopItem(itemId: string): Promise<{ item_id: string; new_balance: number }> {
  const { data, error } = await supabase.rpc('purchase_shop_item', { p_item_id: itemId });
  return throwIfError<{ item_id: string; new_balance: number }>(
    data as { item_id: string; new_balance: number },
    error
  );
}

export async function equipCosmetic(kind: 'frame' | 'flair' | 'avatar', value: string | null): Promise<void> {
  const { error } = await supabase.rpc('equip_cosmetic', {
    p_kind: kind,
    p_value: value,
  });
  if (error) throw new Error(error.message);
}

export async function activatePerk(
  itemId: 'streak_freeze' | 'target_flex' | 'penalty_waiver',
  targetDate: string
): Promise<{ item_id: string; target_date: string; new_balance: number }> {
  const { data, error } = await supabase.rpc('use_perk', {
    p_item_id: itemId,
    p_target_date: targetDate,
  });
  return throwIfError<{ item_id: string; target_date: string; new_balance: number }>(
    data as { item_id: string; target_date: string; new_balance: number },
    error
  );
}

export async function fetchPersonalRewards(userId: string): Promise<PersonalReward[]> {
  const { data, error } = await supabase
    .from('personal_rewards')
    .select('*')
    .eq('user_id', userId)
    .eq('is_archived', false)
    .order('created_at', { ascending: false });
  return throwIfError<PersonalReward[]>(data as PersonalReward[], error) ?? [];
}

export async function createPersonalReward(userId: string, title: string, cost: number): Promise<PersonalReward> {
  const { data, error } = await supabase
    .from('personal_rewards')
    .insert({ user_id: userId, title: title.trim(), cost })
    .select('*')
    .single();
  return throwIfError<PersonalReward>(data as PersonalReward, error);
}

export async function deletePersonalReward(rewardId: string): Promise<void> {
  const { error } = await supabase.from('personal_rewards').delete().eq('id', rewardId);
  if (error) throw new Error(error.message);
}

export async function redeemPersonalReward(
  rewardId: string
): Promise<{ reward_id: string; title: string; cost: number; new_balance: number }> {
  const { data, error } = await supabase.rpc('redeem_personal_reward', { p_reward_id: rewardId });
  return throwIfError<{ reward_id: string; title: string; cost: number; new_balance: number }>(
    data as { reward_id: string; title: string; cost: number; new_balance: number },
    error
  );
}

export async function adminUpdateShopItem(payload: {
  itemId: string;
  cost: number;
  monthlyLimit: number | null;
  isActive: boolean;
}): Promise<ShopItem> {
  const { data, error } = await supabase.rpc('admin_update_shop_item', {
    p_item_id: payload.itemId,
    p_cost: payload.cost,
    p_monthly_limit: payload.monthlyLimit,
    p_is_active: payload.isActive,
  });
  return throwIfError<ShopItem>(data as ShopItem, error);
}
