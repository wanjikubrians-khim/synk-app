'use client';

import React, { useState } from 'react';
import { useSynk } from '@/lib/store';
import { MealPlan } from '@/types';
import { Utensils, ChefHat, Plus, Trash2, Calendar, ShoppingBag, MessageCircle, Clock } from 'lucide-react';
import { createWhatsAppShareUrl } from '@/lib/whatsapp';

type DurationFilter = 'week' | 'weekend' | 'two-weeks' | 'month' | 'all';

const PRESET_MEAL_TYPES = [
  'Dinner',
  'Brunch',
  'Lunch',
  'Breakfast',
  'Meal Prep',
  'Late Snack',
  'Custom',
];

export function MealPlannerModule() {
  const { mealPlans, activeSpaceId, spaces, activeSpace, addMealPlan, deleteMealPlan, addRestockItem } = useSynk();
  const [durationFilter, setDurationFilter] = useState<DurationFilter>('week');
  const [showAddSheet, setShowAddSheet] = useState(false);
  const [planDate, setPlanDate] = useState('2026-11-29');
  const [mealTypeChoice, setMealTypeChoice] = useState('Dinner');
  const [customMealType, setCustomMealType] = useState('');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [ingredientToPush, setIngredientToPush] = useState('');
  const [pushedMessage, setPushedMessage] = useState<string | null>(null);

  const filteredMealsBySpace = mealPlans.filter((m) => {
    if (activeSpaceId === 'all') return true;
    return m.space_id === activeSpaceId;
  });

  // Filter meals based on selected duration
  const now = new Date('2026-11-29').getTime();
  const filteredMeals = filteredMealsBySpace.filter((m) => {
    const mealTime = new Date(m.plan_date).getTime();
    const dayOfWeek = new Date(m.plan_date).getDay(); // 0 is Sun, 5 is Fri, 6 is Sat

    if (durationFilter === 'weekend') {
      return dayOfWeek === 0 || dayOfWeek === 5 || dayOfWeek === 6;
    }
    if (durationFilter === 'week') {
      return mealTime >= now - 86400000 && mealTime <= now + 7 * 86400000;
    }
    if (durationFilter === 'two-weeks') {
      return mealTime >= now - 86400000 && mealTime <= now + 14 * 86400000;
    }
    if (durationFilter === 'month') {
      return mealTime >= now - 86400000 && mealTime <= now + 30 * 86400000;
    }
    return true; // 'all'
  });

  const sortedMeals = [...filteredMeals].sort(
    (a, b) => new Date(a.plan_date).getTime() - new Date(b.plan_date).getTime()
  );

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title) return;

    const finalMealType = (
      mealTypeChoice === 'Custom' && customMealType
        ? customMealType.toLowerCase()
        : mealTypeChoice.toLowerCase()
    ) as MealPlan['meal_type'];

    addMealPlan({
      space_id: activeSpaceId !== 'all' ? activeSpaceId : spaces[0]?.id || '',
      plan_date: planDate,
      meal_type: finalMealType,
      title,
      notes,
    });

    setTitle('');
    setNotes('');
    setCustomMealType('');
    setShowAddSheet(false);
  };

  const handlePushToRestock = (meal: MealPlan) => {
    if (!ingredientToPush) return;
    addRestockItem({
      space_id: meal.space_id,
      name: ingredientToPush,
      category: 'produce',
      is_low: true,
      is_completed: false,
    });
    setPushedMessage(`Added "${ingredientToPush}" to restock list`);
    setIngredientToPush('');
    setTimeout(() => setPushedMessage(null), 3000);
  };

  const handleShareMealsWhatsApp = () => {
    if (sortedMeals.length === 0) return;
    const partner = activeSpace?.partner_name ? ` ${activeSpace.partner_name}` : '';
    const text =
      `Hey${partner}! Here is our meal plan for the upcoming days:\n\n` +
      sortedMeals
        .map((m) => {
          const d = new Date(m.plan_date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
          return `*${d} · ${m.meal_type.toUpperCase()}*: ${m.title}${m.notes ? ` (${m.notes})` : ''}`;
        })
        .join('\n\n') +
      `\n\nSent via Synk`;

    window.open(createWhatsAppShareUrl(text), '_blank');
  };

  return (
    <div className="space-y-5">
      {/* Top Header & Serene Actions */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-extrabold text-[#111315] tracking-tight">
            Meal Journal
          </h2>
          <p className="text-xs text-[#7E8695] mt-0.5">
            {sortedMeals.length} planned meals
          </p>
        </div>

        <div className="flex items-center gap-2">
          {sortedMeals.length > 0 && (
            <button
              onClick={handleShareMealsWhatsApp}
              className="p-2 rounded-full bg-[#E6F8F3] text-[#00BA88] hover:bg-[#d4f6eb] active:scale-95 transition-all"
              title="Share on WhatsApp"
            >
              <MessageCircle className="w-4 h-4" />
            </button>
          )}

          <button
            onClick={() => setShowAddSheet(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#181A1D] text-white text-xs font-bold shadow-soft active:scale-95 transition-transform"
          >
            <Plus className="w-3.5 h-3.5 stroke-[3]" />
            <span>Plan Meal</span>
          </button>
        </div>
      </div>

      {/* Customizable Durations Filter (Weekly, Weekend Focus, 2 Weeks, Month) */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
        {[
          { key: 'week', label: 'This Week' },
          { key: 'weekend', label: 'Weekend' },
          { key: 'two-weeks', label: '2 Weeks' },
          { key: 'month', label: 'Month' },
        ].map((item) => (
          <button
            key={item.key}
            onClick={() => setDurationFilter(item.key as DurationFilter)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
              durationFilter === item.key
                ? 'bg-[#181A1D] text-white shadow-sm'
                : 'bg-white text-[#7E8695] border border-black/[0.03] hover:text-[#111315]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {pushedMessage && (
        <div className="p-3 rounded-2xl bg-[#E6F8F3] text-[#00BA88] text-xs font-bold flex items-center gap-2 shadow-sm animate-fade-in">
          <ShoppingBag className="w-4 h-4" />
          <span>{pushedMessage}</span>
        </div>
      )}

      {/* Meals Feed */}
      <div className="space-y-3">
        {sortedMeals.length === 0 ? (
          <div className="text-center py-12 px-4 rounded-[32px] bg-white shadow-card border border-black/[0.02] text-[#7E8695] space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#E6F8F3] flex items-center justify-center text-[#00BA88] mx-auto">
              <ChefHat className="w-6 h-6 stroke-[2]" />
            </div>
            <div>
              <p className="text-sm font-extrabold text-[#111315]">No meals planned yet</p>
              <p className="text-xs mt-1 text-[#7E8695] max-w-xs mx-auto">
                Schedule your dinners, weekend brunches, or prep sessions to stay organized.
              </p>
            </div>
            <button
              onClick={() => setShowAddSheet(true)}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-95 transition-transform shadow-soft"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
              <span>Plan First Meal</span>
            </button>
          </div>
        ) : (
          sortedMeals.map((meal) => {
            const dateObj = new Date(meal.plan_date);
            const dateLabel = dateObj.toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
            });

            return (
              <div
                key={meal.id}
                className="bg-white rounded-[26px] p-4 shadow-card border border-black/[0.015] space-y-2.5 transition-transform active:scale-[0.99]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#D97706]">
                        {meal.meal_type}
                      </span>
                      <span className="text-xs text-[#7E8695] font-semibold flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-[#A3AAB8]" />
                        {dateLabel}
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold text-[#111315] tracking-tight truncate">
                      {meal.title}
                    </h3>
                  </div>

                  <button
                    onClick={() => deleteMealPlan(meal.id)}
                    className="p-1.5 text-[#A3AAB8] hover:text-[#FF3B69] active:scale-90 transition-transform"
                    title="Remove"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {meal.notes && (
                  <div className="flex items-center justify-between gap-2 bg-[#F9FAFB] p-2.5 rounded-2xl">
                    <p className="text-xs text-[#7E8695] truncate">
                      {meal.notes}
                    </p>
                    <button
                      onClick={() => {
                        addRestockItem({
                          space_id: meal.space_id,
                          name: meal.notes || meal.title,
                          category: 'produce',
                          is_low: true,
                          is_completed: false,
                        });
                        setPushedMessage(`Added to restock grocery list`);
                        setTimeout(() => setPushedMessage(null), 2500);
                      }}
                      className="text-[10px] font-bold text-[#00BA88] hover:underline shrink-0"
                    >
                      + To Restock
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* ADD MEAL SHEET (Elevated z-[70] with bottom padding so submit button is 100% visible) */}
      {showAddSheet && (
        <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm flex flex-col justify-end p-4 pb-10">
          <div className="absolute inset-0" onClick={() => setShowAddSheet(false)} />

          <div className="relative bg-white rounded-[32px] p-6 max-w-md w-full mx-auto shadow-2xl space-y-4">
            <div className="w-12 h-1.5 rounded-full bg-[#EAECEF] mx-auto -mt-2 mb-2" />

            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#111315]">Plan A Meal</h3>
              <button
                type="button"
                onClick={() => setShowAddSheet(false)}
                className="text-xs font-bold text-[#7E8695]"
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-3 pt-1">
              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Dish Name</label>
                <input
                  type="text"
                  placeholder="e.g. Avocado Toast Brunch or Steak Night"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Date</label>
                  <input
                    type="date"
                    value={planDate}
                    onChange={(e) => setPlanDate(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3 py-2.5 text-xs text-[#111315] focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Meal Type</label>
                  <select
                    value={mealTypeChoice}
                    onChange={(e) => setMealTypeChoice(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3 py-2.5 text-xs text-[#111315] focus:outline-none"
                  >
                    {PRESET_MEAL_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {mealTypeChoice === 'Custom' && (
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Custom Meal Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Sunday Roast or Pre-Date Nibbles"
                    value={customMealType}
                    onChange={(e) => setCustomMealType(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                    required
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Notes / Recipe</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Pick up ingredients beforehand"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                />
              </div>

              {/* Action Button: Fully visible, elevated */}
              <button
                type="submit"
                className="w-full py-4 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98 transition-transform mt-3 shadow-lg"
              >
                Save Meal
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
