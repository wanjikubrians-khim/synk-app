import { describe, expect, it } from 'vitest';
import {
  guessRestockCategory,
  normalizeVisionItems,
  parseScannedListText,
} from '@/lib/list-scanner';

describe('list-scanner parsing', () => {
  it('parses handwritten shopping lists with bullets, numbers, quantities, and headers stripped', () => {
    const rawOcr = `
      Shopping List
      08/12/2026
      1. 2kg Unga wa ugali
      - Sukuma wiki
      * 500g Ndengu
      [ ] Cooking oil (2L)
      • Eggs 1 tray
      -
      X
    `;

    const items = parseScannedListText(rawOcr, 'shopping');
    expect(items.map((i) => ({ title: i.title, quantity: i.quantity }))).toEqual([
      { title: 'Unga wa ugali', quantity: '2kg' },
      { title: 'Sukuma wiki', quantity: '' },
      { title: 'Ndengu', quantity: '500g' },
      { title: 'Cooking oil', quantity: '2L' },
      { title: 'Eggs', quantity: '1 tray' },
    ]);
  });

  it('extracts prices and multipliers cleanly in budget mode', () => {
    const rawOcr = `
      Budget Plan
      Cooking oil - KSh 450
      2 x Milk @ 65
      Uber to town 1,200
      Gift bag 350/=
      Total
    `;

    const items = parseScannedListText(rawOcr, 'budget');
    expect(
      items.map((i) => ({
        title: i.title,
        numeric_qty: i.numeric_qty,
        unit_cost: i.unit_cost,
      }))
    ).toEqual([
      { title: 'Cooking oil', numeric_qty: 1, unit_cost: 450 },
      { title: 'Milk', numeric_qty: 2, unit_cost: 65 },
      { title: 'Uber to town', numeric_qty: 1, unit_cost: 1200 },
      { title: 'Gift bag', numeric_qty: 1, unit_cost: 350 },
    ]);
  });

  it('auto-categorizes Kenyan and standard household groceries for Restock', () => {
    expect(guessRestockCategory('Sukuma wiki')).toBe('produce');
    expect(guessRestockCategory('Nyanya & kitunguu')).toBe('produce');
    expect(guessRestockCategory('Maziwa Brookside')).toBe('fridge');
    expect(guessRestockCategory('Beef liver')).toBe('fridge');
    expect(guessRestockCategory('Unga wa chapati')).toBe('pantry');
    expect(guessRestockCategory('Omo detergent')).toBe('household');
    expect(guessRestockCategory('Colgate toothpaste')).toBe('personal');
  });

  it('normalizes and deduplicates Vision AI items safely', () => {
    const normalized = normalizeVisionItems([
      { title: '  sukuma wiki ', quantity: '2 bunches', unit_cost: 60, numeric_qty: 1, category: 'produce' },
      { title: 'Sukuma wiki', quantity: '2 bunches', unit_cost: 60, numeric_qty: 1, category: 'produce' },
      { title: 'Mayai', quantity: '1 tray', unit_cost: '420', numeric_qty: '1', category: 'invalid' },
      { title: '   ' },
    ]);

    expect(normalized).toHaveLength(2);
    expect(normalized[0].title).toBe('Sukuma wiki');
    expect(normalized[0].category).toBe('produce');
    expect(normalized[1].title).toBe('Mayai');
    expect(normalized[1].category).toBe('fridge');
    expect(normalized[1].unit_cost).toBe(420);
  });
});
