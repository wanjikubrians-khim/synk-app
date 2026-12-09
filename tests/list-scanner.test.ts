import { describe, expect, it } from 'vitest';
import {
  guessRestockCategory,
  normalizeVisionItems,
  normalizeVisionMeals,
  normalizeVisionNote,
  parseScannedListText,
  parseScannedMealsText,
  parseScannedNoteText,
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
      Rice - 2kg
      Meat - 250g
      Tissue - 4 rolls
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
      { title: 'Rice', quantity: '2kg' },
      { title: 'Meat', quantity: '250g' },
      { title: 'Tissue', quantity: '4 rolls' },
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
    expect(guessRestockCategory('Nduma')).toBe('produce');
    expect(guessRestockCategory('Veggies')).toBe('produce');
    expect(guessRestockCategory('Maziwa Brookside')).toBe('fridge');
    expect(guessRestockCategory('Beef liver')).toBe('fridge');
    expect(guessRestockCategory('Meat')).toBe('fridge');
    expect(guessRestockCategory('Unga wa chapati')).toBe('pantry');
    expect(guessRestockCategory('Kamande')).toBe('pantry');
    expect(guessRestockCategory('Wimbi')).toBe('pantry');
    expect(guessRestockCategory('Omo detergent')).toBe('household');
    expect(guessRestockCategory('Towel')).toBe('household');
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

  it('normalizes Vision AI meal timetable entries relative to the viewed week', () => {
    const meals = normalizeVisionMeals(
      [
        { day_of_week: 'monday', meal_type: 'breakfast', title: 'Chai & Mandazi' },
        { day_of_week: 'wednesday', meal_type: 'dinner', title: 'Ugali & Sukuma', is_leftover: false },
        { day_of_week: 'friday', meal_type: 'lunch', title: 'Pilau', is_eating_out: true },
        { day_of_week: 'monday', meal_type: 'breakfast', title: 'chai & mandazi' },
      ],
      '2026-12-07'
    );

    expect(meals).toHaveLength(3);
    expect(meals[0]).toMatchObject({
      plan_date: '2026-12-07',
      meal_type: 'breakfast',
      title: 'Chai & Mandazi',
    });
    expect(meals[1]).toMatchObject({
      plan_date: '2026-12-09',
      meal_type: 'supper',
      title: 'Ugali & Sukuma',
    });
    expect(meals[2]).toMatchObject({
      plan_date: '2026-12-11',
      meal_type: 'lunch',
      title: 'Pilau',
      is_eating_out: true,
    });
  });

  it('parses local OCR meal timetable text with weekday headings and slots', () => {
    const raw = `
      Weekly Menu
      Monday
      Breakfast: Tea & Bread
      Supper: Chapati & Beef
      Tue: Lunch - Githeri; Supper - Rice & Ndengu
    `;
    const meals = parseScannedMealsText(raw, '2026-12-07');
    expect(meals.map((m) => ({ date: m.plan_date, slot: m.meal_type, title: m.title }))).toEqual([
      { date: '2026-12-07', slot: 'breakfast', title: 'Tea & Bread' },
      { date: '2026-12-07', slot: 'supper', title: 'Chapati & Beef' },
      { date: '2026-12-08', slot: 'lunch', title: 'Githeri' },
      { date: '2026-12-08', slot: 'supper', title: 'Rice & Ndengu' },
    ]);
  });

  it('extracts title and multi-line content for scanned personal notes', () => {
    const visionNote = normalizeVisionNote({
      title: 'Weekend Checklist',
      content: 'Pick up dry cleaning\n\nCall landlord before 5pm',
    });
    expect(visionNote).toEqual({
      title: 'Weekend Checklist',
      content: 'Pick up dry cleaning\n\nCall landlord before 5pm',
    });

    const localNote = parseScannedNoteText('Gift Ideas\nWatch strap\nCoffee mug\nNotebook');
    expect(localNote).toEqual({
      title: 'Gift Ideas',
      content: 'Watch strap\nCoffee mug\nNotebook',
    });
  });
});
