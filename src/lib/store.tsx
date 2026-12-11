'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  Space,
  Commitment,
  RestockItem,
  QuickShoppingItem,
  MealPlan,
  WishlistItem,
  BudgetPlan,
  BudgetItem,
  Profile,
  ConflictAlert,
  PendingInvite,
  SpaceMember,
  SpaceMessage,
  PersonalNote,
  AppNotification,
  IncomingPopup,
} from '@/types';
import { INITIAL_USER, INITIAL_SPACES, INITIAL_COMMITMENTS, INITIAL_RESTOCK, INITIAL_MEALS, INITIAL_WISHLIST } from './mock-data';
import { checkCommitmentClash } from './clash-detector';
import { supabase, isSupabaseConfigured } from './supabase/client';
import { rpcErrorMessage } from './rpc-errors';
import { DELETED_MESSAGE_TEXT, SNAP_MAX_BYTES, SNAP_MESSAGE_TEXT, canEditMessage } from './message-actions';
import { initSoundUnlock, isSoundEnabled, setSoundEnabled, playMessageSound, playNotificationSound } from './sound';
import { sendLocalNotification } from './notifications';
import { PendingWriteTracker } from './pending-writes';
import { resolveDefaultSpaceId } from './default-space';

/**
 * AUTH MODEL
 * - Supabase configured: the Supabase session (stored in cookies by @supabase/ssr)
 *   is the ONLY source of truth for "signed in". Nothing in localStorage can mark
 *   a user as authenticated. Session lifetime / inactivity timeout is configured in
 *   the Supabase dashboard (Auth > Sessions), not on the client.
 * - Supabase NOT configured: explicit demo mode, local-only data, clearly labelled.
 */
export const isDemoMode = !isSupabaseConfigured;

type Result = { success: boolean; message?: string };

export interface OnboardingInput {
  fullName: string;
  username: string;
  spacePreference: 'couple' | 'personal';
  partnerName?: string;
}

interface SynkContextType {
  currentUser: Profile;
  isAuthenticated: boolean;
  isAuthReady: boolean;
  needsOnboarding: boolean;
  hasHadAccount: boolean;
  isDemoMode: boolean;
  lastSyncError: string | null;
  clearLastSyncError: () => void;
  spaces: Space[];
  spaceMembers: SpaceMember[];
  getSpacePartnerName: (space?: Space) => string;
  activePartnerName: string;
  activeSpaceId: string;
  setActiveSpaceId: (id: string) => void;
  defaultSpaceId: string;
  setDefaultSpaceId: (id: string) => void;
  activeSpace: Space | undefined;
  commitments: Commitment[];
  restockItems: RestockItem[];
  quickShoppingItems: QuickShoppingItem[];
  mealPlans: MealPlan[];
  wishlistItems: WishlistItem[];
  budgetPlans: BudgetPlan[];
  budgetItems: BudgetItem[];
  spaceMessages: SpaceMessage[];
  sendingMessageIds: string[];
  personalNotes: PersonalNote[];
  notifications: AppNotification[];
  incomingPopup: IncomingPopup | null;
  dismissIncomingPopup: () => void;
  soundEnabled: boolean;
  toggleSoundEnabled: () => void;
  unreadMessageCount: number;
  unreadNotificationCount: number;
  streakCount: number;
  /** Demo mode only. In Supabase mode sign-in happens through supabase.auth and this is a no-op. */
  enterDemoMode: (profile?: Partial<Profile>) => void;
  completeOnboarding: (input: OnboardingInput) => Promise<Result>;
  updateUser: (profile: Partial<Profile>) => Promise<Result>;
  updateSpace: (id: string, updates: Partial<Space>) => Promise<Result>;
  signOut: () => Promise<void>;
  addCommitment: (commitment: Omit<Commitment, 'id' | 'user_id'>, force?: boolean) => { success: boolean; conflict?: ConflictAlert; message?: string; commitment?: Commitment };
  updateCommitment: (id: string, updates: Partial<Commitment>) => void;
  deleteCommitment: (id: string) => void;
  toggleCommitmentStatus: (id: string) => void;
  addRestockItem: (item: Omit<RestockItem, 'id'>) => Result;
  toggleRestockLow: (id: string) => void;
  toggleRestockComplete: (id: string) => void;
  updateRestockItem: (id: string, updates: Partial<RestockItem>) => void;
  deleteRestockItem: (id: string) => void;
  addQuickShoppingItem: (item: Omit<QuickShoppingItem, 'id' | 'created_at'>) => Result;
  addQuickShoppingItems: (items: Omit<QuickShoppingItem, 'id' | 'created_at'>[]) => Result;
  toggleQuickShoppingItem: (id: string) => void;
  updateQuickShoppingItem: (id: string, updates: Partial<QuickShoppingItem>) => void;
  deleteQuickShoppingItem: (id: string) => void;
  clearCheckedQuickItems: (spaceId?: string, listName?: string, listDate?: string) => void;
  addMealPlan: (meal: Omit<MealPlan, 'id'>) => Result;
  addMealPlans: (meals: Omit<MealPlan, 'id'>[]) => Result;
  updateMealPlan: (id: string, updates: Partial<MealPlan>) => void;
  deleteMealPlan: (id: string) => void;
  addWishlistItem: (item: Omit<WishlistItem, 'id'>) => Result;
  updateWishlistItem: (id: string, updates: Partial<WishlistItem>) => void;
  deleteWishlistItem: (id: string) => void;
  contributeToWishlist: (id: string, amount: number) => void;
  addBudgetPlan: (plan: Omit<BudgetPlan, 'id' | 'created_at'>) => { success: boolean; message?: string; budget?: BudgetPlan };
  updateBudgetPlan: (id: string, updates: Partial<Pick<BudgetPlan, 'title' | 'budget_limit' | 'start_date' | 'end_date' | 'commitment_id'>>) => void;
  deleteBudgetPlan: (id: string) => void;
  addBudgetItem: (item: Omit<BudgetItem, 'id' | 'created_at'>) => Result;
  updateBudgetItem: (id: string, updates: Partial<Pick<BudgetItem, 'title' | 'unit_cost' | 'quantity' | 'is_paid'>>) => void;
  toggleBudgetItemPaid: (id: string) => void;
  deleteBudgetItem: (id: string) => void;
  sendSpaceMessage: (spaceId: string, content: string, commitmentId?: string | null, replyToId?: string | null) => Result;
  sendVoiceMessage: (
    spaceId: string,
    blob: Blob,
    durationSec: number,
    commitmentId?: string | null,
    replyToId?: string | null
  ) => Promise<Result>;
  getVoiceNoteUrl: (audioPath: string, options?: { forceRefresh?: boolean }) => Promise<string | null>;
  prefetchVoiceNoteUrls: (audioPaths: string[]) => Promise<void>;
  toggleMessageReaction: (messageId: string, emoji: string) => void;
  deleteSpaceMessage: (id: string) => void;
  editSpaceMessage: (id: string, content: string) => Result;
  sendSnap: (spaceId: string, image: Blob, replyToId?: string | null) => Promise<Result>;
  openSnap: (messageId: string) => Promise<{ success: boolean; url?: string; message?: string }>;
  expireOldSnaps: (spaceId: string) => Promise<void>;
  markChatSeen: () => void;
  markSpaceMessagesSeen: (spaceId: string) => void;
  refreshMessages: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  refreshSpaces: () => Promise<void>;
  addPersonalNote: (title: string, content: string, isPinned?: boolean) => Result;
  updatePersonalNote: (id: string, updates: Partial<Pick<PersonalNote, 'title' | 'content' | 'is_pinned'>>) => void;
  deletePersonalNote: (id: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  deleteNotification: (id: string) => void;
  clearReadNotifications: () => void;
  pendingInvites: PendingInvite[];
  acceptSpaceInvite: (invitationId: string) => Promise<Result>;
  declineSpaceInvite: (invitationId: string) => Promise<Result>;
  leaveSpace: (spaceId: string) => Promise<Result>;
  deleteSpace: (spaceId: string) => Promise<Result>;
  removeSpaceMember: (spaceId: string, memberUserId: string) => Promise<Result>;
  joinSpaceByCode: (code: string) => Promise<Result>;
  inviteUserByUsername: (username: string, spaceId: string) => Promise<{ success: boolean; message: string }>;
  createSpace: (name: string, spaceType: 'couple' | 'circle', partnerName?: string) => Promise<Space | null>;
  getUserBusySlots: (dateStr: string) => { start: string; end: string; status: 'BUSY' }[];
}

const SynkContext = createContext<SynkContextType | null>(null);

const STORAGE_KEYS = {
  USER: 'synk_user_v3',
  SPACES: 'synk_spaces_v3',
  COMMITMENTS: 'synk_commitments_v3',
  RESTOCK: 'synk_restock_v3',
  QUICK_SHOPPING: 'synk_quick_shopping_v1',
  MEALS: 'synk_meals_v3',
  WISHLIST: 'synk_wishlist_v3',
  BUDGET_PLANS: 'synk_budget_plans_v1',
  BUDGET_ITEMS: 'synk_budget_items_v1',
  MESSAGES: 'synk_messages_v1',
  NOTES: 'synk_notes_v1',
  NOTIFICATIONS: 'synk_notifications_v1',
  LAST_SEEN_CHAT: 'synk_last_seen_chat_v1',
  ACTIVE_SPACE: 'synk_active_space_v3',
  DEFAULT_SPACE: 'synk_default_space_v1',
  DEMO_SESSION: 'synk_demo_session_v3',
  HAS_ACCOUNT: 'synk_has_account_v2',
};

const LEGACY_KEYS = [
  'synk_commitments_v1', 'synk_restock_v1', 'synk_meals_v1', 'synk_wishlist_v1', 'synk_spaces_v1', 'synk_active_space_v1',
  'synk_user_v2', 'synk_spaces_v2', 'synk_commitments_v2', 'synk_restock_v2', 'synk_meals_v2', 'synk_wishlist_v2',
  'synk_active_space_v2', 'synk_auth_session_v2', 'synk_confirmed_spaces_v1',
];

// Columns the client is allowed to write, per table (prevents sending UI-only fields or ids)
const COMMITMENT_COLS = ['title', 'notes', 'location', 'start_time', 'end_time', 'status', 'visibility', 'category', 'space_id', 'reminder', 'partner_approved', 'quick_list_name'] as const;
const RESTOCK_COLS = ['name', 'category', 'quantity', 'is_low', 'is_completed', 'space_id'] as const;
const QUICK_SHOPPING_COLS = ['space_id', 'list_name', 'list_date', 'title', 'quantity', 'note', 'is_checked'] as const;
const MEAL_COLS = ['plan_date', 'meal_type', 'title', 'notes', 'space_id', 'is_leftover', 'is_eating_out', 'batch_id'] as const;
const WISHLIST_COLS = ['title', 'url', 'target_amount', 'current_amount', 'frequency', 'target_date', 'cooling_hours', 'cooling_until', 'is_purchased', 'space_id'] as const;
const BUDGET_PLAN_COLS = ['space_id', 'title', 'budget_limit', 'start_date', 'end_date', 'commitment_id'] as const;
const BUDGET_ITEM_COLS = ['budget_id', 'space_id', 'title', 'unit_cost', 'quantity', 'is_paid'] as const;
const PROFILE_COLS = ['full_name', 'username', 'avatar_url', 'tagline', 'default_space_id'] as const;
const SPACE_COLS = ['name', 'partner_name', 'hidden_pages'] as const;
const NOTE_COLS = ['title', 'content', 'is_pinned', 'updated_at'] as const;

export function pick<T extends object>(obj: Partial<T>, cols: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const c of cols) {
    if (c in obj) {
      const v = (obj as Record<string, unknown>)[c];
      out[c] = v === undefined ? null : v;
    }
  }
  return out;
}

export const isValidUUID = (id?: string | null): boolean => {
  if (!id) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
};

export const generateUUID = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

export const normalizeUsername = (raw: string) => raw.trim().toLowerCase().replace(/^@/, '').replace(/[^a-z0-9_-]/g, '');

const EMPTY_USER: Profile = {
  id: '',
  username: '',
  full_name: null,
  avatar_url: null,
  tagline: null,
  default_space_id: null,
  created_at: new Date(0).toISOString(),
};

export function SynkProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<Profile>(isDemoMode ? INITIAL_USER : EMPTY_USER);
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [hasHadAccount, setHasHadAccount] = useState(() => {
    try {
      return typeof window !== 'undefined' && localStorage.getItem(STORAGE_KEYS.HAS_ACCOUNT) === 'true';
    } catch {
      return false;
    }
  });
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const [spaces, setSpaces] = useState<Space[]>(isDemoMode ? INITIAL_SPACES : []);
  const [spaceMembers, setSpaceMembers] = useState<SpaceMember[]>([]);
  const [activeSpaceId, setActiveSpaceId] = useState<string>(
    isDemoMode ? resolveDefaultSpaceId(INITIAL_SPACES, null) : ''
  );
  const [preferredDefaultSpaceId, setPreferredDefaultSpaceId] = useState<string | null>(null);
  const [commitments, setCommitments] = useState<Commitment[]>(INITIAL_COMMITMENTS);
  const [restockItems, setRestockItems] = useState<RestockItem[]>(INITIAL_RESTOCK);
  const [quickShoppingItems, setQuickShoppingItems] = useState<QuickShoppingItem[]>([]);
  const [mealPlans, setMealPlans] = useState<MealPlan[]>(INITIAL_MEALS);
  const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>(INITIAL_WISHLIST);
  const [budgetPlans, setBudgetPlans] = useState<BudgetPlan[]>([]);
  const [budgetItems, setBudgetItems] = useState<BudgetItem[]>([]);
  const [spaceMessages, setSpaceMessages] = useState<SpaceMessage[]>([]);
  const [sendingMessageIds, setSendingMessageIds] = useState<string[]>([]);
  const [personalNotes, setPersonalNotes] = useState<PersonalNote[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [incomingPopup, setIncomingPopup] = useState<IncomingPopup | null>(null);
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() => isSoundEnabled());
  const [lastSeenChatAt, setLastSeenChatAt] = useState<string>('');
  const [pendingInvites, setPendingInvites] = useState<PendingInvite[]>([]);

  const userIdRef = useRef<string | null>(null);
  const spacesRef = useRef<Space[]>(spaces);
  const spaceMembersRef = useRef<SpaceMember[]>(spaceMembers);
  const preferredDefaultSpaceIdRef = useRef<string | null>(null);
  const userSwitchedSpaceRef = useRef<boolean>(false);
  const seenMessageIdsRef = useRef<Set<string>>(new Set());
  const messagesHydratedRef = useRef<boolean>(false);
  const seenNotificationIdsRef = useRef<Set<string>>(new Set());
  const notificationsHydratedRef = useRef<boolean>(false);
  const popupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const voiceUrlCacheRef = useRef<Map<string, { url: string; expiresAt: number }>>(new Map());
  const voiceUrlInFlightRef = useRef<Map<string, Promise<string | null>>>(new Map());
  const pendingWritesRef = useRef<PendingWriteTracker>(new PendingWriteTracker());
  const loadSpacesRef = useRef<() => Promise<void>>(async () => {});
  const lastMemberSelfHealAtRef = useRef<number>(0);

  useEffect(() => { spacesRef.current = spaces; }, [spaces]);
  useEffect(() => { spaceMembersRef.current = spaceMembers; }, [spaceMembers]);
  useEffect(() => { initSoundUnlock(); }, []);

  const cloud = isSupabaseConfigured && supabase && isAuthenticated && authUserId ? supabase : null;

  const dismissIncomingPopup = useCallback(() => {
    if (popupTimerRef.current) {
      clearTimeout(popupTimerRef.current);
      popupTimerRef.current = null;
    }
    setIncomingPopup(null);
  }, []);

  const showPopup = useCallback((popup: IncomingPopup) => {
    if (popupTimerRef.current) clearTimeout(popupTimerRef.current);
    setIncomingPopup(popup);
    popupTimerRef.current = setTimeout(() => {
      setIncomingPopup(null);
      popupTimerRef.current = null;
    }, 5500);
  }, []);

  const toggleSoundEnabled = useCallback(() => {
    setSoundEnabledState((prev) => {
      const next = !prev;
      setSoundEnabled(next);
      if (next) playMessageSound();
      return next;
    });
  }, []);

  const alertForIncomingMessage = useCallback(
    (msg: SpaceMessage) => {
      const uid = userIdRef.current;
      if (!uid || msg.sender_id === uid) return;

      const member = spaceMembersRef.current.find(
        (m) => m.space_id === msg.space_id && m.user_id === msg.sender_id
      );
      const sp = spacesRef.current.find((s) => s.id === msg.space_id);
      const senderLabel =
        member?.full_name?.split(' ')[0] ||
        (member?.username ? `@${member.username}` : sp?.partner_name || 'New message');
      const title = sp ? `${senderLabel} · ${sp.name}` : senderLabel;

      playMessageSound();
      showPopup({
        id: msg.id,
        kind: 'message',
        title,
        body: msg.content,
        space_id: msg.space_id,
        created_at: msg.created_at,
      });

      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        sendLocalNotification(title, { body: msg.content });
      }
    },
    [showPopup]
  );

  const alertForIncomingNotification = useCallback(
    (notif: AppNotification) => {
      // Incoming chat messages already trigger alertForIncomingMessage (avoid double chimes)
      if (notif.type === 'message' || notif.is_read) return;

      playNotificationSound();
      showPopup({
        id: notif.id,
        kind: 'notification',
        title: notif.title,
        body: notif.body || 'Tap to view notification',
        space_id: notif.space_id,
        notification_type: notif.type,
        created_at: notif.created_at,
      });

      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        sendLocalNotification(notif.title, { body: notif.body || '' });
      }
    },
    [showPopup]
  );

  // ------------------------------------------------------------------
  // Local cache (namespaced per user so one account never sees another's data)
  // ------------------------------------------------------------------
  const cacheKey = (base: string, uid: string | null = userIdRef.current) =>
    isDemoMode ? base : uid ? `${base}:${uid}` : null;

  const saveState = useCallback((base: string, data: unknown) => {
    const uid = userIdRef.current;
    const key = isDemoMode ? base : uid ? `${base}:${uid}` : null;
    if (!key) return;
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch {
      // storage full / private mode
    }
  }, []);

  const readCache = <T,>(base: string, uid: string | null): T | null => {
    const key = cacheKey(base, uid);
    if (!key) return null;
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  };

  const clearUserCache = (uid: string | null) => {
    try {
      Object.values(STORAGE_KEYS).forEach((base) => {
        if (base === STORAGE_KEYS.HAS_ACCOUNT) return;
        const key = cacheKey(base, uid);
        if (key) localStorage.removeItem(key);
      });
    } catch {
      // ignore
    }
  };

  const resetState = () => {
    setCurrentUser(EMPTY_USER);
    setSpaces([]);
    setSpaceMembers([]);
    setActiveSpaceId('');
    setPreferredDefaultSpaceId(null);
    preferredDefaultSpaceIdRef.current = null;
    userSwitchedSpaceRef.current = false;
    setCommitments([]);
    setRestockItems([]);
    setQuickShoppingItems([]);
    setMealPlans([]);
    setWishlistItems([]);
    setBudgetPlans([]);
    setBudgetItems([]);
    setSpaceMessages([]);
    setSendingMessageIds([]);
    setPersonalNotes([]);
    setNotifications([]);
    setIncomingPopup(null);
    setLastSeenChatAt('');
    setPendingInvites([]);
    setLastSyncError(null);
    seenMessageIdsRef.current = new Set();
    messagesHydratedRef.current = false;
    seenNotificationIdsRef.current = new Set();
    notificationsHydratedRef.current = false;
    voiceUrlCacheRef.current.forEach((entry) => {
      if (entry.url.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(entry.url);
        } catch {
          // ignore
        }
      }
    });
    voiceUrlCacheRef.current.clear();
    pendingWritesRef.current.clear();
  };

  const hydrateFromCache = (uid: string | null) => {
    const u = readCache<Profile>(STORAGE_KEYS.USER, uid);
    const sp = readCache<Space[]>(STORAGE_KEYS.SPACES, uid);
    const cm = readCache<Commitment[]>(STORAGE_KEYS.COMMITMENTS, uid);
    const rs = readCache<RestockItem[]>(STORAGE_KEYS.RESTOCK, uid);
    const qs = readCache<QuickShoppingItem[]>(STORAGE_KEYS.QUICK_SHOPPING, uid);
    const ml = readCache<MealPlan[]>(STORAGE_KEYS.MEALS, uid);
    const wl = readCache<WishlistItem[]>(STORAGE_KEYS.WISHLIST, uid);
    const bp = readCache<BudgetPlan[]>(STORAGE_KEYS.BUDGET_PLANS, uid);
    const bi = readCache<BudgetItem[]>(STORAGE_KEYS.BUDGET_ITEMS, uid);
    const msg = readCache<SpaceMessage[]>(STORAGE_KEYS.MESSAGES, uid);
    const nt = readCache<PersonalNote[]>(STORAGE_KEYS.NOTES, uid);
    const nf = readCache<AppNotification[]>(STORAGE_KEYS.NOTIFICATIONS, uid);
    const seen = readCache<string>(STORAGE_KEYS.LAST_SEEN_CHAT, uid);
    const savedDefault = readCache<string>(STORAGE_KEYS.DEFAULT_SPACE, uid) || u?.default_space_id || null;
    if (u) setCurrentUser(u);
    if (sp) setSpaces(sp);
    if (cm) setCommitments(cm);
    if (rs) setRestockItems(rs);
    if (qs) setQuickShoppingItems(qs);
    if (ml) setMealPlans(ml);
    if (wl) setWishlistItems(wl);
    if (bp) setBudgetPlans(bp);
    if (bi) setBudgetItems(bi);
    if (msg) {
      setSpaceMessages(msg);
      msg.forEach((m) => seenMessageIdsRef.current.add(m.id));
    }
    if (nt) setPersonalNotes(nt);
    if (nf) {
      setNotifications(nf);
      nf.forEach((n) => seenNotificationIdsRef.current.add(n.id));
    }
    if (seen) setLastSeenChatAt(seen);
    preferredDefaultSpaceIdRef.current = savedDefault;
    setPreferredDefaultSpaceId(savedDefault);
    if (sp && sp.length > 0) {
      setActiveSpaceId(resolveDefaultSpaceId(sp, savedDefault));
    }
  };

  const markHasAccount = () => {
    setHasHadAccount(true);
    try {
      localStorage.setItem(STORAGE_KEYS.HAS_ACCOUNT, 'true');
    } catch {
      // ignore
    }
  };

  // ------------------------------------------------------------------
  // Cloud loading
  // ------------------------------------------------------------------
  const reportError = (label: string, message: string) => {
    console.error(`[synk] ${label}:`, message);
    setLastSyncError(`${label}: ${message}`);
  };

  type SyncTable =
    | 'commitments'
    | 'restock_items'
    | 'quick_shopping_items'
    | 'meal_plans'
    | 'wishlist_items'
    | 'budget_plans'
    | 'budget_items'
    | 'space_messages'
    | 'personal_notes'
    | 'notifications';

  const loadTable = useCallback(async (table: SyncTable) => {
    const client = supabase;
    if (!client || !userIdRef.current) return;
    const order: Record<SyncTable, [string, boolean]> = {
      commitments: ['start_time', true],
      restock_items: ['created_at', false],
      quick_shopping_items: ['created_at', false],
      meal_plans: ['plan_date', true],
      wishlist_items: ['created_at', false],
      budget_plans: ['created_at', false],
      budget_items: ['created_at', true],
      space_messages: ['created_at', true],
      personal_notes: ['updated_at', false],
      notifications: ['created_at', false],
    };
    const [col, asc] = order[table];
    const query = client.from(table).select('*').order(col, { ascending: asc });
    const { data, error } = table === 'notifications' ? await query.limit(100) : await query;
    if (error) {
      // Graceful fallback for newly added tables if schema cache hasn't refreshed yet
      if (
        (table === 'space_messages' ||
          table === 'personal_notes' ||
          table === 'notifications' ||
          table === 'quick_shopping_items' ||
          table === 'budget_plans' ||
          table === 'budget_items') &&
        (error.code === '42P01' || error.message.includes('schema cache') || error.message.includes('does not exist'))
      ) {
        return;
      }
      return reportError(`load ${table}`, error.message);
    }
    const rows = data ?? [];
    if (table === 'commitments') { setCommitments(rows as Commitment[]); saveState(STORAGE_KEYS.COMMITMENTS, rows); }
    if (table === 'restock_items') { setRestockItems(rows as RestockItem[]); saveState(STORAGE_KEYS.RESTOCK, rows); }
    if (table === 'quick_shopping_items') { setQuickShoppingItems(rows as QuickShoppingItem[]); saveState(STORAGE_KEYS.QUICK_SHOPPING, rows); }
    if (table === 'meal_plans') { setMealPlans(rows as MealPlan[]); saveState(STORAGE_KEYS.MEALS, rows); }
    if (table === 'wishlist_items') { setWishlistItems(rows as WishlistItem[]); saveState(STORAGE_KEYS.WISHLIST, rows); }
    if (table === 'budget_plans') {
      const normalized = (rows as BudgetPlan[]).map((b) => ({ ...b, budget_limit: Number(b.budget_limit) || 0 }));
      setBudgetPlans(normalized);
      saveState(STORAGE_KEYS.BUDGET_PLANS, normalized);
    }
    if (table === 'budget_items') {
      const normalized = (rows as BudgetItem[]).map((i) => ({
        ...i,
        unit_cost: Number(i.unit_cost) || 0,
        quantity: Number(i.quantity) || 1,
      }));
      setBudgetItems(normalized);
      saveState(STORAGE_KEYS.BUDGET_ITEMS, normalized);
    }
    if (table === 'space_messages') {
      const incomingRows = rows as SpaceMessage[];
      if (messagesHydratedRef.current) {
        const newlyArrived = incomingRows.filter(
          (m) => !seenMessageIdsRef.current.has(m.id) && m.sender_id !== userIdRef.current
        );
        if (newlyArrived.length > 0) {
          alertForIncomingMessage(newlyArrived[newlyArrived.length - 1]);
        }
      }
      incomingRows.forEach((m) => seenMessageIdsRef.current.add(m.id));
      messagesHydratedRef.current = true;
      setSpaceMessages(incomingRows);
      saveState(STORAGE_KEYS.MESSAGES, incomingRows);

      const hasUnknownSender = incomingRows.some((m) => {
        if (!m.sender_id || m.sender_id === userIdRef.current) return false;
        const member = spaceMembersRef.current.find(
          (sm) => sm.space_id === m.space_id && sm.user_id === m.sender_id
        );
        return !member || (!member.full_name && !member.username);
      });
      if (hasUnknownSender && Date.now() - lastMemberSelfHealAtRef.current > 8000) {
        lastMemberSelfHealAtRef.current = Date.now();
        void loadSpacesRef.current();
      }
    }
    if (table === 'personal_notes') { setPersonalNotes(rows as PersonalNote[]); saveState(STORAGE_KEYS.NOTES, rows); }
    if (table === 'notifications') {
      const incomingNotifs = rows as AppNotification[];
      if (notificationsHydratedRef.current) {
        const newlyArrived = incomingNotifs.filter(
          (n) => !seenNotificationIdsRef.current.has(n.id) && !n.is_read && n.type !== 'message'
        );
        if (newlyArrived.length > 0) {
          alertForIncomingNotification(newlyArrived[0]);
        }
      }
      incomingNotifs.forEach((n) => seenNotificationIdsRef.current.add(n.id));
      notificationsHydratedRef.current = true;
      setNotifications(incomingNotifs);
      saveState(STORAGE_KEYS.NOTIFICATIONS, incomingNotifs);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alertForIncomingMessage, alertForIncomingNotification]);

  const loadSpaces = useCallback(async () => {
    const client = supabase;
    const uid = userIdRef.current;
    if (!client || !uid) return;
    // Load spaces the user belongs to, and load members (joined with profiles) across them
    const [spacesRes, membersRes] = await Promise.all([
      client
        .from('space_members')
        .select('spaces(id, name, space_type, invite_code, created_by, partner_name, hidden_pages)')
        .eq('user_id', uid),
      client
        .from('space_members')
        .select('space_id, user_id, role, profiles(id, full_name, username)'),
    ]);
    let rawSpacesData = spacesRes.data;
    if (spacesRes.error) {
      // Graceful fallback while newer optional columns are not yet migrated
      const fallbackSelects = [
        'spaces(id, name, space_type, invite_code, created_by, partner_name)',
        'spaces(id, name, space_type, invite_code, created_by)',
      ];
      let lastError = spacesRes.error;
      let recovered = false;
      if (lastError.message.includes('hidden_pages') || lastError.message.includes('partner_name')) {
        for (const sel of fallbackSelects) {
          const retryRes = await client.from('space_members').select(sel).eq('user_id', uid);
          if (!retryRes.error) {
            rawSpacesData = retryRes.data as unknown as typeof spacesRes.data;
            recovered = true;
            break;
          }
          lastError = retryRes.error;
        }
      }
      if (!recovered) return reportError('load spaces', lastError.message);
    }

    type ProfileSummary = { id: string; full_name: string | null; username: string };
    type MemberRow = {
      space_id: string;
      user_id: string;
      role: string;
      profiles?: ProfileSummary | ProfileSummary[] | null;
    };

    let rawMemberRows: MemberRow[] | null = null;
    if (!membersRes.error && membersRes.data) {
      rawMemberRows = membersRes.data as unknown as MemberRow[];
    } else {
      // Fallback if embedded profiles join fails (e.g. PostgREST relationship cache)
      const plainMembersRes = await client
        .from('space_members')
        .select('space_id, user_id, role');
      if (!plainMembersRes.error && plainMembersRes.data) {
        rawMemberRows = plainMembersRes.data as unknown as MemberRow[];
      }
    }

    let loadedMembers: SpaceMember[] = spaceMembersRef.current;
    if (rawMemberRows) {
      const normalizedRows = rawMemberRows.map((r) => {
        const embedded = Array.isArray(r.profiles) ? r.profiles[0] ?? null : r.profiles ?? null;
        return {
          space_id: r.space_id,
          user_id: r.user_id,
          role: r.role,
          profile: embedded,
        };
      });

      const missingProfileIds = Array.from(
        new Set(
          normalizedRows
            .filter((r) => !r.profile || (!r.profile.full_name && !r.profile.username))
            .map((r) => r.user_id)
        )
      );

      const fallbackProfilesById = new Map<string, ProfileSummary>();
      if (missingProfileIds.length > 0) {
        const profilesRes = await client
          .from('profiles')
          .select('id, full_name, username')
          .in('id', missingProfileIds);
        if (!profilesRes.error && profilesRes.data) {
          for (const p of profilesRes.data as ProfileSummary[]) {
            fallbackProfilesById.set(p.id, p);
          }
        }
      }

      loadedMembers = normalizedRows.map((r) => {
        const p = r.profile || fallbackProfilesById.get(r.user_id) || null;
        return {
          space_id: r.space_id,
          user_id: r.user_id,
          role: r.role,
          full_name: p?.full_name ?? null,
          username: p?.username ?? '',
        };
      });
      spaceMembersRef.current = loadedMembers;
      setSpaceMembers(loadedMembers);
    }

    const rows = (rawSpacesData ?? [])
      .map((r) => (r as unknown as { spaces: Space | null }).spaces)
      .filter((s): s is Space => Boolean(s))
      .map((s) => {
        if (s.space_type === 'couple') {
          const other = loadedMembers.find((m) => m.space_id === s.id && m.user_id !== uid);
          const otherName = other?.full_name || (other?.username ? `@${other.username}` : undefined);
          return {
            ...s,
            partner_name: otherName || s.partner_name || 'Partner',
          };
        }
        return s;
      })
      .sort((a, b) => (a.space_type === 'personal' ? -1 : b.space_type === 'personal' ? 1 : a.name.localeCompare(b.name)));
    setSpaces(rows);
    saveState(STORAGE_KEYS.SPACES, rows);
    const startupDefault = resolveDefaultSpaceId(rows, preferredDefaultSpaceIdRef.current);
    setActiveSpaceId((prev) => {
      if (userSwitchedSpaceRef.current && (prev === 'all' || rows.some((s) => s.id === prev))) {
        return prev;
      }
      saveState(STORAGE_KEYS.ACTIVE_SPACE, startupDefault);
      return startupDefault;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadSpacesRef.current = loadSpaces;
  }, [loadSpaces]);

  const loadInvites = useCallback(async () => {
    const client = supabase;
    if (!client || !userIdRef.current) return;
    const { data, error } = await client.rpc('list_my_invitations');
    if (error) return reportError('load invitations', error.message);
    type Row = { invitation_id: string; space_id: string; space_name: string; space_type: Space['space_type']; invited_by_username: string | null; invited_by_name: string | null };
    setPendingInvites(
      ((data ?? []) as Row[]).map((r) => ({
        id: r.invitation_id,
        space_id: r.space_id,
        name: r.space_name,
        space_type: r.space_type,
        partner_name: r.invited_by_name || (r.invited_by_username ? `@${r.invited_by_username}` : undefined),
      }))
    );
  }, []);

  const loadProfile = useCallback(async (uid: string) => {
    const client = supabase;
    if (!client) return;
    const { data, error } = await client.from('profiles').select('*').eq('id', uid).maybeSingle();
    if (error) return reportError('load profile', error.message);
    if (data) {
      const profile = data as Profile;
      setCurrentUser(profile);
      saveState(STORAGE_KEYS.USER, profile);
      const cloudDefault = profile.default_space_id ?? null;
      if (cloudDefault !== undefined) {
        preferredDefaultSpaceIdRef.current = cloudDefault;
        setPreferredDefaultSpaceId(cloudDefault);
        saveState(STORAGE_KEYS.DEFAULT_SPACE, cloudDefault);
        if (!userSwitchedSpaceRef.current && spacesRef.current.length > 0) {
          const next = resolveDefaultSpaceId(spacesRef.current, cloudDefault);
          setActiveSpaceId(next);
          saveState(STORAGE_KEYS.ACTIVE_SPACE, next);
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadAllCloudData = useCallback(async (uid: string) => {
    await Promise.all([
      loadProfile(uid),
      loadSpaces(),
      loadInvites(),
      loadTable('commitments'),
      loadTable('restock_items'),
      loadTable('quick_shopping_items'),
      loadTable('meal_plans'),
      loadTable('wishlist_items'),
      loadTable('budget_plans'),
      loadTable('budget_items'),
      loadTable('space_messages'),
      loadTable('personal_notes'),
      loadTable('notifications'),
    ]);
  }, [loadProfile, loadSpaces, loadInvites, loadTable]);

  // ------------------------------------------------------------------
  // Auth lifecycle
  // ------------------------------------------------------------------
  useEffect(() => {
    try {
      LEGACY_KEYS.forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore
    }

    // ---- Demo mode: local-only session flag ----
    if (isDemoMode || !supabase) {
      // Reading an external store (localStorage) once on mount
      /* eslint-disable react-hooks/set-state-in-effect */
      try {
        if (localStorage.getItem(STORAGE_KEYS.DEMO_SESSION) === 'true') {
          setIsAuthenticated(true);
          setAuthUserId(INITIAL_USER.id);
          hydrateFromCache(null);
        }
      } catch {
        // ignore
      }
      setIsAuthReady(true);
      /* eslint-enable react-hooks/set-state-in-effect */
      return;
    }

    // ---- Supabase mode: session is the only truth ----
    const client = supabase;
    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      const user = session?.user ?? null;

      if (user) {
        setIsAuthenticated(true);
        setNeedsOnboarding(!user.user_metadata?.onboarded);
        markHasAccount();
        if (user.id !== userIdRef.current) {
          // New user on this device: never show the previous user's cached data
          resetState();
          userIdRef.current = user.id;
          setAuthUserId(user.id);
          hydrateFromCache(user.id);
          // Supabase docs: don't await other supabase calls inside this callback (deadlock risk)
          setTimeout(() => { void loadAllCloudData(user.id); }, 0);
        }
      } else {
        userIdRef.current = null;
        setAuthUserId(null);
        setIsAuthenticated(false);
        setNeedsOnboarding(false);
        resetState();
      }

      if (event === 'INITIAL_SESSION') setIsAuthReady(true);
    });

    return () => subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Realtime + foreground reconnect + live polling fallback for reliable mobile delivery
  useEffect(() => {
    const client = supabase;
    if (!client || !authUserId || isDemoMode) return;

    const channel: RealtimeChannel = client
      .channel(`synk-db-sync:${authUserId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'commitments' }, () => void loadTable('commitments'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'restock_items' }, () => void loadTable('restock_items'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'quick_shopping_items' }, () => void loadTable('quick_shopping_items'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'meal_plans' }, () => void loadTable('meal_plans'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'wishlist_items' }, () => void loadTable('wishlist_items'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'budget_plans' }, () => void loadTable('budget_plans'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'budget_items' }, () => void loadTable('budget_items'))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'space_messages' }, (payload) => {
        const incoming = payload.new as SpaceMessage | undefined;
        if (incoming?.id) {
          const isNew = !seenMessageIdsRef.current.has(incoming.id);
          seenMessageIdsRef.current.add(incoming.id);
          messagesHydratedRef.current = true;
          if (incoming.sender_id && incoming.sender_id !== userIdRef.current) {
            const knownMember = spaceMembersRef.current.find(
              (sm) => sm.space_id === incoming.space_id && sm.user_id === incoming.sender_id
            );
            if (
              (!knownMember || (!knownMember.full_name && !knownMember.username)) &&
              Date.now() - lastMemberSelfHealAtRef.current > 8000
            ) {
              lastMemberSelfHealAtRef.current = Date.now();
              void loadSpaces();
            }
          }
          if (isNew && incoming.sender_id !== userIdRef.current) {
            alertForIncomingMessage(incoming);
          }
          setSpaceMessages((prev) => {
            if (prev.some((m) => m.id === incoming.id)) {
              const next = prev.map((m) => (m.id === incoming.id ? { ...m, ...incoming } : m));
              saveState(STORAGE_KEYS.MESSAGES, next);
              return next;
            }
            const next = [...prev, incoming].sort(
              (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
            );
            saveState(STORAGE_KEYS.MESSAGES, next);
            return next;
          });
        } else {
          void loadTable('space_messages');
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'space_messages' }, (payload) => {
        const updated = payload.new as SpaceMessage | undefined;
        if (updated?.id) {
          setSpaceMessages((prev) => {
            const next = prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m));
            saveState(STORAGE_KEYS.MESSAGES, next);
            return next;
          });
        } else {
          void loadTable('space_messages');
        }
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'space_messages' }, (payload) => {
        const oldRow = payload.old as { id?: string } | undefined;
        if (oldRow?.id) {
          setSpaceMessages((prev) => {
            const next = prev.filter((m) => m.id !== oldRow.id);
            saveState(STORAGE_KEYS.MESSAGES, next);
            return next;
          });
        } else {
          void loadTable('space_messages');
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'personal_notes' }, () => void loadTable('personal_notes'))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, (payload) => {
        const incoming = payload.new as AppNotification | undefined;
        if (incoming?.id) {
          const isNew = !seenNotificationIdsRef.current.has(incoming.id);
          seenNotificationIdsRef.current.add(incoming.id);
          notificationsHydratedRef.current = true;
          if (isNew) {
            alertForIncomingNotification(incoming);
          }
          setNotifications((prev) => {
            if (prev.some((n) => n.id === incoming.id)) return prev;
            const next = [incoming, ...prev].slice(0, 100);
            saveState(STORAGE_KEYS.NOTIFICATIONS, next);
            return next;
          });
        } else {
          void loadTable('notifications');
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'notifications' }, () => void loadTable('notifications'))
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'notifications' }, () => void loadTable('notifications'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'space_members' }, () => void loadSpaces())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'spaces' }, () => void loadSpaces())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'space_invitations' }, () => void loadInvites())
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          void loadSpaces();
          void loadTable('space_messages');
          void loadTable('notifications');
        }
      });

    const syncLive = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      void loadTable('space_messages');
      void loadTable('notifications');
    };

    const handleVisibilityOrFocus = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void loadSpaces();
        void loadTable('space_messages');
        void loadTable('notifications');
        void loadInvites();
      }
    };

    // Lightweight live refresh every 4s while visible so mobile browsers never stall
    const pollTimer = setInterval(syncLive, 4000);
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('online', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      clearInterval(pollTimer);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('online', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      client.removeChannel(channel);
    };
  }, [authUserId, loadTable, loadSpaces, loadInvites, alertForIncomingMessage, alertForIncomingNotification, saveState]);

  // ------------------------------------------------------------------
  // Auth actions
  // ------------------------------------------------------------------
  const enterDemoMode = (profileUpdates?: Partial<Profile>) => {
    if (!isDemoMode) return;
    setIsAuthenticated(true);
    setAuthUserId(INITIAL_USER.id);
    markHasAccount();
    try {
      localStorage.setItem(STORAGE_KEYS.DEMO_SESSION, 'true');
    } catch {
      // ignore
    }
    if (profileUpdates) {
      const updated = { ...currentUser, ...profileUpdates };
      setCurrentUser(updated);
      saveState(STORAGE_KEYS.USER, updated);
    }
  };

  const signOut = async () => {
    const uid = userIdRef.current;
    if (!isDemoMode && supabase) {
      await supabase.auth.signOut();
      clearUserCache(uid);
    } else {
      try {
        localStorage.removeItem(STORAGE_KEYS.DEMO_SESSION);
      } catch {
        // ignore
      }
    }
    userIdRef.current = null;
    setAuthUserId(null);
    setIsAuthenticated(false);
    resetState();
  };

  const updateUser = async (updates: Partial<Profile>): Promise<Result> => {
    const previous = currentUser;
    const clean: Partial<Profile> = { ...updates };
    if (clean.username !== undefined) clean.username = normalizeUsername(clean.username);
    if (clean.username !== undefined && !/^[a-z0-9_-]{3,30}$/.test(clean.username)) {
      return { success: false, message: 'Username must be 3 to 30 characters: letters, numbers, _ or -.' };
    }

    const optimistic = { ...currentUser, ...clean };
    setCurrentUser(optimistic);
    saveState(STORAGE_KEYS.USER, optimistic);

    if (!cloud || !authUserId) return { success: true };

    const { data, error } = await cloud
      .from('profiles')
      .update(pick<Profile>(clean, PROFILE_COLS))
      .eq('id', authUserId)
      .select('*')
      .single();

    if (error) {
      setCurrentUser(previous);
      saveState(STORAGE_KEYS.USER, previous);
      if (error.code === '23505') return { success: false, message: 'That username is taken. Try another.' };
      if (error.code === '23514') return { success: false, message: 'Username must be 3 to 30 characters: letters, numbers, _ or -.' };
      reportError('update profile', error.message);
      return { success: false, message: 'Could not save your profile. Please try again.' };
    }
    setCurrentUser(data as Profile);
    saveState(STORAGE_KEYS.USER, data);
    return { success: true };
  };

  const completeOnboarding = async (input: OnboardingInput): Promise<Result> => {
    const fullName = input.fullName.trim();
    const username = normalizeUsername(input.username || input.fullName);
    if (!fullName) return { success: false, message: 'Please enter your name.' };

    const res = await updateUser({ full_name: fullName, username });
    if (!res.success) return res;

    if (input.spacePreference === 'couple') {
      const partner = input.partnerName?.trim();
      await createSpace('Us (Date & Life)', 'couple', partner || undefined);
    }

    if (!isDemoMode && supabase) {
      const { error } = await supabase.auth.updateUser({ data: { onboarded: true, full_name: fullName, username } });
      if (error) {
        reportError('finish onboarding', error.message);
        return { success: false, message: 'Profile saved, but we could not finish setup. Please try again.' };
      }
    }
    setNeedsOnboarding(false);
    return { success: true };
  };

  // ------------------------------------------------------------------
  // Spaces
  // ------------------------------------------------------------------
  const handleSetActiveSpaceId = (id: string) => {
    userSwitchedSpaceRef.current = true;
    setActiveSpaceId(id);
    saveState(STORAGE_KEYS.ACTIVE_SPACE, id);
  };

  const handleSetDefaultSpaceId = (id: string) => {
    if (id !== 'all' && !spaces.some((s) => s.id === id)) return;
    preferredDefaultSpaceIdRef.current = id;
    setPreferredDefaultSpaceId(id);
    saveState(STORAGE_KEYS.DEFAULT_SPACE, id);

    setCurrentUser((prev) => {
      const next = { ...prev, default_space_id: id };
      saveState(STORAGE_KEYS.USER, next);
      return next;
    });

    if (cloud && authUserId) {
      cloud
        .from('profiles')
        .update({ default_space_id: id })
        .eq('id', authUserId)
        .then(({ error }) => {
          if (error && !error.message.includes('default_space_id')) {
            reportError('save default space', error.message);
          }
        });
    }
  };

  const resolveSpaceId = (preferredId?: string): string | null => {
    if (preferredId && preferredId !== 'all') {
      const found = spaces.find((s) => s.id === preferredId);
      return found ? found.id : null;
    }
    if (activeSpaceId && activeSpaceId !== 'all') {
      const found = spaces.find((s) => s.id === activeSpaceId);
      return found ? found.id : null;
    }
    return null;
  };

  const updateSpace = async (id: string, updates: Partial<Space>): Promise<Result> => {
    const previous = spaces;
    const updated = spaces.map((s) => (s.id === id ? { ...s, ...updates } : s));
    setSpaces(updated);
    saveState(STORAGE_KEYS.SPACES, updated);

    if (!cloud || !isValidUUID(id)) return { success: true };
    const { error } = await cloud.from('spaces').update(pick<Space>(updates, SPACE_COLS)).eq('id', id);
    if (error) {
      setSpaces(previous);
      saveState(STORAGE_KEYS.SPACES, previous);
      reportError('update space', error.message);
      return { success: false, message: 'Only the space owner can change these settings.' };
    }
    return { success: true };
  };

  const createSpace = async (name: string, spaceType: 'couple' | 'circle', partnerName?: string): Promise<Space | null> => {
    if (!cloud) {
      const local: Space = {
        id: generateUUID(),
        name,
        space_type: spaceType,
        partner_name: partnerName,
        invite_code: Math.random().toString(36).substring(2, 8).toUpperCase(),
        created_by: currentUser.id,
      };
      const updated = [...spaces, local];
      setSpaces(updated);
      saveState(STORAGE_KEYS.SPACES, updated);
      handleSetActiveSpaceId(local.id);
      return local;
    }

    const { data, error } = await cloud.rpc('create_space', {
      p_name: name,
      p_space_type: spaceType,
      p_partner_name: partnerName ?? null,
    });
    if (error || !data) {
      reportError('create space', error?.message ?? 'no data');
      return null;
    }
    const created = data as Space;
    setSpaces((prev) => {
      const next = [...prev.filter((s) => s.id !== created.id), created];
      saveState(STORAGE_KEYS.SPACES, next);
      return next;
    });
    handleSetActiveSpaceId(created.id);
    void loadSpaces();
    return created;
  };

  const acceptSpaceInvite = async (invitationId: string): Promise<Result> => {
    if (!cloud) return { success: false, message: 'Sign in to accept invites.' };
    const { data, error } = await cloud.rpc('respond_to_invitation', { p_invitation_id: invitationId, p_accept: true });
    if (error) return { success: false, message: rpcErrorMessage(error) };
    setPendingInvites((prev) => prev.filter((i) => i.id !== invitationId));
    await Promise.all([
      loadSpaces(),
      loadTable('commitments'),
      loadTable('restock_items'),
      loadTable('meal_plans'),
      loadTable('wishlist_items'),
      loadTable('space_messages'),
    ]);
    const spaceId = (data as { space_id?: string })?.space_id;
    if (spaceId) handleSetActiveSpaceId(spaceId);
    return { success: true };
  };

  const declineSpaceInvite = async (invitationId: string): Promise<Result> => {
    if (!cloud) return { success: false, message: 'Sign in to manage invites.' };
    const { error } = await cloud.rpc('respond_to_invitation', { p_invitation_id: invitationId, p_accept: false });
    if (error) return { success: false, message: rpcErrorMessage(error) };
    setPendingInvites((prev) => prev.filter((i) => i.id !== invitationId));
    return { success: true };
  };

  const leaveSpace = async (spaceId: string): Promise<Result> => {
    if (!cloud) {
      const updated = spaces.filter((s) => s.id !== spaceId);
      setSpaces(updated);
      saveState(STORAGE_KEYS.SPACES, updated);
      return { success: true };
    }
    const { error } = await cloud.rpc('leave_space', { p_space_id: spaceId });
    if (error) return { success: false, message: rpcErrorMessage(error) };
    await loadSpaces();
    return { success: true };
  };

  const deleteSpace = async (spaceId: string): Promise<Result> => {
    const target = spaces.find((s) => s.id === spaceId);
    if (!target) return { success: false, message: 'Space not found.' };
    if (target.space_type === 'personal') {
      return { success: false, message: 'Your Personal Space cannot be deleted.' };
    }

    const previousSpaces = spaces;
    const updated = spaces.filter((s) => s.id !== spaceId);
    setSpaces(updated);
    saveState(STORAGE_KEYS.SPACES, updated);
    if (activeSpaceId === spaceId) {
      handleSetActiveSpaceId(updated[0]?.id ?? '');
    }

    if (!cloud || !isValidUUID(spaceId)) return { success: true };
    const { error } = await cloud.from('spaces').delete().eq('id', spaceId);
    if (error) {
      setSpaces(previousSpaces);
      saveState(STORAGE_KEYS.SPACES, previousSpaces);
      reportError('delete space', error.message);
      return { success: false, message: 'Only the space owner can delete this space.' };
    }
    await Promise.all([
      loadSpaces(),
      loadTable('commitments'),
      loadTable('restock_items'),
      loadTable('meal_plans'),
      loadTable('wishlist_items'),
      loadTable('space_messages'),
    ]);
    return { success: true };
  };

  const removeSpaceMember = async (spaceId: string, memberUserId: string): Promise<Result> => {
    const previousMembers = spaceMembers;
    const updatedMembers = spaceMembers.filter(
      (m) => !(m.space_id === spaceId && m.user_id === memberUserId)
    );
    setSpaceMembers(updatedMembers);

    if (!cloud || !isValidUUID(spaceId) || !isValidUUID(memberUserId)) {
      return { success: true };
    }

    const { error } = await cloud
      .from('space_members')
      .delete()
      .eq('space_id', spaceId)
      .eq('user_id', memberUserId);

    if (error) {
      setSpaceMembers(previousMembers);
      reportError('remove member', error.message);
      return { success: false, message: 'Only the space owner can remove members.' };
    }
    await loadSpaces();
    return { success: true };
  };

  const joinSpaceByCode = async (code: string): Promise<Result> => {
    if (!cloud) return { success: false, message: 'Sign in to join a space.' };
    const { data, error } = await cloud.rpc('join_space_by_code', { p_code: code });
    if (error) return { success: false, message: rpcErrorMessage(error) };
    await Promise.all([
      loadSpaces(),
      loadTable('commitments'),
      loadTable('restock_items'),
      loadTable('meal_plans'),
      loadTable('wishlist_items'),
      loadTable('space_messages'),
    ]);
    const s = data as Space | null;
    if (s?.id) handleSetActiveSpaceId(s.id);
    return { success: true, message: s ? `Joined "${s.name}"` : undefined };
  };

  const inviteUserByUsername = async (username: string, spaceId: string) => {
    if (!cloud) return { success: false, message: 'Sign in to invite people.' };
    try {
      const res = await fetch('/api/spaces/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: username, spaceId }),
      });
      const data = await res.json();
      if (!res.ok) return { success: false, message: data.error || 'Failed to send invite' };
      return { success: true, message: data.message as string };
    } catch (err: unknown) {
      return { success: false, message: err instanceof Error ? err.message : 'Network error' };
    }
  };

  // ------------------------------------------------------------------
  // Generic optimistic write: on failure, log + reload the table to roll back
  // ------------------------------------------------------------------
  const persist = (
    label: string,
    table: SyncTable,
    op: PromiseLike<{ error: { message: string } | null }>,
    trackId?: string
  ): Promise<boolean> => {
    const promise = Promise.resolve(op)
      .then(({ error }) => {
        if (error) {
          reportError(label, error.message);
          void loadTable(table);
          return false;
        }
        return true;
      })
      .catch((err: unknown) => {
        reportError(label, err instanceof Error ? err.message : 'Network error');
        void loadTable(table);
        return false;
      });

    if (trackId) {
      return pendingWritesRef.current.track(trackId, promise);
    }
    return promise;
  };

  const activeSpace = spaces.find((s) => s.id === activeSpaceId);
  const streakCount = commitments.filter((c) => c.status === 'locked').length;

  const getSpacePartnerName = useCallback(
    (space?: Space): string => {
      if (!space) return '';
      if (space.space_type !== 'couple') return space.partner_name || '';
      const uid = authUserId || currentUser.id;
      const other = spaceMembers.find((m) => m.space_id === space.id && m.user_id !== uid);
      return other?.full_name || (other?.username ? `@${other.username}` : space.partner_name || 'Partner');
    },
    [spaceMembers, authUserId, currentUser.id]
  );

  const activePartnerName = getSpacePartnerName(activeSpace);
  const clearLastSyncError = useCallback(() => setLastSyncError(null), []);

  // ------------------------------------------------------------------
  // Commitments
  // ------------------------------------------------------------------
  const addCommitment = (
    commitmentData: Omit<Commitment, 'id' | 'user_id'>,
    force = false
  ): { success: boolean; conflict?: ConflictAlert; message?: string; commitment?: Commitment } => {
    const targetSpaceId = resolveSpaceId(commitmentData.space_id);
    if (!targetSpaceId) {
      return { success: false, message: 'Pick a space first' };
    }

    const proposedStart = new Date(commitmentData.start_time);
    const proposedEnd = new Date(commitmentData.end_time);
    if (!(proposedEnd > proposedStart)) {
      return {
        success: false,
        message: 'End time must be after start time.',
        conflict: { hasConflict: true, message: 'End time must be after start time.' },
      };
    }

    const clash = checkCommitmentClash(proposedStart, proposedEnd, commitments, spaces);
    if (clash.hasConflict && !force) return { success: false, conflict: clash };

    const newCommitment: Commitment = {
      ...commitmentData,
      id: generateUUID(),
      space_id: targetSpaceId,
      user_id: currentUser.id,
      streak_count: streakCount,
    };

    const updated = [newCommitment, ...commitments];
    setCommitments(updated);
    saveState(STORAGE_KEYS.COMMITMENTS, updated);

    if (cloud && authUserId && isValidUUID(newCommitment.space_id)) {
      void persist(
        'add commitment',
        'commitments',
        cloud.from('commitments').insert({
          id: newCommitment.id,
          user_id: authUserId,
          streak_count: newCommitment.streak_count || 0,
          ...pick<Commitment>(newCommitment, COMMITMENT_COLS),
        }),
        newCommitment.id
      );
    }
    return { success: true, commitment: newCommitment };
  };

  const updateCommitment = (id: string, updates: Partial<Commitment>) => {
    const updated = commitments.map((c) => (c.id === id ? { ...c, ...updates } : c));
    setCommitments(updated);
    saveState(STORAGE_KEYS.COMMITMENTS, updated);
    if (cloud && isValidUUID(id)) {
      const pending = pendingWritesRef.current.get(id);
      const op = (async () => {
        if (pending && !(await pending)) return { error: null };
        return cloud.from('commitments').update(pick<Commitment>(updates, COMMITMENT_COLS)).eq('id', id);
      })();
      void persist('update commitment', 'commitments', op, id);
    }
  };

  const deleteCommitment = (id: string) => {
    const updated = commitments.filter((c) => c.id !== id);
    setCommitments(updated);
    saveState(STORAGE_KEYS.COMMITMENTS, updated);
    if (cloud && isValidUUID(id)) {
      const pending = pendingWritesRef.current.get(id);
      const op = (async () => {
        if (pending && !(await pending)) return { error: null };
        return cloud.from('commitments').delete().eq('id', id);
      })();
      void persist('delete commitment', 'commitments', op, id);
    }
  };

  const toggleCommitmentStatus = (id: string) => {
    const target = commitments.find((c) => c.id === id);
    if (!target) return;
    updateCommitment(id, { status: target.status === 'locked' ? 'soft' : 'locked' });
  };

  // ------------------------------------------------------------------
  // Restock
  // ------------------------------------------------------------------
  const addRestockItem = (itemData: Omit<RestockItem, 'id'>): Result => {
    const targetSpaceId = resolveSpaceId(itemData.space_id);
    if (!targetSpaceId) {
      return { success: false, message: 'Pick a space first' };
    }
    const newItem: RestockItem = { ...itemData, id: generateUUID(), space_id: targetSpaceId };
    setRestockItems((prev) => {
      const updated = [newItem, ...prev];
      saveState(STORAGE_KEYS.RESTOCK, updated);
      return updated;
    });
    if (cloud && authUserId && isValidUUID(newItem.space_id)) {
      persist('add restock item', 'restock_items', cloud.from('restock_items').insert({
        id: newItem.id,
        added_by: authUserId,
        ...pick<RestockItem>({ ...newItem, quantity: newItem.quantity || '1' }, RESTOCK_COLS),
      }));
    }
    return { success: true };
  };

  const updateRestockItem = (id: string, updates: Partial<RestockItem>) => {
    const updated = restockItems.map((item) => (item.id === id ? { ...item, ...updates } : item));
    setRestockItems(updated);
    saveState(STORAGE_KEYS.RESTOCK, updated);
    if (cloud && isValidUUID(id)) {
      persist('update restock item', 'restock_items', cloud.from('restock_items').update(pick<RestockItem>(updates, RESTOCK_COLS)).eq('id', id));
    }
  };

  const toggleRestockLow = (id: string) => {
    const item = restockItems.find((i) => i.id === id);
    if (item) updateRestockItem(id, { is_low: !item.is_low });
  };

  const toggleRestockComplete = (id: string) => {
    const item = restockItems.find((i) => i.id === id);
    if (item) updateRestockItem(id, { is_completed: !item.is_completed });
  };

  const deleteRestockItem = (id: string) => {
    const updated = restockItems.filter((i) => i.id !== id);
    setRestockItems(updated);
    saveState(STORAGE_KEYS.RESTOCK, updated);
    if (cloud && isValidUUID(id)) {
      persist('delete restock item', 'restock_items', cloud.from('restock_items').delete().eq('id', id));
    }
  };

  // ------------------------------------------------------------------
  // Quick Shopping Lists (Supermarket / Town Run / Gift Errands)
  // ------------------------------------------------------------------
  const getTodayDateIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const addQuickShoppingItem = (itemData: Omit<QuickShoppingItem, 'id' | 'created_at'>): Result => {
    const cleanTitle = itemData.title.trim();
    if (!cleanTitle) return { success: false, message: 'Enter an item name first.' };
    const cleanListName = itemData.list_name.trim() || 'Supermarket';
    const cleanListDate =
      itemData.list_date && /^\d{4}-\d{2}-\d{2}$/.test(itemData.list_date)
        ? itemData.list_date
        : getTodayDateIso();

    const targetSpaceId =
      resolveSpaceId(itemData.space_id) ||
      spaces.find((s) => s.space_type === 'personal')?.id ||
      spaces[0]?.id ||
      null;
    if (!targetSpaceId) {
      return { success: false, message: 'Pick a space first.' };
    }

    const newItem: QuickShoppingItem = {
      id: generateUUID(),
      space_id: targetSpaceId,
      added_by: authUserId || currentUser.id,
      list_name: cleanListName,
      list_date: cleanListDate,
      title: cleanTitle,
      quantity: itemData.quantity?.trim() || null,
      note: itemData.note?.trim() || null,
      is_checked: Boolean(itemData.is_checked),
      created_at: new Date().toISOString(),
    };

    setQuickShoppingItems((prev) => {
      const updated = [newItem, ...prev];
      saveState(STORAGE_KEYS.QUICK_SHOPPING, updated);
      return updated;
    });

    if (cloud && isValidUUID(newItem.space_id)) {
      persist(
        'add quick shopping item',
        'quick_shopping_items',
        cloud.from('quick_shopping_items').insert({
          id: newItem.id,
          added_by: authUserId,
          ...pick<QuickShoppingItem>(newItem, QUICK_SHOPPING_COLS),
        })
      );
    }
    return { success: true };
  };

  const addQuickShoppingItems = (itemsData: Omit<QuickShoppingItem, 'id' | 'created_at'>[]): Result => {
    const newItems: QuickShoppingItem[] = [];
    const baseTime = Date.now();
    const todayIso = getTodayDateIso();
    for (let idx = 0; idx < itemsData.length; idx++) {
      const itemData = itemsData[idx];
      const cleanTitle = itemData.title.trim();
      if (!cleanTitle) continue;
      const cleanListName = itemData.list_name.trim() || 'Supermarket';
      const cleanListDate =
        itemData.list_date && /^\d{4}-\d{2}-\d{2}$/.test(itemData.list_date)
          ? itemData.list_date
          : todayIso;
      const targetSpaceId =
        resolveSpaceId(itemData.space_id) ||
        spaces.find((s) => s.space_type === 'personal')?.id ||
        spaces[0]?.id ||
        null;
      if (!targetSpaceId) {
        return { success: false, message: 'Pick a space first.' };
      }
      newItems.push({
        id: generateUUID(),
        space_id: targetSpaceId,
        added_by: authUserId || currentUser.id,
        list_name: cleanListName,
        list_date: cleanListDate,
        title: cleanTitle.slice(0, 160),
        quantity: itemData.quantity?.trim() || null,
        note: itemData.note?.trim() || null,
        is_checked: Boolean(itemData.is_checked),
        created_at: new Date(baseTime + idx).toISOString(),
      });
    }

    if (newItems.length === 0) {
      return { success: false, message: 'Enter at least one item.' };
    }

    setQuickShoppingItems((prev) => {
      const updated = [...prev, ...newItems];
      saveState(STORAGE_KEYS.QUICK_SHOPPING, updated);
      return updated;
    });

    const cloudRows = newItems
      .filter((i) => isValidUUID(i.space_id))
      .map((i) => ({
        id: i.id,
        added_by: authUserId,
        ...pick<QuickShoppingItem>(i, QUICK_SHOPPING_COLS),
      }));

    if (cloud && cloudRows.length > 0) {
      persist('add quick shopping items', 'quick_shopping_items', cloud.from('quick_shopping_items').insert(cloudRows));
    }
    return { success: true };
  };

  const toggleQuickShoppingItem = (id: string) => {
    const target = quickShoppingItems.find((i) => i.id === id);
    if (!target) return;
    const nextChecked = !target.is_checked;
    setQuickShoppingItems((prev) => {
      const updated = prev.map((i) => (i.id === id ? { ...i, is_checked: nextChecked } : i));
      saveState(STORAGE_KEYS.QUICK_SHOPPING, updated);
      return updated;
    });
    if (cloud && isValidUUID(id)) {
      persist(
        'update quick shopping item',
        'quick_shopping_items',
        cloud.from('quick_shopping_items').update({ is_checked: nextChecked }).eq('id', id)
      );
    }
  };

  const updateQuickShoppingItem = (id: string, updates: Partial<QuickShoppingItem>) => {
    setQuickShoppingItems((prev) => {
      const updated = prev.map((i) => (i.id === id ? { ...i, ...updates } : i));
      saveState(STORAGE_KEYS.QUICK_SHOPPING, updated);
      return updated;
    });
    if (cloud && isValidUUID(id)) {
      persist(
        'update quick shopping item',
        'quick_shopping_items',
        cloud.from('quick_shopping_items').update(pick<QuickShoppingItem>(updates, QUICK_SHOPPING_COLS)).eq('id', id)
      );
    }
  };

  const deleteQuickShoppingItem = (id: string) => {
    setQuickShoppingItems((prev) => {
      const updated = prev.filter((i) => i.id !== id);
      saveState(STORAGE_KEYS.QUICK_SHOPPING, updated);
      return updated;
    });
    if (cloud && isValidUUID(id)) {
      persist(
        'delete quick shopping item',
        'quick_shopping_items',
        cloud.from('quick_shopping_items').delete().eq('id', id)
      );
    }
  };

  const clearCheckedQuickItems = (spaceId?: string, listName?: string, listDate?: string) => {
    const idsToDelete = quickShoppingItems
      .filter((i) => {
        if (!i.is_checked) return false;
        if (spaceId && spaceId !== 'all' && i.space_id !== spaceId) return false;
        if (listName && listName !== 'All' && i.list_name !== listName) return false;
        if (listDate && listDate !== 'all') {
          const itemDate = i.list_date || (i.created_at ? i.created_at.slice(0, 10) : '');
          if (itemDate !== listDate) return false;
        }
        return true;
      })
      .map((i) => i.id);

    if (idsToDelete.length === 0) return;

    const deleteSet = new Set(idsToDelete);
    setQuickShoppingItems((prev) => {
      const updated = prev.filter((i) => !deleteSet.has(i.id));
      saveState(STORAGE_KEYS.QUICK_SHOPPING, updated);
      return updated;
    });

    const cloudIds = idsToDelete.filter((id) => isValidUUID(id));
    if (cloud && cloudIds.length > 0) {
      persist(
        'clear checked quick shopping items',
        'quick_shopping_items',
        cloud.from('quick_shopping_items').delete().in('id', cloudIds)
      );
    }
  };

  // ------------------------------------------------------------------
  // Meals
  // ------------------------------------------------------------------
  const addMealPlan = (mealData: Omit<MealPlan, 'id'>): Result => {
    const targetSpaceId = resolveSpaceId(mealData.space_id);
    if (!targetSpaceId) {
      return { success: false, message: 'Pick a space first' };
    }
    const newMeal: MealPlan = { ...mealData, id: generateUUID(), space_id: targetSpaceId };
    const updated = [newMeal, ...mealPlans];
    setMealPlans(updated);
    saveState(STORAGE_KEYS.MEALS, updated);
    if (cloud && isValidUUID(newMeal.space_id)) {
      persist('add meal', 'meal_plans', cloud.from('meal_plans').insert({ id: newMeal.id, ...pick<MealPlan>(newMeal, MEAL_COLS) }));
    }
    return { success: true };
  };

  const addMealPlans = (mealsData: Omit<MealPlan, 'id'>[]): Result => {
    if (mealsData.length === 0) return { success: false, message: 'No meals to add.' };
    const newMeals: MealPlan[] = [];
    for (const mealData of mealsData) {
      const targetSpaceId = resolveSpaceId(mealData.space_id);
      if (!targetSpaceId) {
        return { success: false, message: 'Pick a space first' };
      }
      newMeals.push({ ...mealData, id: generateUUID(), space_id: targetSpaceId });
    }
    setMealPlans((prev) => {
      const updated = [...newMeals, ...prev];
      saveState(STORAGE_KEYS.MEALS, updated);
      return updated;
    });
    const cloudRows = newMeals
      .filter((m) => isValidUUID(m.space_id))
      .map((m) => ({ id: m.id, ...pick<MealPlan>(m, MEAL_COLS) }));
    if (cloud && cloudRows.length > 0) {
      persist('add meal', 'meal_plans', cloud.from('meal_plans').insert(cloudRows));
    }
    return { success: true };
  };

  const updateMealPlan = (id: string, updates: Partial<MealPlan>) => {
    const updated = mealPlans.map((meal) => (meal.id === id ? { ...meal, ...updates } : meal));
    setMealPlans(updated);
    saveState(STORAGE_KEYS.MEALS, updated);
    if (cloud && isValidUUID(id)) {
      persist('update meal', 'meal_plans', cloud.from('meal_plans').update(pick<MealPlan>(updates, MEAL_COLS)).eq('id', id));
    }
  };

  const deleteMealPlan = (id: string) => {
    const updated = mealPlans.filter((m) => m.id !== id);
    setMealPlans(updated);
    saveState(STORAGE_KEYS.MEALS, updated);
    if (cloud && isValidUUID(id)) {
      persist('delete meal', 'meal_plans', cloud.from('meal_plans').delete().eq('id', id));
    }
  };

  // ------------------------------------------------------------------
  // Wishlist
  // ------------------------------------------------------------------
  const addWishlistItem = (itemData: Omit<WishlistItem, 'id'>): Result => {
    const targetSpaceId = resolveSpaceId(itemData.space_id);
    if (!targetSpaceId) {
      return { success: false, message: 'Pick a space first' };
    }
    const newItem: WishlistItem = { ...itemData, id: generateUUID(), space_id: targetSpaceId };
    const updated = [newItem, ...wishlistItems];
    setWishlistItems(updated);
    saveState(STORAGE_KEYS.WISHLIST, updated);
    if (cloud && authUserId && isValidUUID(newItem.space_id)) {
      const row = pick<WishlistItem>(newItem, WISHLIST_COLS);
      // target_date column is a DATE; only send ISO yyyy-mm-dd values
      if (typeof row.target_date === 'string' && !/^\d{4}-\d{2}-\d{2}$/.test(row.target_date)) row.target_date = null;
      persist('add wishlist item', 'wishlist_items', cloud.from('wishlist_items').insert({ id: newItem.id, user_id: authUserId, ...row }));
    }
    return { success: true };
  };

  const updateWishlistItem = (id: string, updates: Partial<WishlistItem>) => {
    const updated = wishlistItems.map((item) => (item.id === id ? { ...item, ...updates } : item));
    setWishlistItems(updated);
    saveState(STORAGE_KEYS.WISHLIST, updated);
    if (cloud && isValidUUID(id)) {
      const row = pick<WishlistItem>(updates, WISHLIST_COLS);
      if (typeof row.target_date === 'string' && !/^\d{4}-\d{2}-\d{2}$/.test(row.target_date)) row.target_date = null;
      persist('update wishlist item', 'wishlist_items', cloud.from('wishlist_items').update(row).eq('id', id));
    }
  };

  const deleteWishlistItem = (id: string) => {
    const updated = wishlistItems.filter((item) => item.id !== id);
    setWishlistItems(updated);
    saveState(STORAGE_KEYS.WISHLIST, updated);
    if (cloud && isValidUUID(id)) {
      persist('delete wishlist item', 'wishlist_items', cloud.from('wishlist_items').delete().eq('id', id));
    }
  };

  const contributeToWishlist = (id: string, amount: number) => {
    const item = wishlistItems.find((i) => i.id === id);
    if (!item || !amount) return;
    const nextAmount = Math.max(0, Math.min(item.current_amount + amount, item.target_amount));
    updateWishlistItem(id, { current_amount: nextAmount, is_purchased: item.target_amount > 0 && nextAmount >= item.target_amount });
  };

  // ------------------------------------------------------------------
  // Budget Planner (with automatic live cost calculation)
  // ------------------------------------------------------------------
  const addBudgetPlan = (planData: Omit<BudgetPlan, 'id' | 'created_at'>): { success: boolean; message?: string; budget?: BudgetPlan } => {
    const cleanTitle = planData.title.trim().slice(0, 80);
    if (!cleanTitle) return { success: false, message: 'Enter a budget name first.' };

    const targetSpaceId =
      resolveSpaceId(planData.space_id) ||
      spaces.find((s) => s.space_type === 'personal')?.id ||
      spaces[0]?.id ||
      null;
    if (!targetSpaceId) return { success: false, message: 'Pick a space first.' };

    const safeLimit = Math.max(0, Number(planData.budget_limit) || 0);
    const cleanStartDate =
      typeof planData.start_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(planData.start_date.trim())
        ? planData.start_date.trim()
        : null;
    const cleanEndDate =
      typeof planData.end_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(planData.end_date.trim())
        ? planData.end_date.trim()
        : null;
    const cleanCommitmentId =
      planData.commitment_id && isValidUUID(planData.commitment_id)
        ? planData.commitment_id
        : planData.commitment_id || null;

    const newBudget: BudgetPlan = {
      id: generateUUID(),
      space_id: targetSpaceId,
      created_by: authUserId || currentUser.id,
      title: cleanTitle,
      budget_limit: safeLimit,
      start_date: cleanStartDate,
      end_date: cleanEndDate,
      commitment_id: cleanCommitmentId,
      created_at: new Date().toISOString(),
    };

    setBudgetPlans((prev) => {
      const updated = [newBudget, ...prev];
      saveState(STORAGE_KEYS.BUDGET_PLANS, updated);
      return updated;
    });

    if (cloud && isValidUUID(newBudget.space_id)) {
      const row = pick<BudgetPlan>(newBudget, BUDGET_PLAN_COLS);
      if (row.commitment_id && !isValidUUID(String(row.commitment_id))) row.commitment_id = null;
      const linkedCommitmentId = typeof row.commitment_id === 'string' ? row.commitment_id : null;
      const pendingCommitment = pendingWritesRef.current.get(linkedCommitmentId);

      const insertOp = (async () => {
        if (pendingCommitment) {
          const commitmentSaved = await pendingCommitment;
          if (!commitmentSaved) {
            row.commitment_id = null;
            setBudgetPlans((prev) => {
              const updated = prev.map((b) => (b.id === newBudget.id ? { ...b, commitment_id: null } : b));
              saveState(STORAGE_KEYS.BUDGET_PLANS, updated);
              return updated;
            });
          }
        }
        return cloud.from('budget_plans').insert({
          id: newBudget.id,
          created_by: authUserId,
          ...row,
        });
      })();

      void persist('add budget plan', 'budget_plans', insertOp, newBudget.id);
    }
    return { success: true, budget: newBudget };
  };

  const updateBudgetPlan = (
    id: string,
    updates: Partial<Pick<BudgetPlan, 'title' | 'budget_limit' | 'start_date' | 'end_date' | 'commitment_id'>>
  ) => {
    const clean: Partial<Pick<BudgetPlan, 'title' | 'budget_limit' | 'start_date' | 'end_date' | 'commitment_id'>> = {};
    if (updates.title !== undefined) clean.title = updates.title.trim().slice(0, 80);
    if (updates.budget_limit !== undefined) clean.budget_limit = Math.max(0, Number(updates.budget_limit) || 0);
    if (updates.start_date !== undefined) {
      clean.start_date =
        typeof updates.start_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(updates.start_date.trim())
          ? updates.start_date.trim()
          : null;
    }
    if (updates.end_date !== undefined) {
      clean.end_date =
        typeof updates.end_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(updates.end_date.trim())
          ? updates.end_date.trim()
          : null;
    }
    if (updates.commitment_id !== undefined) {
      clean.commitment_id = updates.commitment_id || null;
    }

    setBudgetPlans((prev) => {
      const updated = prev.map((b) => (b.id === id ? { ...b, ...clean } : b));
      saveState(STORAGE_KEYS.BUDGET_PLANS, updated);
      return updated;
    });

    if (cloud && isValidUUID(id)) {
      const row = pick<BudgetPlan>(clean, BUDGET_PLAN_COLS);
      if ('commitment_id' in row && row.commitment_id && !isValidUUID(String(row.commitment_id))) {
        row.commitment_id = null;
      }
      const linkedCommitmentId = typeof row.commitment_id === 'string' ? row.commitment_id : null;
      const pendingBudget = pendingWritesRef.current.get(id);
      const pendingCommitment = pendingWritesRef.current.get(linkedCommitmentId);

      const updateOp = (async () => {
        if (pendingBudget && !(await pendingBudget)) return { error: null };
        if (pendingCommitment) {
          const commitmentSaved = await pendingCommitment;
          if (!commitmentSaved) {
            row.commitment_id = null;
            setBudgetPlans((prev) => {
              const updated = prev.map((b) => (b.id === id ? { ...b, commitment_id: null } : b));
              saveState(STORAGE_KEYS.BUDGET_PLANS, updated);
              return updated;
            });
          }
        }
        return cloud.from('budget_plans').update(row).eq('id', id);
      })();

      void persist('update budget plan', 'budget_plans', updateOp, id);
    }
  };

  const deleteBudgetPlan = (id: string) => {
    setBudgetPlans((prev) => {
      const updated = prev.filter((b) => b.id !== id);
      saveState(STORAGE_KEYS.BUDGET_PLANS, updated);
      return updated;
    });
    setBudgetItems((prev) => {
      const updated = prev.filter((i) => i.budget_id !== id);
      saveState(STORAGE_KEYS.BUDGET_ITEMS, updated);
      return updated;
    });
    if (cloud && isValidUUID(id)) {
      const pending = pendingWritesRef.current.get(id);
      const deleteOp = (async () => {
        if (pending && !(await pending)) return { error: null };
        return cloud.from('budget_plans').delete().eq('id', id);
      })();
      void persist('delete budget plan', 'budget_plans', deleteOp, id);
    }
  };

  const addBudgetItem = (itemData: Omit<BudgetItem, 'id' | 'created_at'>): Result => {
    const cleanTitle = itemData.title.trim().slice(0, 120);
    if (!cleanTitle) return { success: false, message: 'Enter an item name first.' };
    const safeCost = Math.max(0, Number(itemData.unit_cost) || 0);
    const safeQty = Math.max(0.01, Number(itemData.quantity) || 1);

    const parentBudget = budgetPlans.find((b) => b.id === itemData.budget_id);
    const targetSpaceId = parentBudget?.space_id || resolveSpaceId(itemData.space_id);
    if (!targetSpaceId) return { success: false, message: 'Pick a budget first.' };

    const newItem: BudgetItem = {
      id: generateUUID(),
      budget_id: itemData.budget_id,
      space_id: targetSpaceId,
      title: cleanTitle,
      unit_cost: safeCost,
      quantity: safeQty,
      is_paid: Boolean(itemData.is_paid),
      created_at: new Date().toISOString(),
    };

    setBudgetItems((prev) => {
      const updated = [...prev, newItem];
      saveState(STORAGE_KEYS.BUDGET_ITEMS, updated);
      return updated;
    });

    if (cloud && isValidUUID(newItem.space_id) && isValidUUID(newItem.budget_id)) {
      const pendingBudget = pendingWritesRef.current.get(newItem.budget_id);
      const insertOp = (async () => {
        if (pendingBudget) {
          const budgetSaved = await pendingBudget;
          if (!budgetSaved) {
            void loadTable('budget_items');
            return { error: null };
          }
        }
        return cloud.from('budget_items').insert({
          id: newItem.id,
          ...pick<BudgetItem>(newItem, BUDGET_ITEM_COLS),
        });
      })();

      void persist('add budget item', 'budget_items', insertOp, newItem.id);
    }
    return { success: true };
  };

  const updateBudgetItem = (
    id: string,
    updates: Partial<Pick<BudgetItem, 'title' | 'unit_cost' | 'quantity' | 'is_paid'>>
  ) => {
    const clean: Partial<Pick<BudgetItem, 'title' | 'unit_cost' | 'quantity' | 'is_paid'>> = {};
    if (updates.title !== undefined) clean.title = updates.title.trim().slice(0, 120);
    if (updates.unit_cost !== undefined) clean.unit_cost = Math.max(0, Number(updates.unit_cost) || 0);
    if (updates.quantity !== undefined) clean.quantity = Math.max(0.01, Number(updates.quantity) || 1);
    if (updates.is_paid !== undefined) clean.is_paid = Boolean(updates.is_paid);

    setBudgetItems((prev) => {
      const updated = prev.map((item) => (item.id === id ? { ...item, ...clean } : item));
      saveState(STORAGE_KEYS.BUDGET_ITEMS, updated);
      return updated;
    });

    if (cloud && isValidUUID(id)) {
      const pending = pendingWritesRef.current.get(id);
      const updateOp = (async () => {
        if (pending && !(await pending)) return { error: null };
        return cloud.from('budget_items').update(pick<BudgetItem>(clean, BUDGET_ITEM_COLS)).eq('id', id);
      })();
      void persist('update budget item', 'budget_items', updateOp, id);
    }
  };

  const toggleBudgetItemPaid = (id: string) => {
    const target = budgetItems.find((i) => i.id === id);
    if (!target) return;
    updateBudgetItem(id, { is_paid: !target.is_paid });
  };

  const deleteBudgetItem = (id: string) => {
    setBudgetItems((prev) => {
      const updated = prev.filter((i) => i.id !== id);
      saveState(STORAGE_KEYS.BUDGET_ITEMS, updated);
      return updated;
    });
    if (cloud && isValidUUID(id)) {
      const pending = pendingWritesRef.current.get(id);
      const deleteOp = (async () => {
        if (pending && !(await pending)) return { error: null };
        return cloud.from('budget_items').delete().eq('id', id);
      })();
      void persist('delete budget item', 'budget_items', deleteOp, id);
    }
  };

  // ------------------------------------------------------------------
  // Private Space Messages (couple & friend spaces only)
  // ------------------------------------------------------------------
  const sendSpaceMessage = (
    spaceId: string,
    content: string,
    commitmentId?: string | null,
    replyToId?: string | null
  ): Result => {
    const targetSpace = spaces.find((s) => s.id === spaceId);
    if (!targetSpace || (targetSpace.space_type !== 'couple' && targetSpace.space_type !== 'circle')) {
      return { success: false, message: 'Pick a shared couple or friend space first.' };
    }

    let validCommitmentId: string | null = null;
    let taggedTitle = '';
    if (commitmentId) {
      const refEvent = commitments.find(
        (c) => c.id === commitmentId && c.space_id === targetSpace.id && c.visibility !== 'private'
      );
      if (refEvent) {
        validCommitmentId = refEvent.id;
        taggedTitle = refEvent.title;
      }
    }

    let validReplyToId: string | null = null;
    if (replyToId) {
      const refMsg = spaceMessages.find((m) => m.id === replyToId && m.space_id === targetSpace.id);
      if (refMsg) {
        validReplyToId = refMsg.id;
      }
    }

    const trimmed = content.trim() || (validCommitmentId ? `Shared a plan: ${taggedTitle}` : '');
    if (!trimmed) return { success: false, message: 'Write a message first.' };
    if (trimmed.length > 2000) return { success: false, message: 'Message is too long (max 2000 characters).' };

    const senderId = authUserId || currentUser.id;
    const newMsg: SpaceMessage = {
      id: generateUUID(),
      space_id: targetSpace.id,
      sender_id: senderId,
      content: trimmed,
      commitment_id: validCommitmentId,
      reply_to_id: validReplyToId,
      seen_at: null,
      seen_by: null,
      created_at: new Date().toISOString(),
    };

    seenMessageIdsRef.current.add(newMsg.id);
    const updated = [...spaceMessages, newMsg];
    setSpaceMessages(updated);
    saveState(STORAGE_KEYS.MESSAGES, updated);

    if (cloud && authUserId && isValidUUID(targetSpace.id)) {
      const payload: Record<string, unknown> = {
        id: newMsg.id,
        space_id: targetSpace.id,
        sender_id: authUserId,
        content: trimmed,
      };
      if (validCommitmentId && isValidUUID(validCommitmentId)) {
        payload.commitment_id = validCommitmentId;
      }
      if (validReplyToId && isValidUUID(validReplyToId)) {
        payload.reply_to_id = validReplyToId;
      }

      setSendingMessageIds((prev) => [...prev, newMsg.id]);
      cloud
        .from('space_messages')
        .insert(payload)
        .then(({ error }) => {
          setSendingMessageIds((prev) => prev.filter((id) => id !== newMsg.id));
          if (error) {
            reportError('send message', error.message);
            void loadTable('space_messages');
          }
        });
    }
    return { success: true };
  };

  const getVoiceNoteUrl = useCallback(
    async (audioPath: string, options?: { forceRefresh?: boolean }): Promise<string | null> => {
      if (!audioPath) return null;
      if (audioPath.startsWith('blob:') || audioPath.startsWith('http')) {
        return audioPath;
      }

      if (options?.forceRefresh) {
        voiceUrlCacheRef.current.delete(audioPath);
      } else {
        const cached = voiceUrlCacheRef.current.get(audioPath);
        if (cached && cached.expiresAt > Date.now()) {
          return cached.url;
        }
      }

      const existingPromise = voiceUrlInFlightRef.current.get(audioPath);
      if (existingPromise && !options?.forceRefresh) {
        return existingPromise;
      }

      const client = supabase;
      if (!client || !userIdRef.current) return null;

      const req = (async (): Promise<string | null> => {
        try {
          const { data, error } = await client.storage
            .from('voice-notes')
            .createSignedUrl(audioPath, 3600);

          if (error || !data?.signedUrl) {
            console.error('[synk] voice note url:', error?.message || 'no url');
            return null;
          }

          voiceUrlCacheRef.current.set(audioPath, {
            url: data.signedUrl,
            expiresAt: Date.now() + 45 * 60 * 1000,
          });
          return data.signedUrl;
        } finally {
          voiceUrlInFlightRef.current.delete(audioPath);
        }
      })();

      voiceUrlInFlightRef.current.set(audioPath, req);
      return req;
    },
    []
  );

  const prefetchVoiceNoteUrls = useCallback(async (audioPaths: string[]): Promise<void> => {
    const client = supabase;
    if (!client || !userIdRef.current || audioPaths.length === 0) return;

    const now = Date.now();
    const missing = Array.from(
      new Set(
        audioPaths.filter((p) => {
          if (!p || p.startsWith('blob:') || p.startsWith('http')) return false;
          const cached = voiceUrlCacheRef.current.get(p);
          if (cached && cached.expiresAt > now) return false;
          if (voiceUrlInFlightRef.current.has(p)) return false;
          return true;
        })
      )
    ).slice(-25);

    if (missing.length === 0) return;

    const batchPromise = client.storage
      .from('voice-notes')
      .createSignedUrls(missing, 3600)
      .then(({ data, error }) => {
        if (error || !data) return new Map<string, string>();
        const map = new Map<string, string>();
        const expiresAt = Date.now() + 45 * 60 * 1000;
        for (const item of data) {
          if (item.path && item.signedUrl) {
            voiceUrlCacheRef.current.set(item.path, { url: item.signedUrl, expiresAt });
            map.set(item.path, item.signedUrl);
          }
        }
        return map;
      })
      .catch(() => new Map<string, string>());

    for (const path of missing) {
      const perPath = batchPromise
        .then((map) => map.get(path) ?? null)
        .finally(() => {
          voiceUrlInFlightRef.current.delete(path);
        });
      voiceUrlInFlightRef.current.set(path, perPath);
    }

    await batchPromise;
  }, []);

  const sendVoiceMessage = async (
    spaceId: string,
    blob: Blob,
    durationSec: number,
    commitmentId?: string | null,
    replyToId?: string | null
  ): Promise<Result> => {
    const targetSpace = spaces.find((s) => s.id === spaceId);
    if (!targetSpace || (targetSpace.space_type !== 'couple' && targetSpace.space_type !== 'circle')) {
      return { success: false, message: 'Pick a shared couple or friend space first.' };
    }

    if (!blob || blob.size === 0) {
      return { success: false, message: 'Recording was empty. Please try again.' };
    }
    if (blob.size > 5 * 1024 * 1024) {
      return { success: false, message: 'Voice note is too large (max 5 MB).' };
    }

    let validCommitmentId: string | null = null;
    if (commitmentId) {
      const refEvent = commitments.find(
        (c) => c.id === commitmentId && c.space_id === targetSpace.id && c.visibility !== 'private'
      );
      if (refEvent) validCommitmentId = refEvent.id;
    }

    let validReplyToId: string | null = null;
    if (replyToId) {
      const refMsg = spaceMessages.find((m) => m.id === replyToId && m.space_id === targetSpace.id);
      if (refMsg) validReplyToId = refMsg.id;
    }

    const rawMime = (blob.type || 'audio/webm').split(';')[0].trim().toLowerCase();
    let baseMime = rawMime || 'audio/webm';
    if (baseMime === 'video/webm') baseMime = 'audio/webm';
    else if (baseMime === 'audio/m4a') baseMime = 'audio/x-m4a';
    else if (baseMime === 'audio/mp3') baseMime = 'audio/mpeg';

    const allowedMimes = new Set([
      'audio/webm',
      'audio/mp4',
      'audio/mpeg',
      'audio/ogg',
      'audio/wav',
      'audio/aac',
      'audio/x-m4a',
    ]);
    if (!allowedMimes.has(baseMime)) {
      baseMime = 'audio/webm';
    }

    let ext = 'webm';
    if (baseMime.includes('mp4') || baseMime.includes('m4a')) ext = 'mp4';
    else if (baseMime.includes('ogg')) ext = 'ogg';
    else if (baseMime.includes('mpeg')) ext = 'mp3';
    else if (baseMime.includes('wav')) ext = 'wav';
    else if (baseMime.includes('aac')) ext = 'aac';

    const safeSec = Math.max(1, Math.min(600, Math.round(durationSec)));
    const mins = Math.floor(safeSec / 60);
    const secs = String(safeSec % 60).padStart(2, '0');
    const contentLabel = `Voice note (${mins}:${secs})`;

    const msgId = generateUUID();
    const senderId = authUserId || currentUser.id;
    const localObjectUrl = URL.createObjectURL(blob);
    const isCloudSend = Boolean(cloud && authUserId && isValidUUID(targetSpace.id));
    const storagePath = isCloudSend ? `${targetSpace.id}/${senderId}/${msgId}.${ext}` : localObjectUrl;

    if (isCloudSend) {
      voiceUrlCacheRef.current.set(storagePath, {
        url: localObjectUrl,
        expiresAt: Date.now() + 45 * 60 * 1000,
      });
    }

    const newMsg: SpaceMessage = {
      id: msgId,
      space_id: targetSpace.id,
      sender_id: senderId,
      content: contentLabel,
      commitment_id: validCommitmentId,
      reply_to_id: validReplyToId,
      audio_path: storagePath,
      audio_duration: safeSec,
      seen_at: null,
      seen_by: null,
      created_at: new Date().toISOString(),
    };

    seenMessageIdsRef.current.add(newMsg.id);
    setSpaceMessages((prev) => {
      const next = [...prev, newMsg];
      saveState(STORAGE_KEYS.MESSAGES, next);
      return next;
    });

    if (isCloudSend && cloud && authUserId) {
      setSendingMessageIds((prev) => [...prev, msgId]);
      try {
        const { error: uploadError } = await cloud.storage
          .from('voice-notes')
          .upload(storagePath, blob, { contentType: baseMime, upsert: false });

        if (uploadError) {
          reportError('upload voice note', uploadError.message);
          setSpaceMessages((prev) => {
            const rolledBack = prev.filter((m) => m.id !== msgId);
            saveState(STORAGE_KEYS.MESSAGES, rolledBack);
            return rolledBack;
          });
          return { success: false, message: 'Could not upload voice note. Please try again.' };
        }

        const payload: Record<string, unknown> = {
          id: msgId,
          space_id: targetSpace.id,
          sender_id: authUserId,
          content: contentLabel,
          audio_path: storagePath,
          audio_duration: safeSec,
        };
        if (validCommitmentId && isValidUUID(validCommitmentId)) {
          payload.commitment_id = validCommitmentId;
        }
        if (validReplyToId && isValidUUID(validReplyToId)) {
          payload.reply_to_id = validReplyToId;
        }

        const { error: insertError } = await cloud.from('space_messages').insert(payload);
        if (insertError) {
          void cloud.storage.from('voice-notes').remove([storagePath]);
          reportError('send voice note', insertError.message);
          setSpaceMessages((prev) => {
            const rolledBack = prev.filter((m) => m.id !== msgId);
            saveState(STORAGE_KEYS.MESSAGES, rolledBack);
            return rolledBack;
          });
          return { success: false, message: 'Could not send voice note. Please try again.' };
        }
      } finally {
        setSendingMessageIds((prev) => prev.filter((id) => id !== msgId));
      }
    }

    return { success: true };
  };

  const toggleMessageReaction = (messageId: string, emoji: string) => {
    const cleanEmoji = emoji.trim();
    const uid = authUserId || currentUser.id;
    if (!messageId || !cleanEmoji || !uid) return;

    const applyToggle = (current: Record<string, string[]> | null | undefined): Record<string, string[]> => {
      const next: Record<string, string[]> = {};
      if (current && typeof current === 'object') {
        for (const [k, v] of Object.entries(current)) {
          if (Array.isArray(v) && v.length > 0) next[k] = [...v];
        }
      }
      const existing = next[cleanEmoji] || [];
      if (existing.includes(uid)) {
        const filtered = existing.filter((id) => id !== uid);
        if (filtered.length === 0) {
          delete next[cleanEmoji];
        } else {
          next[cleanEmoji] = filtered;
        }
      } else {
        next[cleanEmoji] = [...existing, uid];
      }
      return next;
    };

    setSpaceMessages((prev) => {
      const next = prev.map((m) =>
        m.id === messageId ? { ...m, reactions: applyToggle(m.reactions) } : m
      );
      saveState(STORAGE_KEYS.MESSAGES, next);
      return next;
    });

    if (cloud && isValidUUID(messageId)) {
      cloud
        .rpc('toggle_message_reaction', { p_message_id: messageId, p_emoji: cleanEmoji })
        .then(({ data, error }) => {
          if (error) {
            reportError('react to message', error.message);
            void loadTable('space_messages');
            return;
          }
          if (data && typeof data === 'object') {
            setSpaceMessages((prev) => {
              const next = prev.map((m) =>
                m.id === messageId ? { ...m, reactions: data as Record<string, string[]> } : m
              );
              saveState(STORAGE_KEYS.MESSAGES, next);
              return next;
            });
          }
        });
    }
  };

  const replaceMessageLocally = (id: string, patch: Partial<SpaceMessage>) => {
    setSpaceMessages((prev) => {
      const next = prev.map((m) => (m.id === id ? { ...m, ...patch } : m));
      saveState(STORAGE_KEYS.MESSAGES, next);
      return next;
    });
  };

  const editSpaceMessage = (id: string, content: string): Result => {
    const clean = content.trim();
    const target = spaceMessages.find((m) => m.id === id);
    if (!target) return { success: false, message: 'Message not found.' };
    if (!clean) return { success: false, message: 'Message cannot be empty.' };
    if (clean.length > 2000) return { success: false, message: 'Message is too long.' };
    if (!canEditMessage(target, currentUser.id)) {
      return { success: false, message: 'Messages can only be edited within 15 minutes.' };
    }
    if (clean === target.content) return { success: true };

    const previous = { content: target.content, edited_at: target.edited_at ?? null };
    replaceMessageLocally(id, { content: clean, edited_at: new Date().toISOString() });

    if (cloud && isValidUUID(id)) {
      cloud
        .rpc('edit_space_message', { p_message_id: id, p_content: clean })
        .then(({ data, error }) => {
          if (error) {
            replaceMessageLocally(id, previous);
            reportError('edit message', error.message);
            return;
          }
          if (data && typeof data === 'object' && 'id' in data) {
            replaceMessageLocally(id, data as SpaceMessage);
          }
        });
    }
    return { success: true };
  };

  const deleteSpaceMessage = (id: string) => {
    const target = spaceMessages.find((m) => m.id === id);
    if (!target || target.deleted_at) return;
    // "Delete for everyone": keep a placeholder so replies and flow stay intact
    replaceMessageLocally(id, {
      content: DELETED_MESSAGE_TEXT,
      deleted_at: new Date().toISOString(),
      audio_path: null,
      audio_duration: null,
      commitment_id: null,
      reactions: {},
      snap_path: null,
    });
    if (cloud && target.is_snap && target.snap_path && !target.snap_path.startsWith('blob:')) {
      void cloud.storage.from('snaps').remove([target.snap_path]);
    }
    if (target?.audio_path) {
      const cached = voiceUrlCacheRef.current.get(target.audio_path);
      if (cached?.url.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(cached.url);
        } catch {
          // ignore
        }
      }
      voiceUrlCacheRef.current.delete(target.audio_path);
      if (cloud && !target.audio_path.startsWith('blob:')) {
        cloud.storage.from('voice-notes').remove([target.audio_path]).then(() => {});
      }
    }
    if (cloud && isValidUUID(id)) {
      const client = cloud;
      client.rpc('delete_space_message', { p_message_id: id }).then(({ error }) => {
        if (!error) return;
        const fnMissing =
          error.code === 'PGRST202' || /delete_space_message/i.test(error.message || '');
        if (fnMissing) {
          // Older database without the RPC: fall back to a hard delete
          persist('delete message', 'space_messages', client.from('space_messages').delete().eq('id', id));
          return;
        }
        reportError('delete message', error.message);
        void loadTable('space_messages');
      });
    }
  };

  const sendSnap = async (spaceId: string, image: Blob, replyToId?: string | null): Promise<Result> => {
    const targetSpace = spaces.find((s) => s.id === spaceId);
    if (!targetSpace || (targetSpace.space_type !== 'couple' && targetSpace.space_type !== 'circle')) {
      return { success: false, message: 'Pick a shared couple or friend space first.' };
    }
    if (!image || image.size === 0) {
      return { success: false, message: 'That photo was empty. Please try another.' };
    }
    if (image.size > SNAP_MAX_BYTES) {
      return { success: false, message: 'Snap is too large. Please try another photo.' };
    }

    let validReplyToId: string | null = null;
    if (replyToId) {
      const refMsg = spaceMessages.find((m) => m.id === replyToId && m.space_id === targetSpace.id);
      if (refMsg) validReplyToId = refMsg.id;
    }

    const msgId = generateUUID();
    const senderId = authUserId || currentUser.id;
    const isCloudSend = Boolean(cloud && authUserId && isValidUUID(targetSpace.id));
    const storagePath = isCloudSend
      ? `${targetSpace.id}/${senderId}/${msgId}.jpg`
      : URL.createObjectURL(image);

    const newMsg: SpaceMessage = {
      id: msgId,
      space_id: targetSpace.id,
      sender_id: senderId,
      content: SNAP_MESSAGE_TEXT,
      reply_to_id: validReplyToId,
      is_snap: true,
      snap_path: storagePath,
      snap_viewed_by: [],
      seen_at: null,
      seen_by: null,
      created_at: new Date().toISOString(),
    };

    seenMessageIdsRef.current.add(newMsg.id);
    setSpaceMessages((prev) => {
      const next = [...prev, newMsg];
      saveState(STORAGE_KEYS.MESSAGES, next);
      return next;
    });

    if (!isCloudSend || !cloud || !authUserId) return { success: true };

    const rollBack = () => {
      setSpaceMessages((prev) => {
        const rolledBack = prev.filter((m) => m.id !== msgId);
        saveState(STORAGE_KEYS.MESSAGES, rolledBack);
        return rolledBack;
      });
    };

    setSendingMessageIds((prev) => [...prev, msgId]);
    try {
      const { error: uploadError } = await cloud.storage
        .from('snaps')
        .upload(storagePath, image, { contentType: 'image/jpeg', upsert: false });
      if (uploadError) {
        reportError('upload snap', uploadError.message);
        rollBack();
        return { success: false, message: 'Could not upload the snap. Please try again.' };
      }

      const payload: Record<string, unknown> = {
        id: msgId,
        space_id: targetSpace.id,
        sender_id: authUserId,
        content: SNAP_MESSAGE_TEXT,
        is_snap: true,
        snap_path: storagePath,
      };
      if (validReplyToId && isValidUUID(validReplyToId)) payload.reply_to_id = validReplyToId;

      const { error: insertError } = await cloud.from('space_messages').insert(payload);
      if (insertError) {
        void cloud.storage.from('snaps').remove([storagePath]);
        reportError('send snap', insertError.message);
        rollBack();
        return { success: false, message: 'Could not send the snap. Please try again.' };
      }
    } finally {
      setSendingMessageIds((prev) => prev.filter((id) => id !== msgId));
    }
    return { success: true };
  };

  const openSnap = async (
    messageId: string
  ): Promise<{ success: boolean; url?: string; message?: string }> => {
    const target = spaceMessages.find((m) => m.id === messageId);
    const uid = authUserId || currentUser.id;
    if (!target || !target.is_snap) return { success: false, message: 'Snap not found.' };
    if (!target.snap_path) return { success: false, message: 'This snap has disappeared.' };
    if ((target.snap_viewed_by || []).includes(uid)) {
      return { success: false, message: 'You already opened this snap.' };
    }

    const markViewedLocally = (cleared: boolean) => {
      replaceMessageLocally(messageId, {
        snap_viewed_by: [...(target.snap_viewed_by || []), uid],
        ...(cleared ? { snap_path: null, snap_cleared_at: new Date().toISOString() } : {}),
      });
    };

    // Demo / offline snaps live in a local object URL
    if (target.snap_path.startsWith('blob:') || !cloud || !isValidUUID(messageId)) {
      markViewedLocally(false);
      return { success: true, url: target.snap_path };
    }

    // Download first so the photo is safe in memory before the file is removed
    const { data: file, error: downloadError } = await cloud.storage
      .from('snaps')
      .download(target.snap_path);
    if (downloadError || !file) {
      void loadTable('space_messages');
      return { success: false, message: 'This snap has disappeared.' };
    }
    const url = URL.createObjectURL(file);

    const { data, error } = await cloud.rpc('open_space_snap', { p_message_id: messageId });
    if (error) {
      URL.revokeObjectURL(url);
      reportError('open snap', error.message);
      return { success: false, message: 'Could not open the snap. Please try again.' };
    }
    const result = (data || {}) as { status?: string; path?: string | null; cleanup?: boolean };
    if (result.status !== 'opened') {
      URL.revokeObjectURL(url);
      markViewedLocally(result.status === 'gone');
      return {
        success: false,
        message: result.status === 'already_opened' ? 'You already opened this snap.' : 'This snap has disappeared.',
      };
    }

    markViewedLocally(Boolean(result.cleanup));
    if (result.cleanup && result.path) {
      void cloud.storage.from('snaps').remove([result.path]);
    }
    return { success: true, url };
  };

  const expireOldSnaps = async (spaceId: string) => {
    if (!cloud || !isValidUUID(spaceId)) return;
    const { data, error } = await cloud.rpc('expire_space_snaps', { p_space_id: spaceId });
    if (error) return; // older database or transient error: harmless, try again next time
    const paths = Array.isArray(data) ? (data as string[]).filter(Boolean) : [];
    if (paths.length === 0) return;
    await cloud.storage.from('snaps').remove(paths);
    void loadTable('space_messages');
  };

  const markChatSeen = useCallback(() => {
    const now = new Date().toISOString();
    setLastSeenChatAt(now);
    saveState(STORAGE_KEYS.LAST_SEEN_CHAT, now);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const markSpaceMessagesSeen = useCallback(
    (spaceId: string) => {
      const uid = userIdRef.current || currentUser.id;
      if (!spaceId || !uid) return;

      const hasUnseen = spaceMessages.some(
        (m) => m.space_id === spaceId && m.sender_id !== uid && !m.seen_at
      );

      if (hasUnseen) {
        const now = new Date().toISOString();
        setSpaceMessages((prev) => {
          const next = prev.map((m) =>
            m.space_id === spaceId && m.sender_id !== uid && !m.seen_at
              ? { ...m, seen_at: now, seen_by: uid }
              : m
          );
          saveState(STORAGE_KEYS.MESSAGES, next);
          return next;
        });

        if (cloud && isValidUUID(spaceId)) {
          cloud.rpc('mark_space_messages_seen', { p_space_id: spaceId }).then(({ error }) => {
            if (error && !error.message.includes('does not exist')) {
              console.error('[synk] mark seen:', error.message);
            }
          });
        }
      }

      // Also mark unread 'message' notifications for this space as read
      const unreadMsgNotifs = notifications.filter(
        (n) => !n.is_read && n.type === 'message' && n.space_id === spaceId
      );
      if (unreadMsgNotifs.length > 0) {
        setNotifications((prev) => {
          const next = prev.map((n) =>
            !n.is_read && n.type === 'message' && n.space_id === spaceId
              ? { ...n, is_read: true }
              : n
          );
          saveState(STORAGE_KEYS.NOTIFICATIONS, next);
          return next;
        });
        if (cloud && authUserId && isValidUUID(spaceId)) {
          cloud
            .from('notifications')
            .update({ is_read: true })
            .eq('user_id', authUserId)
            .eq('type', 'message')
            .eq('space_id', spaceId)
            .eq('is_read', false)
            .then(() => {});
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [spaceMessages, notifications, cloud, authUserId, currentUser.id]
  );

  const refreshMessages = useCallback(async () => {
    await Promise.all([loadSpaces(), loadTable('space_messages'), loadTable('notifications')]);
  }, [loadSpaces, loadTable]);

  const refreshNotifications = useCallback(async () => {
    await Promise.all([loadSpaces(), loadTable('notifications'), loadInvites(), loadTable('commitments')]);
  }, [loadSpaces, loadTable, loadInvites]);

  // ------------------------------------------------------------------
  // Strictly Private Personal Notes (user-only, never shared)
  // ------------------------------------------------------------------
  const addPersonalNote = (title: string, content: string, isPinned = false): Result => {
    const cleanTitle = title.trim();
    const cleanContent = content.trim();
    if (!cleanTitle && !cleanContent) {
      return { success: false, message: 'Write a title or note first.' };
    }

    const now = new Date().toISOString();
    const ownerId = authUserId || currentUser.id;
    const newNote: PersonalNote = {
      id: generateUUID(),
      user_id: ownerId,
      title: cleanTitle,
      content: cleanContent,
      is_pinned: isPinned,
      created_at: now,
      updated_at: now,
    };

    const updated = [newNote, ...personalNotes];
    setPersonalNotes(updated);
    saveState(STORAGE_KEYS.NOTES, updated);

    if (cloud && authUserId) {
      persist(
        'save note',
        'personal_notes',
        cloud.from('personal_notes').insert({
          id: newNote.id,
          user_id: authUserId,
          title: cleanTitle,
          content: cleanContent,
          is_pinned: isPinned,
          updated_at: now,
        })
      );
    }
    return { success: true };
  };

  const updatePersonalNote = (
    id: string,
    updates: Partial<Pick<PersonalNote, 'title' | 'content' | 'is_pinned'>>
  ) => {
    const now = new Date().toISOString();
    const payload = { ...updates, updated_at: now };
    const updated = personalNotes.map((n) => (n.id === id ? { ...n, ...payload } : n));
    setPersonalNotes(updated);
    saveState(STORAGE_KEYS.NOTES, updated);
    if (cloud && isValidUUID(id)) {
      persist(
        'update note',
        'personal_notes',
        cloud.from('personal_notes').update(pick<PersonalNote>(payload, NOTE_COLS)).eq('id', id)
      );
    }
  };

  const deletePersonalNote = (id: string) => {
    const updated = personalNotes.filter((n) => n.id !== id);
    setPersonalNotes(updated);
    saveState(STORAGE_KEYS.NOTES, updated);
    if (cloud && isValidUUID(id)) {
      persist('delete note', 'personal_notes', cloud.from('personal_notes').delete().eq('id', id));
    }
  };

  // ------------------------------------------------------------------
  // Notifications
  // ------------------------------------------------------------------
  const markNotificationRead = (id: string) => {
    const target = notifications.find((n) => n.id === id);
    if (!target || target.is_read) return;
    const updated = notifications.map((n) => (n.id === id ? { ...n, is_read: true } : n));
    setNotifications(updated);
    saveState(STORAGE_KEYS.NOTIFICATIONS, updated);
    if (cloud && isValidUUID(id)) {
      persist('mark notification read', 'notifications', cloud.from('notifications').update({ is_read: true }).eq('id', id));
    }
  };

  const markAllNotificationsRead = () => {
    const hasUnread = notifications.some((n) => !n.is_read);
    if (!hasUnread) return;
    const updated = notifications.map((n) => ({ ...n, is_read: true }));
    setNotifications(updated);
    saveState(STORAGE_KEYS.NOTIFICATIONS, updated);
    if (cloud && authUserId) {
      persist(
        'mark all notifications read',
        'notifications',
        cloud.from('notifications').update({ is_read: true }).eq('user_id', authUserId).eq('is_read', false)
      );
    }
  };

  const deleteNotification = (id: string) => {
    const updated = notifications.filter((n) => n.id !== id);
    setNotifications(updated);
    saveState(STORAGE_KEYS.NOTIFICATIONS, updated);
    if (cloud && isValidUUID(id)) {
      persist('delete notification', 'notifications', cloud.from('notifications').delete().eq('id', id));
    }
  };

  const clearReadNotifications = () => {
    const updated = notifications.filter((n) => !n.is_read);
    setNotifications(updated);
    saveState(STORAGE_KEYS.NOTIFICATIONS, updated);
    if (cloud && authUserId) {
      persist(
        'clear notifications',
        'notifications',
        cloud.from('notifications').delete().eq('user_id', authUserId).eq('is_read', true)
      );
    }
  };

  const activeUid = authUserId || currentUser.id;
  const unreadMessageCount = spaceMessages.filter(
    (m) => m.sender_id !== activeUid && (!lastSeenChatAt || m.created_at > lastSeenChatAt)
  ).length;

  const pendingBookingsCount = commitments.filter(
    (c) => c.source === 'booking' && c.status === 'pending'
  ).length;
  const unreadStoredNotifications = notifications.filter((n) => !n.is_read).length;
  const hasUnreadInviteNotif = notifications.some((n) => !n.is_read && n.type === 'invite');
  const hasUnreadBookingNotif = notifications.some((n) => !n.is_read && n.type === 'booking');
  const unreadNotificationCount =
    unreadStoredNotifications +
    (pendingInvites.length > 0 && !hasUnreadInviteNotif ? pendingInvites.length : 0) +
    (pendingBookingsCount > 0 && !hasUnreadBookingNotif ? pendingBookingsCount : 0);

  // ------------------------------------------------------------------
  // Availability (own view; the public page uses the get_public_busy_slots RPC)
  // ------------------------------------------------------------------
  const getUserBusySlots = (dateStr: string) => {
    const dayStart = new Date(`${dateStr}T00:00:00`).getTime();
    const dayEnd = new Date(`${dateStr}T23:59:59.999`).getTime();
    return commitments
      .filter((c) => {
        const start = new Date(c.start_time).getTime();
        const end = new Date(c.end_time).getTime();
        return start <= dayEnd && end >= dayStart && (c.status === 'locked' || c.status === 'pending');
      })
      .map((c) => ({ start: c.start_time, end: c.end_time, status: 'BUSY' as const }));
  };

  const defaultSpaceId = resolveDefaultSpaceId(spaces, preferredDefaultSpaceId);

  return (
    <SynkContext.Provider
      value={{
        currentUser,
        isAuthenticated,
        isAuthReady,
        needsOnboarding,
        hasHadAccount,
        isDemoMode,
        lastSyncError,
        clearLastSyncError,
        enterDemoMode,
        completeOnboarding,
        spaces,
        spaceMembers,
        getSpacePartnerName,
        activePartnerName,
        activeSpaceId,
        setActiveSpaceId: handleSetActiveSpaceId,
        defaultSpaceId,
        setDefaultSpaceId: handleSetDefaultSpaceId,
        activeSpace,
        commitments,
        restockItems,
        quickShoppingItems,
        mealPlans,
        wishlistItems,
        budgetPlans,
        budgetItems,
        spaceMessages,
        sendingMessageIds,
        personalNotes,
        notifications,
        incomingPopup,
        dismissIncomingPopup,
        soundEnabled,
        toggleSoundEnabled,
        unreadMessageCount,
        unreadNotificationCount,
        streakCount,
        updateUser,
        updateSpace,
        signOut,
        addCommitment,
        updateCommitment,
        deleteCommitment,
        toggleCommitmentStatus,
        addRestockItem,
        toggleRestockLow,
        toggleRestockComplete,
        updateRestockItem,
        deleteRestockItem,
        addQuickShoppingItem,
        addQuickShoppingItems,
        toggleQuickShoppingItem,
        updateQuickShoppingItem,
        deleteQuickShoppingItem,
        clearCheckedQuickItems,
        addMealPlan,
        addMealPlans,
        updateMealPlan,
        deleteMealPlan,
        addWishlistItem,
        updateWishlistItem,
        deleteWishlistItem,
        contributeToWishlist,
        addBudgetPlan,
        updateBudgetPlan,
        deleteBudgetPlan,
        addBudgetItem,
        updateBudgetItem,
        toggleBudgetItemPaid,
        deleteBudgetItem,
        sendSpaceMessage,
        sendVoiceMessage,
        getVoiceNoteUrl,
        prefetchVoiceNoteUrls,
        toggleMessageReaction,
        deleteSpaceMessage,
        editSpaceMessage,
        sendSnap,
        openSnap,
        expireOldSnaps,
        markChatSeen,
        markSpaceMessagesSeen,
        refreshMessages,
        refreshNotifications,
        refreshSpaces: loadSpaces,
        addPersonalNote,
        updatePersonalNote,
        deletePersonalNote,
        markNotificationRead,
        markAllNotificationsRead,
        deleteNotification,
        clearReadNotifications,
        pendingInvites,
        acceptSpaceInvite,
        declineSpaceInvite,
        leaveSpace,
        deleteSpace,
        removeSpaceMember,
        joinSpaceByCode,
        inviteUserByUsername,
        createSpace,
        getUserBusySlots,
      }}
    >
      {children}
    </SynkContext.Provider>
  );
}

export function useSynk() {
  const context = useContext(SynkContext);
  if (!context) {
    throw new Error('useSynk must be used within a SynkProvider');
  }
  return context;
}
