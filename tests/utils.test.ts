import { describe, it, expect } from 'vitest';
import { normalizeUsername, pick } from '@/lib/store';

describe('normalizeUsername', () => {
  it('removes leading @ sign', () => {
    expect(normalizeUsername('@john_doe')).toBe('john_doe');
    expect(normalizeUsername('@@jane')).toBe('jane');
  });

  it('converts to lowercase', () => {
    expect(normalizeUsername('JohnDoe')).toBe('johndoe');
    expect(normalizeUsername('UPPER_CASE')).toBe('upper_case');
  });

  it('strips non-alphanumeric characters except underscore and hyphen', () => {
    expect(normalizeUsername('john.doe')).toBe('johndoe');
    expect(normalizeUsername('user!name#123$')).toBe('username123');
    expect(normalizeUsername('user-name_01')).toBe('user-name_01');
  });

  it('trims leading and trailing whitespace', () => {
    expect(normalizeUsername('  @alice_123   ')).toBe('alice_123');
  });

  it('handles empty strings gracefully', () => {
    expect(normalizeUsername('')).toBe('');
    expect(normalizeUsername('   ')).toBe('');
    expect(normalizeUsername('@')).toBe('');
  });
});

describe('pick utility', () => {
  it('extracts only existing specified columns', () => {
    const input = {
      title: 'Workout',
      notes: 'Morning routine',
      extra_prop: 'should be excluded',
      unrelated_num: 42,
    };
    const cols = ['title', 'notes'] as const;
    const result = pick(input, cols);

    expect(result).toEqual({
      title: 'Workout',
      notes: 'Morning routine',
    });
    expect('extra_prop' in result).toBe(false);
    expect('unrelated_num' in result).toBe(false);
  });

  it('does not include columns absent from the input object, and converts undefined to null for SQL safety', () => {
    const input = {
      title: 'Groceries',
      notes: undefined,
    };
    const cols = ['title', 'notes', 'partner_name'] as const;
    const result = pick(input, cols);

    expect(result).toEqual({
      title: 'Groceries',
      notes: null,
    });
    expect('partner_name' in result).toBe(false);
  });

  it('preserves null, false, and 0 values', () => {
    const input = {
      target_amount: 0,
      is_completed: false,
      notes: null,
    };
    const cols = ['target_amount', 'is_completed', 'notes', 'description'] as const;
    const result = pick(input, cols);

    expect(result).toEqual({
      target_amount: 0,
      is_completed: false,
      notes: null,
    });
    expect('description' in result).toBe(false);
  });

  it('returns an empty object if no requested columns match', () => {
    const input = { foo: 'bar', baz: 123 };
    const cols = ['title', 'amount'] as const;
    expect(pick(input, cols)).toEqual({});
  });
});
