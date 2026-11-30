'use client';

import React, { useState } from 'react';
import { useSynk } from '@/lib/store';
import { MealPlan } from '@/types';
import { ChefHat, Plus, Trash2, Calendar, ShoppingBag, Edit3, X } from 'lucide-react';
import { createWhatsAppShareUrl } from '@/lib/whatsapp';
import { WhatsAppIcon } from './icons/WhatsAppIcon';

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
  const {
    mealPlans,
    activeSpaceId,
    spaces,
    activePartnerName,
    addMealPlan,
    updateMealPlan,
    deleteMealPlan,
    addRestockItem,
  } = useSynk();
  const [durationFilter, setDurationFilter] = useState<DurationFilter>('week');
  const [showAddSheet, setShowAddSheet] = useState(false);
  const [pickerSpaceId, setPickerSpaceId] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [pushedMessage, setPushedMessage] = useState<string | null>(null);
  const [planDate, setPlanDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [mealTypeChoice, setMealTypeChoice] = useState('Dinner');
  const [customMealType, setCustomMealType] = useState('');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');

  // Edit meal state
  const [editingMeal, setEditingMeal] = useState<MealPlan | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPlanDate, setEditPlanDate] = useState('');
  const [editMealType, setEditMealType] = useState('Dinner');
  const [editNotes, setEditNotes] = useState('');

  const handleOpenEditMeal = (m: MealPlan) => {
    setEditingMeal(m);
    setEditTitle(m.title);
    setEditPlanDate(m.plan_date);
    setEditMealType(m.meal_type);
    setEditNotes(m.notes || '');
  };

  const handleSaveEditMeal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMeal || !editTitle.trim()) return;
    updateMealPlan(editingMeal.id, {
      title: editTitle.trim(),
      plan_date: editPlanDate,
      meal_type: editMealType.toLowerCase() as MealPlan['meal_type'],
      notes: editNotes.trim() || undefined,
    });
    setEditingMeal(null);
  };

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

  const handleOpenAddSheet = () => {
    setPickerSpaceId('');
    setAddError(null);
    setShowAddSheet(true);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const effectiveSpaceId = activeSpaceId !== 'all' ? activeSpaceId : pickerSpaceId;
    if (!effectiveSpaceId) {
      setAddError('Pick a space first');
      return;
    }

    const finalMealType = (
      mealTypeChoice === 'Custom' && customMealType
        ? customMealType.toLowerCase()
        : mealTypeChoice.toLowerCase()
    ) as MealPlan['meal_type'];

    const res = addMealPlan({
      space_id: effectiveSpaceId,
      plan_date: planDate,
      meal_type: finalMealType,
      title: title.trim(),
      notes: notes.trim() || undefined,
    });

    if (!res.success) {
      setAddError(res.message || 'Failed to add meal plan');
      return;
    }

    setTitle('');
    setNotes('');
    setCustomMealType('');
    setPickerSpaceId('');
    setAddError(null);
    setShowAddSheet(false);
  };

  const handleShareMealsWhatsApp = () => {
    if (sortedMeals.length === 0) return;
    const partner = activePartnerName ? ` ${activePartnerName}` : '';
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
              className="p-2 rounded-full bg-[#E6F8F3] text-[#25D366] hover:bg-[#d6f6e1] active:scale-95 transition-all shadow-sm"
              title="Share on WhatsApp"
            >
              <WhatsAppIcon className="w-4 h-4" />
            </button>
          )}

          <button
            onClick={handleOpenAddSheet}
            disabled={spaces.length === 0}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#181A1D] text-white text-xs font-bold shadow-soft active:scale-95 transition-transform disabled:opacity-50 disabled:pointer-events-none"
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
              onClick={handleOpenAddSheet}
              disabled={spaces.length === 0}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-95 transition-transform shadow-soft disabled:opacity-50 disabled:pointer-events-none"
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
                  <div 
                    onClick={() => handleOpenEditMeal(meal)}
                    className="space-y-1 min-w-0 cursor-pointer hover:opacity-85 transition-opacity"
                    title="Click to view and edit meal"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#D97706]">
                        {meal.meal_type}
                      </span>
                      {activeSpaceId === 'all' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F6F8] text-[#7E8695]">
                          {spaces.find((s) => s.id === meal.space_id)?.name || 'Space'}
                        </span>
                      )}
                      <span className="text-xs text-[#7E8695] font-semibold flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-[#A3AAB8]" />
                        {dateLabel}
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold text-[#111315] tracking-tight truncate flex items-center gap-1.5">
                      <span>{meal.title}</span>
                      <Edit3 className="w-2.5 h-2.5 text-[#A3AAB8]" />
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
        <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm flex flex-col justify-end p-3 sm:p-4 pb-4 sm:pb-10 overflow-y-auto">
          <div className="absolute inset-0" onClick={() => setShowAddSheet(false)} />

          <div className="relative bg-white rounded-[32px] p-5 sm:p-6 max-w-md w-full mx-auto shadow-2xl space-y-4 max-h-[85dvh] overflow-y-auto overscroll-contain my-auto sm:my-0">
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

            {addError && (
              <div className="p-3 rounded-2xl bg-[#FFF0F4] text-[#FF3B69] text-xs font-bold">
                {addError}
              </div>
            )}

            <form onSubmit={handleAddSubmit} className="space-y-3 pt-1">
              {activeSpaceId === 'all' && (
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Space</label>
                  <select
                    value={pickerSpaceId}
                    onChange={(e) => setPickerSpaceId(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2.5 text-xs text-[#111315] focus:outline-none"
                    required
                  >
                    <option value="" disabled>Select a space...</option>
                    {spaces.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.space_type})
                      </option>
                    ))}
                  </select>
                </div>
              )}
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

      {/* EDIT MEAL SHEET */}
      {editingMeal && (
        <div className="fixed inset-0 z-[70] bg-black/40 backdrop-blur-sm flex flex-col justify-end p-3 sm:p-4 pb-4 sm:pb-12 overflow-y-auto">
          <div className="absolute inset-0" onClick={() => setEditingMeal(null)} />

          <div className="relative bg-white rounded-[32px] p-5 sm:p-6 max-w-md w-full mx-auto shadow-2xl space-y-4 max-h-[85dvh] overflow-y-auto overscroll-contain my-auto sm:my-0">
            <div className="w-12 h-1.5 rounded-full bg-[#EAECEF] mx-auto -mt-2 mb-2" />

            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[#111315]">Edit Planned Meal</h3>
                <p className="text-xs text-[#7E8695]">Change recipe, date, or notes</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingMeal(null)}
                className="p-1 rounded-full text-[#7E8695] hover:bg-[#F4F6F8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditMeal} className="space-y-3 pt-1">
              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Meal Title</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Date</label>
                  <input
                    type="date"
                    value={editPlanDate}
                    onChange={(e) => setEditPlanDate(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3 py-2 text-xs text-[#111315] focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Meal Type</label>
                  <select
                    value={editMealType}
                    onChange={(e) => setEditMealType(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3 py-2 text-xs text-[#111315] focus:outline-none capitalize"
                  >
                    {PRESET_MEAL_TYPES.filter(t => t !== 'Custom').map((t) => (
                      <option key={t} value={t.toLowerCase()}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Notes / Recipe</label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  className="flex-1 py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98 shadow-md"
                >
                  Save Changes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteMealPlan(editingMeal.id);
                    setEditingMeal(null);
                  }}
                  className="px-4 py-3.5 rounded-full bg-[#FFF0F4] text-[#FF3B69] hover:bg-[#FFE0E8] text-xs font-bold active:scale-95"
                  title="Delete meal"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
