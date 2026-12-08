import type { MobileTab } from '@/components/BottomTabBar';

export const APP_GUIDE_VERSION = 'v1';
const STORAGE_PREFIX = `synk_app_guide_seen_${APP_GUIDE_VERSION}:`;

export type AppGuideIconKey =
  | 'spaces'
  | 'dates'
  | 'restock'
  | 'meals'
  | 'goals'
  | 'chat';

export interface AppGuideStep {
  id: string;
  title: string;
  locationLabel: string;
  summary: string;
  highlights: string[];
  icon: AppGuideIconKey;
  accentBg: string;
  accentText: string;
  previewTab: MobileTab;
}

export const APP_GUIDE_STEPS: AppGuideStep[] = [
  {
    id: 'welcome-spaces',
    title: 'Welcome to Synk & Spaces',
    locationLabel: 'Top Bar > Space Switcher',
    summary:
      'Synk keeps your personal life and shared routines organized in separate Spaces so nothing gets mixed up.',
    highlights: [
      'My Space opens by default and stays completely private to you.',
      'Create Couple or Friends Spaces to share plans, lists, meals, and chat together.',
      'Tap the space name under Hello at the top to switch, invite someone, or pick your default startup space.',
    ],
    icon: 'spaces',
    accentBg: 'bg-[#E6F8F3]',
    accentText: 'text-[#00BA88]',
    previewTab: 'dates',
  },
  {
    id: 'dates-plans',
    title: 'Dates & Plans',
    locationLabel: 'Bottom Dock > Dates',
    summary:
      'Schedule confirmed outings or soft plans with automatic conflict checks across your calendar.',
    highlights: [
      'Mark plans as Confirmed or Soft Plan so everyone knows what is locked in.',
      'Clash alerts warn you automatically if two events overlap in time.',
      'Export plans to your phone calendar, share on WhatsApp, or attach a budget.',
    ],
    icon: 'dates',
    accentBg: 'bg-[#E6F8F3]',
    accentText: 'text-[#00BA88]',
    previewTab: 'dates',
  },
  {
    id: 'restock-lists',
    title: 'Restock & Quick Lists',
    locationLabel: 'Bottom Dock > Restock',
    summary:
      'Track everyday household essentials alongside quick checklists for supermarket runs and errands.',
    highlights: [
      'Home Restock flags low items, lets you shop in checklist mode, and exports a clean receipt.',
      'Quick Lists organize dated shopping or gift lists you can send to WhatsApp as text or an image.',
      'Use Scan List to photograph a paper shopping list and import the lines into your checklist.',
    ],
    icon: 'restock',
    accentBg: 'bg-[#EEF6FF]',
    accentText: 'text-[#2563EB]',
    previewTab: 'restock',
  },
  {
    id: 'meal-timetable',
    title: 'Meal Timetable & Leftovers',
    locationLabel: 'Bottom Dock > Meals',
    summary:
      'Plan weekly meals across Breakfast, Brunch, Lunch, Supper, and Snacks without repeating yourself.',
    highlights: [
      'Switch between Today and Week view to see what is planned across Monday to Sunday.',
      'Turn on Carry Leftovers to copy a cooked meal across any same-day or next-day slots in one tap.',
      'Filter by shared Space so partners or housemates always see the same menu.',
    ],
    icon: 'meals',
    accentBg: 'bg-[#FFF7E6]',
    accentText: 'text-[#D97706]',
    previewTab: 'meals',
  },
  {
    id: 'goals-budgets',
    title: 'Goals & Budget Planner',
    locationLabel: 'Bottom Dock > Goals',
    summary:
      'Save toward shared milestones and build itemized budgets with an automatic live cost calculator.',
    highlights: [
      'Track Wishlist savings goals with progress bars and target amounts.',
      'Build itemized budgets for trips, shopping, or events and watch totals calculate automatically.',
      'Link any budget directly to a scheduled Date so costs and timing stay connected.',
    ],
    icon: 'goals',
    accentBg: 'bg-[#F3EEFF]',
    accentText: 'text-[#7C3AED]',
    previewTab: 'wishlist',
  },
  {
    id: 'chat-notes-settings',
    title: 'Chats, Notes & Settings',
    locationLabel: 'Bottom Dock > Chat & Notes',
    summary:
      'Keep space conversations separate from your active workspace, jot private notes, and manage your account.',
    highlights: [
      'Chat gives every shared Space its own inbox with voice notes, reactions, replies, and plan tags without changing your active Space.',
      'Notes stays strictly private to your own account for personal thoughts and quick reminders.',
      'Tap your profile avatar at the top right to edit your profile, share your free-time link, or replay this guide anytime.',
    ],
    icon: 'chat',
    accentBg: 'bg-[#FFF0F4]',
    accentText: 'text-[#E11D48]',
    previewTab: 'chat',
  },
];

export function getAppGuideStorageKey(
  userId: string | null | undefined,
  isDemoMode = false
): string {
  if (isDemoMode) return `${STORAGE_PREFIX}demo`;
  const normalized = (userId || '').trim();
  return `${STORAGE_PREFIX}${normalized || 'guest'}`;
}

export function hasSeenAppGuide(
  userId: string | null | undefined,
  isDemoMode = false
): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(getAppGuideStorageKey(userId, isDemoMode)) === '1';
  } catch {
    return false;
  }
}

export function markAppGuideSeen(
  userId: string | null | undefined,
  isDemoMode = false
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getAppGuideStorageKey(userId, isDemoMode), '1');
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function clearAppGuideSeen(
  userId: string | null | undefined,
  isDemoMode = false
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getAppGuideStorageKey(userId, isDemoMode));
  } catch {
    // Ignore storage errors
  }
}
