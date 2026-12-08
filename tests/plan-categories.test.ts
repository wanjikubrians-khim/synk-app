import { describe, expect, it } from 'vitest';
import {
  getDefaultCategoryForSpace,
  getPlanBadgeMeta,
  inferCategoryFromText,
  resolvePlanCategory,
} from '@/lib/plan-categories';

describe('plan-categories', () => {
  it('picks sensible default categories per space type', () => {
    expect(getDefaultCategoryForSpace('personal')).toBe('solo');
    expect(getDefaultCategoryForSpace('couple')).toBe('date');
    expect(getDefaultCategoryForSpace('circle')).toBe('circle');
  });

  it('infers everyday real-life categories from plan titles', () => {
    expect(inferCategoryFromText('Dentist appointment')).toBe('health');
    expect(inferCategoryFromText('Doctor checkup at Afya Center')).toBe('health');
    expect(inferCategoryFromText('Mama fua')).toBe('chore');
    expect(inferCategoryFromText('Hair salon & nails')).toBe('chore');
    expect(inferCategoryFromText('Client presentation')).toBe('work');
    expect(inferCategoryFromText('Friends birthday dinner')).toBe('circle');
    expect(inferCategoryFromText('Picnic at Serene gardens')).toBe('date');
    expect(inferCategoryFromText('Movie night')).toBe('date');
  });

  it('fixes legacy rows saved with default date category without mislabeling personal plans', () => {
    const dentistLegacy = {
      title: 'Dentist appointment',
      location: 'Afya center, silversmile',
      category: 'date' as const,
    };
    const mamaFuaLegacy = {
      title: 'Mama fua',
      location: 'KWANGUU',
      category: 'date' as const,
    };
    const picnicLegacy = {
      title: 'Picnic',
      location: 'Serene gardens',
      category: 'date' as const,
    };
    const genericPersonal = {
      title: 'Quiet afternoon reading',
      category: 'date' as const,
    };

    expect(getPlanBadgeMeta(dentistLegacy, 'personal')).toMatchObject({
      category: 'health',
      label: 'Health',
    });
    expect(getPlanBadgeMeta(mamaFuaLegacy, 'personal')).toMatchObject({
      category: 'chore',
      label: 'Errand',
    });
    expect(getPlanBadgeMeta(picnicLegacy, 'personal')).toMatchObject({
      category: 'date',
      label: 'Picnic',
    });
    expect(getPlanBadgeMeta(genericPersonal, 'personal')).toMatchObject({
      category: 'solo',
      label: 'Personal',
    });
    expect(getPlanBadgeMeta(genericPersonal, 'couple')).toMatchObject({
      category: 'date',
      label: 'Date Night',
    });
  });

  it('always respects explicitly saved non-date categories', () => {
    expect(
      resolvePlanCategory({ title: 'Picnic team offsite', category: 'work' }, 'personal')
    ).toBe('work');
    expect(
      getPlanBadgeMeta({ title: 'Lunch catch up', category: 'health' }, 'couple')
    ).toMatchObject({
      category: 'health',
      label: 'Health',
    });
  });
});
