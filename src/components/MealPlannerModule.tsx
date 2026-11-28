'use client';

import React, { useState } from 'react';
import { useSynk } from '@/lib/store';
import { MealPlan } from '@/types';
import { Utensils, ChefHat, Plus, Trash2, Calendar, ShoppingBag } from 'lucide-react';

export function MealPlannerModule() {
  const { mealPlans, activeSpaceId, spaces, addMealPlan, deleteMealPlan, addRestockItem } = useSynk();
  const [showAddModal, setShowAddModal] = useState(false);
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
    setShowAddModal(false);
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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-zinc-900/60 border border-zinc-800 p-4 rounded-2xl">
        <div>
          <h2 className="text-lg font-bold text-zinc-100 flex items-center gap-2">
            <Utensils className="w-5 h-5 text-amber-500" />
            Meal Prep & Dinner Board
          </h2>
          <p className="text-xs text-zinc-400">
            Plan dinners together or batch-cook solo lunches for the week.
          </p>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold shadow-lg shadow-amber-600/20 transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>Plan Meal</span>
        </button>
      </div>

      {pushedMessage && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-medium flex items-center gap-2">
          <ShoppingBag className="w-4 h-4" />
          <span>{pushedMessage}</span>
        </div>
      )}

      {/* Meals Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {sortedMeals.length === 0 ? (
          <div className="col-span-full text-center py-12 rounded-2xl border border-dashed border-zinc-800 text-zinc-500 text-xs">
            <ChefHat className="w-8 h-8 mx-auto mb-2 opacity-40 text-zinc-400" />
            No meals planned. Add dinners, cook dates, or meal prep batches.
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
                className="p-4 rounded-2xl border border-zinc-800 bg-zinc-900/80 hover:border-zinc-700 transition-all space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 uppercase tracking-wider font-mono">
                        {meal.meal_type}
                      </span>
                      <span className="text-xs text-zinc-400 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {dateLabel}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-zinc-100">{meal.title}</h3>
                  </div>

                  <button
                    onClick={() => deleteMealPlan(meal.id)}
                    className="p-1 rounded text-zinc-500 hover:text-rose-400"
                    title="Remove meal"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {meal.notes && (
                  <p className="text-xs text-zinc-400 italic bg-zinc-950/60 p-2.5 rounded-lg border border-zinc-800/80">
                    {meal.notes}
                  </p>
                )}

                {/* Quick Add Ingredient to Grocery Restock */}
                <div className="pt-2 border-t border-zinc-800/80 flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Add missing ingredient..."
                    value={ingredientToPush}
                    onChange={(e) => setIngredientToPush(e.target.value)}
                    className="flex-1 bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1 text-xs text-zinc-200 placeholder-zinc-600 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                  <button
                    onClick={() => handlePushToRestock(meal)}
                    className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-medium flex items-center gap-1 transition-colors"
                  >
                    <ShoppingBag className="w-3 h-3" />
                    <span>To Restock</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ADD MEAL MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-md w-full p-6 shadow-2xl text-zinc-100">
            <h3 className="text-lg font-bold mb-1 flex items-center gap-2">
              <Utensils className="w-5 h-5 text-amber-500" />
              Plan A Meal
            </h3>
            <p className="text-xs text-zinc-400 mb-4">
              Schedule cooking sessions or date dinners.
            </p>

            <form onSubmit={handleAddSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  Dish or Dinner Title
                </label>
                <input
                  type="text"
                  placeholder="e.g., Homemade Gnocchi & Brown Butter Sage"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    value={planDate}
                    onChange={(e) => setPlanDate(e.target.value)}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    Meal Type
                  </label>
                  <select
                    value={mealType}
                    onChange={(e) => setMealType(e.target.value as MealPlan['meal_type'])}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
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
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  Recipe Notes / Prep Instructions
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g., Marinate meat overnight. Need to buy ricotta."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-zinc-400 hover:text-zinc-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white transition-colors"
                >
                  Save Meal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
