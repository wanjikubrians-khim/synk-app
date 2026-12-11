export type SpaceType = 'personal' | 'couple' | 'circle';

/** Optional pages a space owner can hide. Plans, Chat and Notes always stay. */
export type SpacePage = 'quick_lists' | 'restock' | 'meals' | 'goals' | 'budget';

export interface Profile {
  id: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  tagline: string | null;
  default_space_id?: string | null;
  created_at: string;
}

export interface Space {
  id: string;
  name: string;
  space_type: SpaceType;
  invite_code?: string;
  created_by?: string;
  partner_name?: string;
  hidden_pages?: SpacePage[] | null;
}

export interface SpaceMember {
  space_id: string;
  user_id: string;
  role: string;
  full_name: string | null;
  username: string;
}

// A pending invitation to join someone else's space (id = invitation id)
export interface PendingInvite {
  id: string;
  space_id: string;
  name: string;
  space_type: SpaceType;
  /** Display name of the person who sent the invite */
  partner_name?: string;
}

export type CommitmentStatus = 'locked' | 'soft' | 'pending';
export type CommitmentVisibility = 'private' | 'busy_only' | 'space' | 'public';
export type CommitmentCategory = 'date' | 'solo' | 'circle' | 'work' | 'health' | 'chore';

export type ReminderOption = 'none' | 'at_time' | '15m' | '30m' | '1h' | '2h' | '1d';

export interface Commitment {
  id: string;
  user_id: string;
  space_id: string;
  title: string;
  notes?: string;
  location?: string;
  start_time: string; // ISO string
  end_time: string;   // ISO string
  status: CommitmentStatus;
  visibility: CommitmentVisibility;
  category: CommitmentCategory;
  streak_count?: number;
  partner_approved?: boolean;
  reminder?: ReminderOption;
  source?: 'app' | 'booking';
  proposer_name?: string | null;
  /** Name of a Quick List in the same space attached to this plan */
  quick_list_name?: string | null;
}

export type RestockCategory = 'produce' | 'fridge' | 'pantry' | 'household' | 'snacks' | 'personal';

export interface RestockItem {
  id: string;
  space_id: string;
  name: string;
  category: RestockCategory;
  quantity?: string;
  is_low: boolean;
  is_completed: boolean;
}

export interface QuickShoppingItem {
  id: string;
  space_id: string;
  added_by?: string | null;
  list_name: string;
  list_date?: string; // YYYY-MM-DD
  title: string;
  quantity?: string | null;
  note?: string | null;
  is_checked: boolean;
  created_at?: string;
}

export interface MealPlan {
  id: string;
  space_id: string;
  plan_date: string; // YYYY-MM-DD
  meal_type: string;
  title: string;
  notes?: string;
  is_leftover?: boolean;
  is_eating_out?: boolean;
  batch_id?: string | null;
}

export type GoalFrequency = 'weekly' | 'monthly' | 'date' | 'general';

export interface WishlistItem {
  id: string;
  space_id: string;
  user_id?: string;
  title: string;
  url?: string;
  target_amount: number;
  current_amount: number;
  frequency?: GoalFrequency;
  target_date?: string; // YYYY-MM-DD or formatted date
  cooling_hours?: number;
  cooling_until?: string; // ISO string
  is_purchased: boolean;
}

export interface BudgetPlan {
  id: string;
  space_id: string;
  created_by?: string | null;
  title: string;
  budget_limit: number;
  start_date?: string | null; // YYYY-MM-DD
  end_date?: string | null; // YYYY-MM-DD
  commitment_id?: string | null;
  created_at?: string;
}

export interface BudgetItem {
  id: string;
  budget_id: string;
  space_id: string;
  title: string;
  unit_cost: number;
  quantity: number;
  is_paid: boolean;
  created_at?: string;
}

export interface ConflictAlert {
  hasConflict: boolean;
  conflictingCommitment?: Commitment;
  spaceName?: string;
  message?: string;
  isSoftConflict?: boolean;
}

export interface SpaceMessage {
  id: string;
  space_id: string;
  sender_id: string;
  content: string;
  commitment_id?: string | null;
  reply_to_id?: string | null;
  audio_path?: string | null;
  audio_duration?: number | null;
  reactions?: Record<string, string[]> | null;
  seen_at?: string | null;
  seen_by?: string | null;
  edited_at?: string | null;
  deleted_at?: string | null;
  is_snap?: boolean | null;
  snap_path?: string | null;
  snap_viewed_by?: string[] | null;
  snap_cleared_at?: string | null;
  created_at: string;
}

export interface PersonalNote {
  id: string;
  user_id: string;
  title: string;
  content: string;
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
}

export type NotificationType = 'message' | 'invite' | 'plan' | 'booking' | 'restock' | 'goal' | 'system';

export interface AppNotification {
  id: string;
  user_id: string;
  space_id?: string | null;
  actor_id?: string | null;
  type: NotificationType;
  title: string;
  body?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface IncomingPopup {
  id: string;
  kind: 'message' | 'notification';
  title: string;
  body: string;
  space_id?: string | null;
  notification_type?: NotificationType;
  created_at: string;
}
