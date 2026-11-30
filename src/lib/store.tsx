'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  Space,
  Commitment,
  RestockItem,
  MealPlan,
  WishlistItem,
  Profile,
  ConflictAlert,
  PendingInvite,
  SpaceMember,
} from '@/types';
import { INITIAL_USER, INITIAL_SPACES, INITIAL_COMMITMENTS, INITIAL_RESTOCK, INITIAL_MEALS, INITIAL_WISHLIST } from './mock-data';
import { checkCommitmentClash } from './clash-detector';
import { supabase, isSupabaseConfigured } from './supabase/client';
import { rpcErrorMessage } from './rpc-errors';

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
  activeSpace: Space | undefined;
  commitments: Commitment[];
  restockItems: RestockItem[];
  mealPlans: MealPlan[];
  wishlistItems: WishlistItem[];
  streakCount: number;
  /** Demo mode only. In Supabase mode sign-in happens through supabase.auth and this is a no-op. */
  enterDemoMode: (profile?: Partial<Profile>) => void;
  completeOnboarding: (input: OnboardingInput) => Promise<Result>;
  updateUser: (profile: Partial<Profile>) => Promise<Result>;
  updateSpace: (id: string, updates: Partial<Space>) => Promise<Result>;
  signOut: () => Promise<void>;
  addCommitment: (commitment: Omit<Commitment, 'id' | 'user_id'>, force?: boolean) => { success: boolean; conflict?: ConflictAlert; message?: string };
  updateCommitment: (id: string, updates: Partial<Commitment>) => void;
  deleteCommitment: (id: string) => void;
  toggleCommitmentStatus: (id: string) => void;
  addRestockItem: (item: Omit<RestockItem, 'id'>) => Result;
  toggleRestockLow: (id: string) => void;
  toggleRestockComplete: (id: string) => void;
  updateRestockItem: (id: string, updates: Partial<RestockItem>) => void;
  deleteRestockItem: (id: string) => void;
  addMealPlan: (meal: Omit<MealPlan, 'id'>) => Result;
  updateMealPlan: (id: string, updates: Partial<MealPlan>) => void;
  deleteMealPlan: (id: string) => void;
  addWishlistItem: (item: Omit<WishlistItem, 'id'>) => Result;
  updateWishlistItem: (id: string, updates: Partial<WishlistItem>) => void;
  deleteWishlistItem: (id: string) => void;
  contributeToWishlist: (id: string, amount: number) => void;
  pendingInvites: PendingInvite[];
  acceptSpaceInvite: (invitationId: string) => Promise<Result>;
  declineSpaceInvite: (invitationId: string) => Promise<Result>;
  leaveSpace: (spaceId: string) => Promise<Result>;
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
  MEALS: 'synk_meals_v3',
  WISHLIST: 'synk_wishlist_v3',
  ACTIVE_SPACE: 'synk_active_space_v3',
  DEMO_SESSION: 'synk_demo_session_v3',
  HAS_ACCOUNT: 'synk_has_account_v2',
};

const LEGACY_KEYS = [
  'synk_commitments_v1', 'synk_restock_v1', 'synk_meals_v1', 'synk_wishlist_v1', 'synk_spaces_v1', 'synk_active_space_v1',
  'synk_user_v2', 'synk_spaces_v2', 'synk_commitments_v2', 'synk_restock_v2', 'synk_meals_v2', 'synk_wishlist_v2',
  'synk_active_space_v2', 'synk_auth_session_v2', 'synk_confirmed_spaces_v1',
];

// Columns the client is allowed to write, per table (prevents sending UI-only fields or ids)
const COMMITMENT_COLS = ['title', 'notes', 'location', 'start_time', 'end_time', 'status', 'visibility', 'category', 'space_id', 'reminder', 'partner_approved'] as const;
const RESTOCK_COLS = ['name', 'category', 'quantity', 'is_low', 'is_completed', 'space_id'] as const;
const MEAL_COLS = ['plan_date', 'meal_type', 'title', 'notes', 'space_id'] as const;
const WISHLIST_COLS = ['title', 'url', 'target_amount', 'current_amount', 'frequency', 'target_date', 'cooling_hours', 'cooling_until', 'is_purchased', 'space_id'] as const;
const PROFILE_COLS = ['full_name', 'username', 'avatar_url', 'tagline'] as const;
const SPACE_COLS = ['name', 'partner_name'] as const;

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
  const [activeSpaceId, setActiveSpaceId] = useState<string>(isDemoMode ? 'space-couple' : '');
  const [commitments, setCommitments] = useState<Commitment[]>(INITIAL_COMMITMENTS);
  const [restockItems, setRestockItems] = useState<RestockItem[]>(INITIAL_RESTOCK);
  const [mealPlans, setMealPlans] = useState<MealPlan[]>(INITIAL_MEALS);
  const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>(INITIAL_WISHLIST);
  const [pendingInvites, setPendingInvites] = useState<PendingInvite[]>([]);

  const userIdRef = useRef<string | null>(null);
  const cloud = isSupabaseConfigured && supabase && isAuthenticated && authUserId ? supabase : null;

  // ------------------------------------------------------------------
  // Local cache (namespaced per user so one account never sees another's data)
  // ------------------------------------------------------------------
  const cacheKey = (base: string, uid: string | null = userIdRef.current) =>
    isDemoMode ? base : uid ? `${base}:${uid}` : null;

  const saveState = (base: string, data: unknown) => {
    const key = cacheKey(base);
    if (!key) return;
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch {
      // storage full / private mode
    }
  };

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
    setCommitments([]);
    setRestockItems([]);
    setMealPlans([]);
    setWishlistItems([]);
    setPendingInvites([]);
    setLastSyncError(null);
  };

  const hydrateFromCache = (uid: string | null) => {
    const u = readCache<Profile>(STORAGE_KEYS.USER, uid);
    const sp = readCache<Space[]>(STORAGE_KEYS.SPACES, uid);
    const cm = readCache<Commitment[]>(STORAGE_KEYS.COMMITMENTS, uid);
    const rs = readCache<RestockItem[]>(STORAGE_KEYS.RESTOCK, uid);
    const ml = readCache<MealPlan[]>(STORAGE_KEYS.MEALS, uid);
    const wl = readCache<WishlistItem[]>(STORAGE_KEYS.WISHLIST, uid);
    const as = readCache<string>(STORAGE_KEYS.ACTIVE_SPACE, uid);
    if (u) setCurrentUser(u);
    if (sp) setSpaces(sp);
    if (cm) setCommitments(cm);
    if (rs) setRestockItems(rs);
    if (ml) setMealPlans(ml);
    if (wl) setWishlistItems(wl);
    if (as) setActiveSpaceId(as);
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

  const loadTable = useCallback(async (table: 'commitments' | 'restock_items' | 'meal_plans' | 'wishlist_items') => {
    const client = supabase;
    if (!client || !userIdRef.current) return;
    const order: Record<string, [string, boolean]> = {
      commitments: ['start_time', true],
      restock_items: ['created_at', false],
      meal_plans: ['plan_date', true],
      wishlist_items: ['created_at', false],
    };
    const [col, asc] = order[table];
    const { data, error } = await client.from(table).select('*').order(col, { ascending: asc });
    if (error) return reportError(`load ${table}`, error.message);
    const rows = data ?? [];
    if (table === 'commitments') { setCommitments(rows as Commitment[]); saveState(STORAGE_KEYS.COMMITMENTS, rows); }
    if (table === 'restock_items') { setRestockItems(rows as RestockItem[]); saveState(STORAGE_KEYS.RESTOCK, rows); }
    if (table === 'meal_plans') { setMealPlans(rows as MealPlan[]); saveState(STORAGE_KEYS.MEALS, rows); }
    if (table === 'wishlist_items') { setWishlistItems(rows as WishlistItem[]); saveState(STORAGE_KEYS.WISHLIST, rows); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadSpaces = useCallback(async () => {
    const client = supabase;
    const uid = userIdRef.current;
    if (!client || !uid) return;
    // Load spaces the user belongs to, and load members (joined with profiles) across them
    const [spacesRes, membersRes] = await Promise.all([
      client
        .from('space_members')
        .select('spaces(id, name, space_type, invite_code, created_by, partner_name)')
        .eq('user_id', uid),
      client
        .from('space_members')
        .select('space_id, user_id, role, profiles(id, full_name, username)'),
    ]);
    let rawSpacesData = spacesRes.data;
    if (spacesRes.error) {
      if (spacesRes.error.message.includes('partner_name')) {
        const retryRes = await client
          .from('space_members')
          .select('spaces(id, name, space_type, invite_code, created_by)')
          .eq('user_id', uid);
        if (retryRes.error) return reportError('load spaces', retryRes.error.message);
        rawSpacesData = retryRes.data as unknown as typeof spacesRes.data;
      } else {
        return reportError('load spaces', spacesRes.error.message);
      }
    }

    type MemberRow = {
      space_id: string;
      user_id: string;
      role: string;
      profiles: { id: string; full_name: string | null; username: string } | null;
    };
    const loadedMembers: SpaceMember[] = ((membersRes.data ?? []) as unknown as MemberRow[]).map((r) => ({
      space_id: r.space_id,
      user_id: r.user_id,
      role: r.role,
      full_name: r.profiles?.full_name ?? null,
      username: r.profiles?.username ?? '',
    }));
    setSpaceMembers(loadedMembers);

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
    setActiveSpaceId((prev) => {
      if (prev === 'all' || rows.some((s) => s.id === prev)) return prev;
      const next = rows[0]?.id ?? '';
      saveState(STORAGE_KEYS.ACTIVE_SPACE, next);
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      setCurrentUser(data as Profile);
      saveState(STORAGE_KEYS.USER, data);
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
      loadTable('meal_plans'),
      loadTable('wishlist_items'),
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

  // Realtime: only while signed in; RLS filters what each client receives
  useEffect(() => {
    const client = supabase;
    if (!client || !authUserId || isDemoMode) return;

    const channel: RealtimeChannel = client
      .channel(`synk-db-sync:${authUserId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'commitments' }, () => void loadTable('commitments'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'restock_items' }, () => void loadTable('restock_items'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'meal_plans' }, () => void loadTable('meal_plans'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'wishlist_items' }, () => void loadTable('wishlist_items'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'space_members' }, () => void loadSpaces())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'space_invitations' }, () => void loadInvites())
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [authUserId, loadTable, loadSpaces, loadInvites]);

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
    setActiveSpaceId(id);
    saveState(STORAGE_KEYS.ACTIVE_SPACE, id);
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
      return { success: false, message: 'Only the space owner can rename it.' };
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
    return created;
  };

  const acceptSpaceInvite = async (invitationId: string): Promise<Result> => {
    if (!cloud) return { success: false, message: 'Sign in to accept invites.' };
    const { data, error } = await cloud.rpc('respond_to_invitation', { p_invitation_id: invitationId, p_accept: true });
    if (error) return { success: false, message: rpcErrorMessage(error) };
    setPendingInvites((prev) => prev.filter((i) => i.id !== invitationId));
    await Promise.all([loadSpaces(), loadTable('commitments'), loadTable('restock_items'), loadTable('meal_plans'), loadTable('wishlist_items')]);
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

  const joinSpaceByCode = async (code: string): Promise<Result> => {
    if (!cloud) return { success: false, message: 'Sign in to join a space.' };
    const { data, error } = await cloud.rpc('join_space_by_code', { p_code: code });
    if (error) return { success: false, message: rpcErrorMessage(error) };
    await loadSpaces();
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
    table: 'commitments' | 'restock_items' | 'meal_plans' | 'wishlist_items',
    op: PromiseLike<{ error: { message: string } | null }>
  ) => {
    op.then(({ error }) => {
      if (error) {
        reportError(label, error.message);
        void loadTable(table);
      }
    });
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
  ): { success: boolean; conflict?: ConflictAlert; message?: string } => {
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
      persist('add commitment', 'commitments', cloud.from('commitments').insert({
        id: newCommitment.id,
        user_id: authUserId,
        streak_count: newCommitment.streak_count || 0,
        ...pick<Commitment>(newCommitment, COMMITMENT_COLS),
      }));
    }
    return { success: true };
  };

  const updateCommitment = (id: string, updates: Partial<Commitment>) => {
    const updated = commitments.map((c) => (c.id === id ? { ...c, ...updates } : c));
    setCommitments(updated);
    saveState(STORAGE_KEYS.COMMITMENTS, updated);
    if (cloud && isValidUUID(id)) {
      persist('update commitment', 'commitments', cloud.from('commitments').update(pick<Commitment>(updates, COMMITMENT_COLS)).eq('id', id));
    }
  };

  const deleteCommitment = (id: string) => {
    const updated = commitments.filter((c) => c.id !== id);
    setCommitments(updated);
    saveState(STORAGE_KEYS.COMMITMENTS, updated);
    if (cloud && isValidUUID(id)) {
      persist('delete commitment', 'commitments', cloud.from('commitments').delete().eq('id', id));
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
    const updated = [newItem, ...restockItems];
    setRestockItems(updated);
    saveState(STORAGE_KEYS.RESTOCK, updated);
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
        activeSpace,
        commitments,
        restockItems,
        mealPlans,
        wishlistItems,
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
        addMealPlan,
        updateMealPlan,
        deleteMealPlan,
        addWishlistItem,
        updateWishlistItem,
        deleteWishlistItem,
        contributeToWishlist,
        pendingInvites,
        acceptSpaceInvite,
        declineSpaceInvite,
        leaveSpace,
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
