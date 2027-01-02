export type PrepCategory = 'full_time' | 'job_prep';
export type UserRole = 'student' | 'admin';
export type AccountStatus = 'pending' | 'approved' | 'rejected';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  prep_category: PrepCategory;
  daily_target_hours: number;
  target_exam: string;
  avatar_url: string | null;
  avatar_color: string;
  role: UserRole;
  status: AccountStatus;
  rejection_reason: string | null;
  is_active: boolean;
  sparks_balance: number;
  lifetime_sparks?: number;
  equipped_frame?: string | null;
  equipped_flair?: string | null;
  current_streak: number;
  longest_streak: number;
  total_study_hours: number;
  approved_at: string | null;
  approved_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface StudyReport {
  id: string;
  user_id: string;
  study_date: string;
  duration_minutes: number;
  duration_hours: number;
  subject: string;
  description: string;
  notes: string | null;
  session_time: string;
  is_late_log?: boolean;
  created_at: string;
  updated_at: string;
}

export interface SickDay {
  id: string;
  user_id: string;
  sick_date: string;
  reason: string | null;
  status: 'approved' | 'overridden_rejected';
  reviewed_by: string | null;
  reviewed_at: string | null;
  admin_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface AppSettings {
  id: number;
  sparks_per_hour: number;
  sparks_per_report: number;
  sparks_daily_target_bonus: number;
  sparks_streak_7: number;
  sparks_streak_15: number;
  sparks_streak_30: number;
  sparks_streak_100: number;
  sparks_missed_penalty: number;
  report_edit_window_hours: number;
  max_backdate_days: number;
  updated_at: string;
}

export type SparksTransactionType =
  | 'study_hours'
  | 'daily_report'
  | 'daily_target_bonus'
  | 'streak_milestone'
  | 'missed_penalty'
  | 'recalculation_adjustment'
  | 'admin_reversal'
  | 'admin_adjustment'
  | 'shop_purchase'
  | 'personal_reward'
  | 'late_report_fee';

export interface SparksTransaction {
  id: string;
  user_id: string;
  amount: number;
  transaction_type: SparksTransactionType;
  reference_date: string | null;
  reference_id: string | null;
  description: string;
  is_reversed: boolean;
  reversed_by: string | null;
  reversed_at: string | null;
  reversal_reason: string | null;
  created_by: string | null;
  created_at: string;
}

export type AchievementCategory = 'hours' | 'streak' | 'performance' | 'special';

export interface Achievement {
  id: string;
  name: string;
  description: string;
  category: AchievementCategory;
  icon_key: string;
  threshold: number;
  sort_order: number;
  is_active: boolean;
}

export interface EarnedBadge {
  id: string;
  name: string;
  description: string;
  category: AchievementCategory;
  icon_key: string;
  earned_date: string;
  earned_at?: string;
}

export type LeaderboardMode = 'daily' | 'yesterday' | 'weekly' | 'monthly' | 'yearly' | 'custom';
export type LeaderboardCategory = 'all' | PrepCategory;

export interface LeaderboardEntry {
  rank: number;
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  avatar_color: string;
  equipped_frame?: string | null;
  equipped_flair?: string | null;
  prep_category: PrepCategory;
  target_exam: string;
  period_hours: number;
  daily_target_hours: number | null;
  completion_pct: number | null;
  current_streak: number;
  longest_streak: number;
  total_study_hours: number;
  sparks_balance: number;
  lifetime_sparks?: number;
  is_sick_today: boolean;
  consecutive_missed_days?: number;
  badges: EarnedBadge[];
  day_achievements?: string[];
}

export interface PublicProfileData {
  profile: Omit<Profile, 'email' | 'status' | 'rejection_reason' | 'is_active' | 'approved_by' | 'updated_at'>;
  current_rank: number | null;
  stats: {
    today_hours: number;
    today_target: number;
    week_hours: number;
    month_hours: number;
  };
  badges: EarnedBadge[];
  reports: StudyReport[];
  sick_days: Pick<SickDay, 'id' | 'sick_date' | 'status' | 'reason'>[];
}

export interface AdminComplianceRow {
  user_id: string;
  full_name: string;
  prep_category: PrepCategory;
  target_exam: string;
  daily_target: number;
  reported_hours: number;
  completion_pct: number;
  report_count: number;
  is_sick_day: boolean;
  compliance_status: 'sick_day' | 'missing' | 'target_met' | 'streak_safe' | 'below_threshold';
}

export interface DailyAchievement {
  id: string;
  user_id: string;
  study_date: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export type ReactionType = 'fire' | 'clap';

export interface StudyReaction {
  id: string;
  reactor_id: string;
  target_user_id: string;
  reaction_date: string;
  reaction_type: ReactionType;
  created_at: string;
}

export interface AdminAuditLog {
  id: string;
  admin_id: string | null;
  action: string;
  target_user_id: string | null;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export type ShopItemCategory = 'perk' | 'frame' | 'flair' | 'avatar';

export interface ShopItem {
  id: string;
  name: string;
  description: string;
  category: ShopItemCategory;
  cost: number;
  monthly_limit: number | null;
  is_active: boolean;
  metadata: Record<string, unknown>;
  sort_order: number;
  updated_at: string;
}

export interface UserInventoryItem {
  id: string;
  user_id: string;
  item_id: string;
  quantity: number;
  metadata: Record<string, unknown>;
  acquired_at: string;
  updated_at: string;
}

export interface PerkUsage {
  id: string;
  user_id: string;
  item_id: string;
  target_date: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface PersonalReward {
  id: string;
  user_id: string;
  title: string;
  cost: number;
  times_redeemed: number;
  last_redeemed_at: string | null;
  is_archived: boolean;
  created_at: string;
}
