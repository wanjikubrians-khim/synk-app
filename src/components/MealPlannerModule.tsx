'use client';

import React, { useState } from 'react';
import { useSynk } from '@/lib/store';
import { MealPlan } from '@/types';
import { Utensils, ChefHat, Plus, Trash2, Calendar, ShoppingBag } from 'lucide-react';

export function MealPlannerModule() {
  const { mealPlans, activeSpaceId, spaces, addMealPlan, deleteMealPlan, addRestockItem } = useSynk();
  const [showAddSheet, setShowAddSheet] = useState(false);
  const [planDate, setPlanDate] = useState('2026-11-29');
  const [mealType, setMealType] = useState<MealPlan['meal_type']>('dinner');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [ingredientToPush, setIngredientToPush] = useState('');
  const [pushedMessage, setPushedMessage] = useState<string | null>(null);

  const filteredMeals = mealPlans.filter((m) => {
    if (activeSpaceId === 'all') return true;
    return m.space_id === activeSpaceId;
  });

  const sortedMeals = [...filteredMeals].sort(
    (a, b) => new Date(a.plan_date).getTime() - new Date(b.plan_date).getTime()
  );

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title) return;
    addMealPlan({
      space_id: activeSpaceId !== 'all' ? activeSpaceId : spaces[0]?.id || '',
      plan_date: planDate,
      meal_type: mealType,
      title,
      notes,
    });
    setTitle('');
    setNotes('');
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

  return (
    <div className="space-y-4">
      {/* Action Row */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => setShowAddSheet(true)}
          className="w-full flex items-center justify-center gap-2 py-3.5 px-5 rounded-full bg-[#181A1D] text-white text-xs font-bold shadow-soft transition-transform active:scale-98"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>Plan A Meal</span>
        </button>
      </div>

      {pushedMessage && (
        <div className="p-3.5 rounded-2xl bg-[#E6F8F3] text-[#00BA88] text-xs font-bold flex items-center gap-2 shadow-sm">
          <ShoppingBag className="w-4 h-4" />
          <span>{pushedMessage}</span>
        </div>
      )}

      {/* Meals Feed */}
      <div className="space-y-3">
        {sortedMeals.length === 0 ? (
          <div className="text-center py-14 px-4 rounded-[32px] bg-white shadow-soft text-[#7E8695]">
            <ChefHat className="w-8 h-8 mx-auto mb-2 text-[#A3AAB8]" />
            <p className="text-sm font-bold text-[#111315]">No meals planned</p>
            <p className="text-xs mt-1 text-[#7E8695]">Plan dinners or batch preps for the week.</p>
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
                className="bg-white rounded-[28px] p-4 shadow-card border border-black/[0.03] space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#D97706]">
                        {meal.meal_type}
                      </span>
                      <span className="text-xs text-[#7E8695] font-semibold flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-[#A3AAB8]" />
                        {dateLabel}
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold text-[#111315] tracking-tight">{meal.title}</h3>
                  </div>

                  <button
                    onClick={() => deleteMealPlan(meal.id)}
                    className="p-1.5 text-[#A3AAB8] hover:text-[#FF3B69]"
                    title="Remove"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {meal.notes && (
                  <p className="text-xs text-[#7E8695] bg-[#F9FAFB] p-3 rounded-2xl leading-relaxed">
                    {meal.notes}
                  </p>
                )}

                {/* Quick Add Ingredient to Grocery Restock */}
                <div className="pt-2 border-t border-[#F4F6F8] flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Missing ingredient..."
                    value={ingredientToPush}
                    onChange={(e) => setIngredientToPush(e.target.value)}
                    className="flex-1 bg-[#F4F6F8] rounded-xl px-3.5 py-2 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                  />
                  <button
                    onClick={() => handlePushToRestock(meal)}
                    className="px-3.5 py-2 rounded-xl bg-[#181A1D] text-white text-xs font-bold flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform"
                  >
                    <ShoppingBag className="w-3.5 h-3.5 text-[#00BA88]" />
                    <span>To Restock</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ADD MEAL SHEET */}
      {showAddSheet && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex flex-col justify-end p-4">
          <div className="absolute inset-0" onClick={() => setShowAddSheet(false)} />

          <div className="relative bg-white rounded-[32px] p-6 pb-safe max-w-md w-full mx-auto shadow-2xl space-y-4">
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
                  placeholder="e.g. Handmade Pasta Night"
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
                    value={mealType}
                    onChange={(e) => setMealType(e.target.value as MealPlan['meal_type'])}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3 py-2.5 text-xs text-[#111315] focus:outline-none"
                  >
                    <option value="dinner">Dinner</option>
                    <option value="lunch">Lunch</option>
                    <option value="prep">Batch Prep</option>
                    <option value="breakfast">Breakfast</option>
                    <option value="snack">Snack</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Notes / Recipe</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Pick up parmesan cheese beforehand"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98 transition-transform mt-2 shadow-lg"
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
