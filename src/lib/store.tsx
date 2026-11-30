'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { Space, Commitment, RestockItem, MealPlan, WishlistItem, Profile, ConflictAlert } from '@/types';
import { INITIAL_USER, INITIAL_SPACES, INITIAL_COMMITMENTS, INITIAL_RESTOCK, INITIAL_MEALS, INITIAL_WISHLIST } from './mock-data';
import { checkCommitmentClash } from './clash-detector';
import { supabase, isSupabaseConfigured } from './supabase/client';

interface SynkContextType {
  currentUser: Profile;
  isAuthenticated: boolean;
  isAuthReady: boolean;
  hasHadAccount: boolean;
  spaces: Space[];
  activeSpaceId: string;
  setActiveSpaceId: (id: string) => void;
  activeSpace: Space | undefined;
  commitments: Commitment[];
  restockItems: RestockItem[];
  mealPlans: MealPlan[];
  wishlistItems: WishlistItem[];
  streakCount: number;
  loginSuccess: (profileUpdates?: Partial<Profile>, isNewUser?: boolean) => void;
  updateUser: (profile: Partial<Profile>) => void;
  updateSpace: (id: string, updates: Partial<Space>) => void;
  signOut: () => Promise<void>;
  addCommitment: (commitment: Omit<Commitment, 'id' | 'user_id'>, force?: boolean) => { success: boolean; conflict?: ConflictAlert };
  updateCommitment: (id: string, updates: Partial<Commitment>) => void;
  deleteCommitment: (id: string) => void;
  toggleCommitmentStatus: (id: string) => void;
  addRestockItem: (item: Omit<RestockItem, 'id'>) => void;
  toggleRestockLow: (id: string) => void;
  toggleRestockComplete: (id: string) => void;
  updateRestockItem: (id: string, updates: Partial<RestockItem>) => void;
  deleteRestockItem: (id: string) => void;
  addMealPlan: (meal: Omit<MealPlan, 'id'>) => void;
  updateMealPlan: (id: string, updates: Partial<MealPlan>) => void;
  deleteMealPlan: (id: string) => void;
  addWishlistItem: (item: Omit<WishlistItem, 'id'>) => void;
  updateWishlistItem: (id: string, updates: Partial<WishlistItem>) => void;
  deleteWishlistItem: (id: string) => void;
  contributeToWishlist: (id: string, amount: number) => void;
  pendingInvites: Space[];
  acceptSpaceInvite: (spaceId: string) => void;
  declineSpaceInvite: (spaceId: string) => Promise<void>;
  inviteUserByUsername: (username: string, spaceId: string) => Promise<{ success: boolean; message: string }>;
  createSpace: (name: string, spaceType: 'couple' | 'circle', partnerName?: string) => Space;
  getUserBusySlots: (dateStr: string) => { start: string; end: string; status: 'BUSY' }[];
}

const SynkContext = createContext<SynkContextType | null>(null);

const STORAGE_KEYS = {
  USER: 'synk_user_v2',
  SPACES: 'synk_spaces_v2',
  COMMITMENTS: 'synk_commitments_v2',
  RESTOCK: 'synk_restock_v2',
  MEALS: 'synk_meals_v2',
  WISHLIST: 'synk_wishlist_v2',
  ACTIVE_SPACE: 'synk_active_space_v2',
  AUTH_SESSION: 'synk_auth_session_v2',
  HAS_ACCOUNT: 'synk_has_account_v2',
};

// 14 days of total inactivity expires the session for security
const INACTIVITY_TIMEOUT_MS = 14 * 24 * 60 * 60 * 1000;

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

export function SynkProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<Profile>(INITIAL_USER);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isAuthReady, setIsAuthReady] = useState<boolean>(false);
  const [hasHadAccount, setHasHadAccount] = useState<boolean>(false);
  const [spaces, setSpaces] = useState<Space[]>(INITIAL_SPACES);
  const [activeSpaceId, setActiveSpaceId] = useState<string>('space-couple');
  const [commitments, setCommitments] = useState<Commitment[]>(INITIAL_COMMITMENTS);
  const [restockItems, setRestockItems] = useState<RestockItem[]>(INITIAL_RESTOCK);
  const [mealPlans, setMealPlans] = useState<MealPlan[]>(INITIAL_MEALS);
  const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>(INITIAL_WISHLIST);

  // Helper to resolve space_id to an active valid UUID space
  const resolveSpaceId = (preferredId?: string): string => {
    if (preferredId && isValidUUID(preferredId)) return preferredId;
    if (activeSpaceId && isValidUUID(activeSpaceId)) return activeSpaceId;
    const validSpace = spaces.find((s) => isValidUUID(s.id));
    if (validSpace) return validSpace.id;
    return preferredId || activeSpaceId || 'space-couple';
  };

  // Synchronize all user data from Supabase Cloud
  const loadAllCloudData = async (userId: string) => {
    const client = supabase;
    if (!isSupabaseConfigured || !client) return;

    try {
      // 1. Profile
      const { data: profile } = await client
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (profile) {
        const userObj: Profile = {
          id: profile.id,
          username: profile.username || 'user',
          full_name: profile.full_name || 'User',
          avatar_url: profile.avatar_url,
          tagline: profile.tagline || 'Living intentionally',
          created_at: profile.created_at || new Date().toISOString(),
        };
        setCurrentUser(userObj);
        saveState(STORAGE_KEYS.USER, userObj);
      }

      // 2. Spaces
      const { data: cloudSpaces } = await client
        .from('spaces')
        .select('id, name, space_type, invite_code, created_by');

      if (cloudSpaces && cloudSpaces.length > 0) {
        setSpaces(cloudSpaces);
        saveState(STORAGE_KEYS.SPACES, cloudSpaces);
        setActiveSpaceId((prev) => {
          if (cloudSpaces.some((s) => s.id === prev)) return prev;
          saveState(STORAGE_KEYS.ACTIVE_SPACE, cloudSpaces[0].id);
          return cloudSpaces[0].id;
        });
      }

      // 3. Commitments
      const { data: cloudCommitments } = await client
        .from('commitments')
        .select('*')
        .order('start_time', { ascending: true });

      if (cloudCommitments && cloudCommitments.length > 0) {
        setCommitments(cloudCommitments);
        saveState(STORAGE_KEYS.COMMITMENTS, cloudCommitments);
      }

      // 4. Restock Items
      const { data: cloudRestock } = await client
        .from('restock_items')
        .select('*')
        .order('created_at', { ascending: false });

      if (cloudRestock && cloudRestock.length > 0) {
        setRestockItems(cloudRestock);
        saveState(STORAGE_KEYS.RESTOCK, cloudRestock);
      }

      // 5. Meal Plans
      const { data: cloudMeals } = await client
        .from('meal_plans')
        .select('*')
        .order('plan_date', { ascending: true });

      if (cloudMeals && cloudMeals.length > 0) {
        setMealPlans(cloudMeals);
        saveState(STORAGE_KEYS.MEALS, cloudMeals);
      }

      // 6. Wishlist Items
      const { data: cloudWishlist } = await client
        .from('wishlist_items')
        .select('*')
        .order('created_at', { ascending: false });

      if (cloudWishlist && cloudWishlist.length > 0) {
        setWishlistItems(cloudWishlist);
        saveState(STORAGE_KEYS.WISHLIST, cloudWishlist);
      }
    } catch (err) {
      console.error('Supabase initial fetch error:', err);
    }
  };

  // Sync Supabase Auth state if configured
  useEffect(() => {
    const client = supabase;
    if (!isSupabaseConfigured || !client) return;

    client.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setIsAuthenticated(true);
        loadAllCloudData(session.user.id);
      }
    });

    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        setIsAuthenticated(true);
        loadAllCloudData(session.user.id);
      } else if (event === 'SIGNED_OUT') {
        setIsAuthenticated(false);
        localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
      }
    });

    // Realtime subscriptions across tables
    const channel = client
      .channel('synk-db-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'commitments' }, () => {
        client.from('commitments').select('*').order('start_time', { ascending: true }).then(({ data }) => {
          if (data) { setCommitments(data); saveState(STORAGE_KEYS.COMMITMENTS, data); }
        });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'restock_items' }, () => {
        client.from('restock_items').select('*').order('created_at', { ascending: false }).then(({ data }) => {
          if (data) { setRestockItems(data); saveState(STORAGE_KEYS.RESTOCK, data); }
        });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'meal_plans' }, () => {
        client.from('meal_plans').select('*').order('plan_date', { ascending: true }).then(({ data }) => {
          if (data) { setMealPlans(data); saveState(STORAGE_KEYS.MEALS, data); }
        });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'wishlist_items' }, () => {
        client.from('wishlist_items').select('*').order('created_at', { ascending: false }).then(({ data }) => {
          if (data) { setWishlistItems(data); saveState(STORAGE_KEYS.WISHLIST, data); }
        });
      })
      .subscribe();

    return () => {
      subscription.unsubscribe();
      client.removeChannel(channel);
    };
  }, []);

  // Load from localStorage on mount & clean up legacy mock v1 caches
  useEffect(() => {
    try {
      // Purge legacy mock data cache if present
      ['synk_commitments_v1', 'synk_restock_v1', 'synk_meals_v1', 'synk_wishlist_v1', 'synk_spaces_v1', 'synk_active_space_v1'].forEach((key) => {
        localStorage.removeItem(key);
      });

      // 1. Check if device has ever had an account created or signed in
      const hasAccountStored = localStorage.getItem(STORAGE_KEYS.HAS_ACCOUNT);
      if (hasAccountStored === 'true') {
        setHasHadAccount(true);
      }

      // 2. Check stored session & inactivity timeout
      const storedSession = localStorage.getItem(STORAGE_KEYS.AUTH_SESSION);
      if (storedSession) {
        const parsed = JSON.parse(storedSession);
        const now = Date.now();
        const lastActive = parsed.lastActiveAt || 0;

        if (now - lastActive > INACTIVITY_TIMEOUT_MS) {
          // Session expired due to inactivity (>14 days)
          localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
          setIsAuthenticated(false);
        } else {
          // Still active: keep user signed in and bump activity timestamp
          setIsAuthenticated(true);
          localStorage.setItem(
            STORAGE_KEYS.AUTH_SESSION,
            JSON.stringify({ ...parsed, lastActiveAt: now })
          );
        }
      }

      const storedUser = localStorage.getItem(STORAGE_KEYS.USER);
      const storedSpaces = localStorage.getItem(STORAGE_KEYS.SPACES);
      const storedCommitments = localStorage.getItem(STORAGE_KEYS.COMMITMENTS);
      const storedRestock = localStorage.getItem(STORAGE_KEYS.RESTOCK);
      const storedMeals = localStorage.getItem(STORAGE_KEYS.MEALS);
      const storedWishlist = localStorage.getItem(STORAGE_KEYS.WISHLIST);
      const storedActiveSpace = localStorage.getItem(STORAGE_KEYS.ACTIVE_SPACE);

      if (storedUser) setCurrentUser(JSON.parse(storedUser));
      if (storedSpaces) setSpaces(JSON.parse(storedSpaces));
      if (storedCommitments) setCommitments(JSON.parse(storedCommitments));
      if (storedRestock) setRestockItems(JSON.parse(storedRestock));
      if (storedMeals) setMealPlans(JSON.parse(storedMeals));
      if (storedWishlist) setWishlistItems(JSON.parse(storedWishlist));
      if (storedActiveSpace) setActiveSpaceId(storedActiveSpace);
    } catch {
      // Local storage read error or private browsing
    } finally {
      setIsAuthReady(true);
    }
  }, []);

  // Save changes
  const saveState = (key: string, data: unknown) => {
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch {
      // Ignore write errors
    }
  };

  const loginSuccess = (profileUpdates?: Partial<Profile>, isNewUser = false) => {
    setIsAuthenticated(true);
    setHasHadAccount(true);
    saveState(STORAGE_KEYS.HAS_ACCOUNT, 'true');
    saveState(STORAGE_KEYS.AUTH_SESSION, {
      isAuthenticated: true,
      lastActiveAt: Date.now(),
    });
    if (profileUpdates) {
      updateUser(profileUpdates);
    }
  };

  const updateUser = (updates: Partial<Profile>) => {
    const updated = { ...currentUser, ...updates };
    setCurrentUser(updated);
    saveState(STORAGE_KEYS.USER, updated);
  };

  const updateSpace = (id: string, updates: Partial<Space>) => {
    const updated = spaces.map((s) => (s.id === id ? { ...s, ...updates } : s));
    setSpaces(updated);
    saveState(STORAGE_KEYS.SPACES, updated);
  };

  const signOut = async () => {
    const client = supabase;
    if (isSupabaseConfigured && client) {
      await client.auth.signOut();
    }
    localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
    setIsAuthenticated(false);
  };

  const handleSetActiveSpaceId = (id: string) => {
    setActiveSpaceId(id);
    saveState(STORAGE_KEYS.ACTIVE_SPACE, id);
  };

  const activeSpace = spaces.find((s) => s.id === activeSpaceId);

  // Real commitment streak (only counts actual locked commitments)
  const streakCount = commitments.filter((c) => c.status === 'locked').length;

  const addCommitment = (commitmentData: Omit<Commitment, 'id' | 'user_id'>, force = false) => {
    const proposedStart = new Date(commitmentData.start_time);
    const proposedEnd = new Date(commitmentData.end_time);

    // Clash detection against ALL user spaces (to prevent double booking anywhere)
    const clash = checkCommitmentClash(proposedStart, proposedEnd, commitments, spaces);
    if (clash.hasConflict && !force) {
      return { success: false, conflict: clash };
    }

    const newId = generateUUID();
    const spaceId = resolveSpaceId(commitmentData.space_id);

    const newCommitment: Commitment = {
      ...commitmentData,
      id: newId,
      space_id: spaceId,
      user_id: currentUser.id,
      streak_count: streakCount,
    };

    const updated = [newCommitment, ...commitments];
    setCommitments(updated);
    saveState(STORAGE_KEYS.COMMITMENTS, updated);

    const client = supabase;
    if (isSupabaseConfigured && client && isAuthenticated && isValidUUID(spaceId)) {
      client
        .from('commitments')
        .insert({
          id: newId,
          user_id: isValidUUID(currentUser.id) ? currentUser.id : null,
          space_id: spaceId,
          title: newCommitment.title,
          notes: newCommitment.notes || null,
          location: newCommitment.location || null,
          start_time: newCommitment.start_time,
          end_time: newCommitment.end_time,
          status: newCommitment.status,
          visibility: newCommitment.visibility,
          category: newCommitment.category,
          streak_count: newCommitment.streak_count || 0,
        })
        .then(({ error }) => {
          if (error) console.error('Supabase commitment insert error:', error.message);
        });
    }

    return { success: true };
  };

  const updateCommitment = (id: string, updates: Partial<Commitment>) => {
    const updated = commitments.map((c) => (c.id === id ? { ...c, ...updates } : c));
    setCommitments(updated);
    saveState(STORAGE_KEYS.COMMITMENTS, updated);

    const client = supabase;
    if (isSupabaseConfigured && client && isAuthenticated && isValidUUID(id)) {
      client
        .from('commitments')
        .update(updates)
        .eq('id', id)
        .then(({ error }) => {
          if (error) console.error('Supabase commitment update error:', error.message);
        });
    }
  };

  const deleteCommitment = (id: string) => {
    const updated = commitments.filter((c) => c.id !== id);
    setCommitments(updated);
    saveState(STORAGE_KEYS.COMMITMENTS, updated);

    const client = supabase;
    if (isSupabaseConfigured && client && isAuthenticated && isValidUUID(id)) {
      client
        .from('commitments')
        .delete()
        .eq('id', id)
        .then(({ error }) => {
          if (error) console.error('Supabase commitment delete error:', error.message);
        });
    }
  };

  const toggleCommitmentStatus = (id: string) => {
    let nextStatus: Commitment['status'] = 'locked';
    const updated = commitments.map((c) => {
      if (c.id === id) {
        nextStatus = c.status === 'locked' ? 'soft' : 'locked';
        return { ...c, status: nextStatus };
      }
      return c;
    });
    setCommitments(updated);
    saveState(STORAGE_KEYS.COMMITMENTS, updated);

    const client = supabase;
    if (isSupabaseConfigured && client && isAuthenticated && isValidUUID(id)) {
      client
        .from('commitments')
        .update({ status: nextStatus })
        .eq('id', id)
        .then(({ error }) => {
          if (error) console.error('Supabase commitment status update error:', error.message);
        });
    }
  };

  const addRestockItem = (itemData: Omit<RestockItem, 'id'>) => {
    const newId = generateUUID();
    const spaceId = resolveSpaceId(itemData.space_id);

    const newItem: RestockItem = {
      ...itemData,
      id: newId,
      space_id: spaceId,
    };
    const updated = [newItem, ...restockItems];
    setRestockItems(updated);
    saveState(STORAGE_KEYS.RESTOCK, updated);

    const client = supabase;
    if (isSupabaseConfigured && client && isAuthenticated && isValidUUID(spaceId)) {
      client
        .from('restock_items')
        .insert({
          id: newId,
          space_id: spaceId,
          name: newItem.name,
          category: newItem.category,
          quantity: newItem.quantity || '1',
          is_low: newItem.is_low,
          is_completed: newItem.is_completed,
          added_by: isValidUUID(currentUser.id) ? currentUser.id : null,
        })
        .then(({ error }) => {
          if (error) console.error('Supabase restock insert error:', error.message);
        });
    }
  };

  const toggleRestockLow = (id: string) => {
    let newIsLow = false;
    const updated = restockItems.map((item) => {
      if (item.id === id) {
        newIsLow = !item.is_low;
        return { ...item, is_low: newIsLow };
      }
      return item;
    });
    setRestockItems(updated);
    saveState(STORAGE_KEYS.RESTOCK, updated);

    const client = supabase;
    if (isSupabaseConfigured && client && isAuthenticated && isValidUUID(id)) {
      client
        .from('restock_items')
        .update({ is_low: newIsLow })
        .eq('id', id)
        .then(({ error }) => {
          if (error) console.error('Supabase restock low toggle error:', error.message);
        });
    }
  };

  const toggleRestockComplete = (id: string) => {
    let newCompleted = false;
    const updated = restockItems.map((item) => {
      if (item.id === id) {
        newCompleted = !item.is_completed;
        return { ...item, is_completed: newCompleted };
      }
      return item;
    });
    setRestockItems(updated);
    saveState(STORAGE_KEYS.RESTOCK, updated);

    const client = supabase;
    if (isSupabaseConfigured && client && isAuthenticated && isValidUUID(id)) {
      client
        .from('restock_items')
        .update({ is_completed: newCompleted })
        .eq('id', id)
        .then(({ error }) => {
          if (error) console.error('Supabase restock complete toggle error:', error.message);
        });
    }
  };

  const deleteRestockItem = (id: string) => {
    const updated = restockItems.filter((i) => i.id !== id);
    setRestockItems(updated);
    saveState(STORAGE_KEYS.RESTOCK, updated);

    const client = supabase;
    if (isSupabaseConfigured && client && isAuthenticated && isValidUUID(id)) {
      client
        .from('restock_items')
        .delete()
        .eq('id', id)
        .then(({ error }) => {
          if (error) console.error('Supabase restock delete error:', error.message);
        });
    }
  };

  const addMealPlan = (mealData: Omit<MealPlan, 'id'>) => {
    const newId = generateUUID();
    const spaceId = resolveSpaceId(mealData.space_id);

    const newMeal: MealPlan = {
      ...mealData,
      id: newId,
      space_id: spaceId,
    };
    const updated = [newMeal, ...mealPlans];
    setMealPlans(updated);
    saveState(STORAGE_KEYS.MEALS, updated);

    const client = supabase;
    if (isSupabaseConfigured && client && isAuthenticated && isValidUUID(spaceId)) {
      client
        .from('meal_plans')
        .insert({
          id: newId,
          space_id: spaceId,
          plan_date: newMeal.plan_date,
          meal_type: newMeal.meal_type,
          title: newMeal.title,
          notes: newMeal.notes || null,
        })
        .then(({ error }) => {
          if (error) console.error('Supabase meal plan insert error:', error.message);
        });
    }
  };

  const deleteMealPlan = (id: string) => {
    const updated = mealPlans.filter((m) => m.id !== id);
    setMealPlans(updated);
    saveState(STORAGE_KEYS.MEALS, updated);

    const client = supabase;
    if (isSupabaseConfigured && client && isAuthenticated && isValidUUID(id)) {
      client
        .from('meal_plans')
        .delete()
        .eq('id', id)
        .then(({ error }) => {
          if (error) console.error('Supabase meal plan delete error:', error.message);
        });
    }
  };

  const addWishlistItem = (itemData: Omit<WishlistItem, 'id'>) => {
    const newId = generateUUID();
    const spaceId = resolveSpaceId(itemData.space_id);

    const newItem: WishlistItem = {
      ...itemData,
      id: newId,
      space_id: spaceId,
    };
    const updated = [newItem, ...wishlistItems];
    setWishlistItems(updated);
    saveState(STORAGE_KEYS.WISHLIST, updated);

    const client = supabase;
    if (isSupabaseConfigured && client && isAuthenticated && isValidUUID(spaceId)) {
      client
        .from('wishlist_items')
        .insert({
          id: newId,
          space_id: spaceId,
          user_id: isValidUUID(currentUser.id) ? currentUser.id : null,
          title: newItem.title,
          url: newItem.url || null,
          target_amount: newItem.target_amount,
          current_amount: newItem.current_amount,
          cooling_hours: newItem.cooling_hours,
          cooling_until: newItem.cooling_until || null,
          is_purchased: newItem.is_purchased,
        })
        .then(({ error }) => {
          if (error) console.error('Supabase wishlist insert error:', error.message);
        });
    }
  };

  const updateRestockItem = (id: string, updates: Partial<RestockItem>) => {
    const updated = restockItems.map((item) => (item.id === id ? { ...item, ...updates } : item));
    setRestockItems(updated);
    saveState(STORAGE_KEYS.RESTOCK, updated);

    const client = supabase;
    if (isSupabaseConfigured && client && isAuthenticated && isValidUUID(id)) {
      client.from('restock_items').update(updates).eq('id', id).then();
    }
  };

  const updateMealPlan = (id: string, updates: Partial<MealPlan>) => {
    const updated = mealPlans.map((meal) => (meal.id === id ? { ...meal, ...updates } : meal));
    setMealPlans(updated);
    saveState(STORAGE_KEYS.MEALS, updated);

    const client = supabase;
    if (isSupabaseConfigured && client && isAuthenticated && isValidUUID(id)) {
      client.from('meal_plans').update(updates).eq('id', id).then();
    }
  };

  const updateWishlistItem = (id: string, updates: Partial<WishlistItem>) => {
    const updated = wishlistItems.map((item) => (item.id === id ? { ...item, ...updates } : item));
    setWishlistItems(updated);
    saveState(STORAGE_KEYS.WISHLIST, updated);

    const client = supabase;
    if (isSupabaseConfigured && client && isAuthenticated && isValidUUID(id)) {
      client.from('wishlist_items').update(updates).eq('id', id).then();
    }
  };

  const deleteWishlistItem = (id: string) => {
    const updated = wishlistItems.filter((item) => item.id !== id);
    setWishlistItems(updated);
    saveState(STORAGE_KEYS.WISHLIST, updated);

    const client = supabase;
    if (isSupabaseConfigured && client && isAuthenticated && isValidUUID(id)) {
      client.from('wishlist_items').delete().eq('id', id).then();
    }
  };

  const contributeToWishlist = (id: string, amount: number) => {
    let nextAmount = 0;
    let isPurchased = false;
    const updated = wishlistItems.map((item) => {
      if (item.id === id) {
        nextAmount = Math.min(item.current_amount + amount, item.target_amount);
        isPurchased = nextAmount >= item.target_amount;
        return {
          ...item,
          current_amount: nextAmount,
          is_purchased: isPurchased,
        };
      }
      return item;
    });
    setWishlistItems(updated);
    saveState(STORAGE_KEYS.WISHLIST, updated);

    const client = supabase;
    if (isSupabaseConfigured && client && isAuthenticated && isValidUUID(id)) {
      client
        .from('wishlist_items')
        .update({
          current_amount: nextAmount,
          is_purchased: isPurchased,
        })
        .eq('id', id)
        .then(({ error }) => {
          if (error) console.error('Supabase wishlist update error:', error.message);
        });
    }
  };

  const createSpace = (name: string, spaceType: 'couple' | 'circle', partnerName?: string): Space => {
    const newId = generateUUID();
    const code = Math.random().toString(36).substring(2, 8).toUpperCase();
    const newSpace: Space = {
      id: newId,
      name,
      space_type: spaceType,
      partner_name: partnerName,
      invite_code: code,
      created_by: currentUser.id,
    };
    const updated = [...spaces, newSpace];
    setSpaces(updated);
    saveState(STORAGE_KEYS.SPACES, updated);
    handleSetActiveSpaceId(newSpace.id);

    const client = supabase;
    if (isSupabaseConfigured && client && isAuthenticated && isValidUUID(currentUser.id)) {
      client
        .from('spaces')
        .insert({
          id: newId,
          name,
          space_type: spaceType,
          invite_code: code,
          created_by: currentUser.id,
        })
        .then(async ({ error }) => {
          if (!error) {
            await client.from('space_members').insert({
              space_id: newId,
              user_id: currentUser.id,
              role: 'owner',
            });
          } else {
            console.error('Supabase space creation error:', error.message);
          }
        });
    }

    return newSpace;
  };

  // Availability / Busy Shield: returns only start/end time and "BUSY", hiding titles and notes
  const getUserBusySlots = (dateStr: string) => {
    const dayStart = new Date(`${dateStr}T00:00:00.000Z`).getTime();
    const dayEnd = new Date(`${dateStr}T23:59:59.999Z`).getTime();

    return commitments
      .filter((c) => {
        const start = new Date(c.start_time).getTime();
        const end = new Date(c.end_time).getTime();
        const overlapsDay = start <= dayEnd && end >= dayStart;
        return overlapsDay && (c.status === 'locked' || c.status === 'pending');
      })
      .map((c) => ({
        start: c.start_time,
        end: c.end_time,
        status: 'BUSY' as const,
      }));
  };

  const [confirmedSpaceIds, setConfirmedSpaceIds] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem('synk_confirmed_spaces_v1');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  // Pending invites: spaces where current user is NOT creator and hasn't explicitly confirmed
  const pendingInvites = spaces.filter(
    (s) => s.created_by && s.created_by !== currentUser.id && !confirmedSpaceIds.includes(s.id)
  );

  const acceptSpaceInvite = (spaceId: string) => {
    const next = [...confirmedSpaceIds, spaceId];
    setConfirmedSpaceIds(next);
    localStorage.setItem('synk_confirmed_spaces_v1', JSON.stringify(next));
    handleSetActiveSpaceId(spaceId);
  };

  const declineSpaceInvite = async (spaceId: string) => {
    const updated = spaces.filter((s) => s.id !== spaceId);
    setSpaces(updated);
    saveState(STORAGE_KEYS.SPACES, updated);
    if (activeSpaceId === spaceId) {
      handleSetActiveSpaceId(updated[0]?.id || 'all');
    }
    try {
      await fetch('/api/spaces/decline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ spaceId, userId: currentUser.id }),
      });
    } catch (err) {
      console.error('Error declining space invite:', err);
    }
  };

  const inviteUserByUsername = async (username: string, spaceId: string) => {
    try {
      const res = await fetch('/api/spaces/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, spaceId }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, message: data.error || 'Failed to send invite' };
      }
      return { success: true, message: data.message };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Network error';
      return { success: false, message };
    }
  };

  return (
    <SynkContext.Provider
      value={{
        currentUser,
        isAuthenticated,
        isAuthReady,
        hasHadAccount,
        loginSuccess,
        spaces,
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
