import type { Commitment, CommitmentCategory, SpaceType } from '@/types';

export type PlanFilterKey = 'all' | CommitmentCategory;

export interface PlanCategoryOption {
  value: CommitmentCategory;
  label: string;
  filterLabel: string;
  badgeClass: string;
  activeButtonClass: string;
}

export interface PlanBadgeMeta {
  category: CommitmentCategory;
  label: string;
  badgeClass: string;
}

export const PLAN_CATEGORY_OPTIONS: PlanCategoryOption[] = [
  {
    value: 'solo',
    label: 'Personal',
    filterLabel: 'Personal',
    badgeClass: 'bg-[#F4F6F8] text-[#4B5563]',
    activeButtonClass: 'border-[#181A1D] bg-[#181A1D] text-white',
  },
  {
    value: 'date',
    label: 'Date',
    filterLabel: 'Dates',
    badgeClass: 'bg-[#FFF0F4] text-[#E11D48]',
    activeButtonClass: 'border-[#E11D48] bg-[#FFF0F4] text-[#E11D48]',
  },
  {
    value: 'health',
    label: 'Health',
    filterLabel: 'Health',
    badgeClass: 'bg-[#E6F8F3] text-[#059669]',
    activeButtonClass: 'border-[#00BA88] bg-[#E6F8F3] text-[#059669]',
  },
  {
    value: 'chore',
    label: 'Errand',
    filterLabel: 'Errands',
    badgeClass: 'bg-[#FFF7E6] text-[#D97706]',
    activeButtonClass: 'border-[#D97706] bg-[#FFF7E6] text-[#D97706]',
  },
  {
    value: 'work',
    label: 'Work',
    filterLabel: 'Work',
    badgeClass: 'bg-[#EEF6FF] text-[#2563EB]',
    activeButtonClass: 'border-[#2563EB] bg-[#EEF6FF] text-[#2563EB]',
  },
  {
    value: 'circle',
    label: 'Social',
    filterLabel: 'Social',
    badgeClass: 'bg-[#F3EEFF] text-[#7C3AED]',
    activeButtonClass: 'border-[#7C3AED] bg-[#F3EEFF] text-[#7C3AED]',
  },
];

const CATEGORY_MAP = new Map<CommitmentCategory, PlanCategoryOption>(
  PLAN_CATEGORY_OPTIONS.map((opt) => [opt.value, opt])
);

const HEALTH_PATTERNS = [
  /\b(dentist|dental|doctor|dr\.?|hospital|clinic|medical|checkup|check-up|therapy|therapist|physio|optician|eye\s*check|pharmacy|chemist|lab\s*test|blood\s*test|vaccine|vaccination|vet|antenatal|gyne|dermatologist|gym|workout|pilates|yoga|run|jog|fitness)\b/i,
];

const CHORE_PATTERNS = [
  /\b(mama\s*fua|laundry|clean(?:ing)?|errand|errands|fundi|mechanic|plumber|electrician|repair|fix|service|car\s*wash|bank|bills?|rent|supermarket|grocer(?:y|ies)|market|shopping|salon|braids?|nails?|barber|haircut|tailor|dry\s*clean|pick\s*up|drop\s*off|delivery|parcel|post\s*office|kplc|water\s*bill|renew|license|passport|id\s*card)\b/i,
];

const WORK_PATTERNS = [
  /\b(work|meeting|standup|stand-up|interview|client|office|deadline|presentation|pitch|zoom|teams\s*call|conference|workshop|training|class|lecture|exam|cat\b|study|assignment|project\s*review|shift|onboarding)\b/i,
];

const CIRCLE_PATTERNS = [
  /\b(friends?|hangout|hang\s*out|birthday|bday|party|wedding|ruracio|graduation|baby\s*shower|bridal\s*shower|family|visit|catch\s*up|game\s*night|chama|fellowship|church|reunion|drinks\s*with|group\s*dinner)\b/i,
];

const DATE_PATTERNS = [
  /\b(date|date\s*night|movie|cinema|film|netflix|picnic|getaway|staycation|resort|stargazing|anniversary|romantic|dinner\s*date|lunch\s*date|coffee\s*walk|candlelight|bowling|ice\s*cream\s*date)\b/i,
];

export function getDefaultCategoryForSpace(spaceType?: SpaceType): CommitmentCategory {
  if (spaceType === 'couple') return 'date';
  if (spaceType === 'circle') return 'circle';
  return 'solo';
}

export function inferCategoryFromText(text: string): CommitmentCategory | null {
  const clean = text.trim();
  if (!clean) return null;
  if (HEALTH_PATTERNS.some((re) => re.test(clean))) return 'health';
  if (CHORE_PATTERNS.some((re) => re.test(clean))) return 'chore';
  if (WORK_PATTERNS.some((re) => re.test(clean))) return 'work';
  if (DATE_PATTERNS.some((re) => re.test(clean))) return 'date';
  if (CIRCLE_PATTERNS.some((re) => re.test(clean))) return 'circle';
  return null;
}

/**
 * Resolves the effective category of a commitment.
 * Explicitly chosen non-date categories are always respected.
 * For legacy rows saved with the old hardcoded `'date'` default, infers the
 * true real-life category (e.g. Dentist -> Health, Mama fua -> Errand) and
 * avoids tagging generic personal-space plans as romantic dates.
 */
export function resolvePlanCategory(
  c: Pick<Commitment, 'title' | 'notes' | 'location' | 'category'>,
  spaceType?: SpaceType
): CommitmentCategory {
  if (c.category && c.category !== 'date') {
    return c.category;
  }

  const haystack = `${c.title} ${c.notes || ''} ${c.location || ''}`;
  const inferred = inferCategoryFromText(haystack);
  if (inferred) return inferred;

  if (spaceType === 'personal') return 'solo';
  if (spaceType === 'circle') return 'circle';
  return 'date';
}

export function getPlanBadgeMeta(
  c: Pick<Commitment, 'title' | 'notes' | 'location' | 'category'>,
  spaceType?: SpaceType
): PlanBadgeMeta {
  const category = resolvePlanCategory(c, spaceType);
  const opt = CATEGORY_MAP.get(category) || PLAN_CATEGORY_OPTIONS[0];

  if (category === 'date') {
    const text = `${c.title} ${c.notes || ''} ${c.location || ''}`.toLowerCase();
    if (text.includes('movie') || text.includes('cinema') || text.includes('film') || text.includes('netflix')) {
      return { category: 'date', label: 'Movie Night', badgeClass: opt.badgeClass };
    }
    if (text.includes('picnic') || text.includes('park')) {
      return { category: 'date', label: 'Picnic', badgeClass: opt.badgeClass };
    }
    if (text.includes('getaway') || text.includes('trip') || text.includes('vacation') || text.includes('resort') || text.includes('staycation')) {
      return { category: 'date', label: 'Getaway', badgeClass: opt.badgeClass };
    }
    return { category: 'date', label: 'Date Night', badgeClass: opt.badgeClass };
  }

  return {
    category,
    label: opt.label,
    badgeClass: opt.badgeClass,
  };
}

export function getCategoryOption(category: CommitmentCategory): PlanCategoryOption {
  return CATEGORY_MAP.get(category) || PLAN_CATEGORY_OPTIONS[0];
}
