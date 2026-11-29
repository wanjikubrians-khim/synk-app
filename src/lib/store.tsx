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
  deleteRestockItem: (id: string) => void;
  addMealPlan: (meal: Omit<MealPlan, 'id'>) => void;
  deleteMealPlan: (id: string) => void;
  addWishlistItem: (item: Omit<WishlistItem, 'id'>) => void;
  contributeToWishlist: (id: string, amount: number) => void;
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

  // Sync Supabase Auth state if configured
  useEffect(() => {
    const client = supabase;
    if (!isSupabaseConfigured || !client) return;

    client.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setIsAuthenticated(true);
        // Load user profile from Supabase
        client
          .from('profiles')
          .select('*')
          .eq('id', session.user.id)
          .single()
          .then(({ data: profile }) => {
            if (profile) {
              const userObj = {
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
          });
      }
    });

    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        setIsAuthenticated(true);
      } else if (event === 'SIGNED_OUT') {
        setIsAuthenticated(false);
        localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
      }
    });

    return () => subscription.unsubscribe();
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

    const newCommitment: Commitment = {
      ...commitmentData,
      id: `c-${Date.now()}`,
      user_id: currentUser.id,
      streak_count: streakCount,
    };

    const updated = [newCommitment, ...commitments];
    setCommitments(updated);
    saveState(STORAGE_KEYS.COMMITMENTS, updated);
    return { success: true };
  };

  const updateCommitment = (id: string, updates: Partial<Commitment>) => {
    const updated = commitments.map((c) => (c.id === id ? { ...c, ...updates } : c));
    setCommitments(updated);
    saveState(STORAGE_KEYS.COMMITMENTS, updated);
  };

  const deleteCommitment = (id: string) => {
    const updated = commitments.filter((c) => c.id !== id);
    setCommitments(updated);
    saveState(STORAGE_KEYS.COMMITMENTS, updated);
  };

  const toggleCommitmentStatus = (id: string) => {
    const updated = commitments.map((c) => {
      if (c.id === id) {
        const nextStatus = c.status === 'locked' ? 'soft' : 'locked';
        return { ...c, status: nextStatus as Commitment['status'] };
      }
      return c;
    });
    setCommitments(updated);
    saveState(STORAGE_KEYS.COMMITMENTS, updated);
  };

  const addRestockItem = (itemData: Omit<RestockItem, 'id'>) => {
    const newItem: RestockItem = {
      ...itemData,
      id: `r-${Date.now()}`,
    };
    const updated = [newItem, ...restockItems];
    setRestockItems(updated);
    saveState(STORAGE_KEYS.RESTOCK, updated);
  };

  const toggleRestockLow = (id: string) => {
    const updated = restockItems.map((item) =>
      item.id === id ? { ...item, is_low: !item.is_low } : item
    );
    setRestockItems(updated);
    saveState(STORAGE_KEYS.RESTOCK, updated);
  };

  const toggleRestockComplete = (id: string) => {
    const updated = restockItems.map((item) =>
      item.id === id ? { ...item, is_completed: !item.is_completed } : item
    );
    setRestockItems(updated);
    saveState(STORAGE_KEYS.RESTOCK, updated);
  };

  const deleteRestockItem = (id: string) => {
    const updated = restockItems.filter((i) => i.id !== id);
    setRestockItems(updated);
    saveState(STORAGE_KEYS.RESTOCK, updated);
  };

  const addMealPlan = (mealData: Omit<MealPlan, 'id'>) => {
    const newMeal: MealPlan = {
      ...mealData,
      id: `m-${Date.now()}`,
    };
    const updated = [newMeal, ...mealPlans];
    setMealPlans(updated);
    saveState(STORAGE_KEYS.MEALS, updated);
  };

  const deleteMealPlan = (id: string) => {
    const updated = mealPlans.filter((m) => m.id !== id);
    setMealPlans(updated);
    saveState(STORAGE_KEYS.MEALS, updated);
  };

  const addWishlistItem = (itemData: Omit<WishlistItem, 'id'>) => {
    const newItem: WishlistItem = {
      ...itemData,
      id: `w-${Date.now()}`,
    };
    const updated = [newItem, ...wishlistItems];
    setWishlistItems(updated);
    saveState(STORAGE_KEYS.WISHLIST, updated);
  };

  const contributeToWishlist = (id: string, amount: number) => {
    const updated = wishlistItems.map((item) => {
      if (item.id === id) {
        const nextAmount = Math.min(item.current_amount + amount, item.target_amount);
        return {
          ...item,
          current_amount: nextAmount,
          is_purchased: nextAmount >= item.target_amount,
        };
      }
      return item;
    });
    setWishlistItems(updated);
    saveState(STORAGE_KEYS.WISHLIST, updated);
  };

  const createSpace = (name: string, spaceType: 'couple' | 'circle', partnerName?: string): Space => {
    const code = Math.random().toString(36).substring(2, 8).toUpperCase();
    const newSpace: Space = {
      id: `space-${Date.now()}`,
      name,
      space_type: spaceType,
      partner_name: partnerName,
      invite_code: code,
    };
    const updated = [...spaces, newSpace];
    setSpaces(updated);
    saveState(STORAGE_KEYS.SPACES, updated);
    handleSetActiveSpaceId(newSpace.id);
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
        deleteRestockItem,
        addMealPlan,
        deleteMealPlan,
        addWishlistItem,
        contributeToWishlist,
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
