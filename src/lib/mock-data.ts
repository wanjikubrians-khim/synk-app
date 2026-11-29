import { Space, Commitment, RestockItem, MealPlan, WishlistItem, Profile } from '@/types';

export const INITIAL_USER: Profile = {
  id: 'user-01',
  username: 'brian',
  full_name: 'Brian',
  avatar_url: null,
  tagline: 'Life, dates & availability protected from accidental clashes',
  created_at: new Date().toISOString(),
};

export const INITIAL_SPACES: Space[] = [
  {
    id: 'space-couple',
    name: 'Us (Date & Life)',
    space_type: 'couple',
    partner_name: 'Partner',
    invite_code: 'PAIR01',
  },
  {
    id: 'space-personal',
    name: 'Personal Space',
    space_type: 'personal',
  },
];

// Clean empty states: ready for real user commitments
export const INITIAL_COMMITMENTS: Commitment[] = [];

// Clean empty states: ready for real user groceries & pantry
export const INITIAL_RESTOCK: RestockItem[] = [];

// Clean empty states: ready for real user meals
export const INITIAL_MEALS: MealPlan[] = [];

// Clean empty states: ready for real user wishlist & goals
export const INITIAL_WISHLIST: WishlistItem[] = [];

