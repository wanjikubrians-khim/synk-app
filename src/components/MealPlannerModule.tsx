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
          className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-[#ffd60a] active:bg-[#e6c008] text-black text-xs font-bold shadow-sm transition-transform active:scale-98"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>Plan A Meal</span>
        </button>
      </div>

      {pushedMessage && (
        <div className="p-3 rounded-2xl bg-[#30d158]/15 border border-[#30d158]/30 text-[#30d158] text-xs font-semibold flex items-center gap-2">
          <ShoppingBag className="w-4 h-4" />
          <span>{pushedMessage}</span>
        </div>
      )}

      {/* Meals Feed */}
      <div className="space-y-2.5">
        {sortedMeals.length === 0 ? (
          <div className="text-center py-14 px-4 rounded-3xl bg-[#121214] border border-[#262629] text-[#8e8e93]">
            <ChefHat className="w-8 h-8 mx-auto mb-2 text-[#48484a]" />
            <p className="text-sm font-semibold text-white">No meals planned</p>
            <p className="text-xs mt-1 text-[#8e8e93]">Plan dinners or batch preps for the week.</p>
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
                className="bg-[#121214] border border-[#262629] rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#ffd60a]/15 text-[#ffd60a] border border-[#ffd60a]/30">
                        {meal.meal_type}
                      </span>
                      <span className="text-xs text-[#8e8e93] flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {dateLabel}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-white tracking-tight">{meal.title}</h3>
                  </div>

                  <button
                    onClick={() => deleteMealPlan(meal.id)}
                    className="p-1 rounded text-[#8e8e93] hover:text-[#ff453a]"
                    title="Remove"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {meal.notes && (
                  <p className="text-xs text-[#aeaeb2] bg-[#1c1c1e] p-2.5 rounded-xl leading-relaxed">
                    {meal.notes}
                  </p>
                )}

                {/* Quick Add Ingredient to Grocery Restock */}
                <div className="pt-2 border-t border-[#262629] flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Missing ingredient..."
                    value={ingredientToPush}
                    onChange={(e) => setIngredientToPush(e.target.value)}
                    className="flex-1 bg-[#1c1c1e] border border-[#2c2c2e] rounded-xl px-3 py-1.5 text-xs text-white placeholder-[#8e8e93] focus:outline-none"
                  />
                  <button
                    onClick={() => handlePushToRestock(meal)}
                    className="px-3 py-1.5 rounded-xl bg-[#2c2c2e] active:bg-[#3a3a3c] text-white text-xs font-semibold flex items-center gap-1 shrink-0"
                  >
                    <ShoppingBag className="w-3.5 h-3.5 text-[#30d158]" />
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
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex flex-col justify-end">
          <div className="absolute inset-0" onClick={() => setShowAddSheet(false)} />

          <div className="relative bg-[#1c1c1e] border-t border-[#2c2c2e] rounded-t-3xl p-5 pb-safe max-w-md w-full mx-auto shadow-2xl space-y-4">
            <div className="w-10 h-1 rounded-full bg-[#3a3a3c] mx-auto -mt-1 mb-2" />

            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white tracking-tight">Plan A Meal</h3>
              <button
                type="button"
                onClick={() => setShowAddSheet(false)}
                className="text-xs font-semibold text-[#8e8e93]"
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-3 pt-1">
              <div>
                <label className="block text-[11px] font-semibold text-[#8e8e93] mb-1">Dish Name</label>
                <input
                  type="text"
                  placeholder="e.g. Handmade Pasta Night"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-[#2c2c2e] border border-[#3a3a3c] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#8e8e93] focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#8e8e93] mb-1">Date</label>
                  <input
                    type="date"
                    value={planDate}
                    onChange={(e) => setPlanDate(e.target.value)}
                    className="w-full bg-[#2c2c2e] border border-[#3a3a3c] rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#8e8e93] mb-1">Meal Type</label>
                  <select
                    value={mealType}
                    onChange={(e) => setMealType(e.target.value as MealPlan['meal_type'])}
                    className="w-full bg-[#2c2c2e] border border-[#3a3a3c] rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none"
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
                <label className="block text-[11px] font-semibold text-[#8e8e93] mb-1">Notes / Recipe</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Pick up parmesan cheese beforehand"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full bg-[#2c2c2e] border border-[#3a3a3c] rounded-xl px-3.5 py-2 text-xs text-white placeholder-[#8e8e93] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#ffd60a] text-black text-xs font-bold active:scale-98 transition-transform mt-2"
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
