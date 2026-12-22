'use client';

import React, { useState } from 'react';
import { useSynk } from '@/lib/store';
import { WishlistItem, GoalFrequency, Commitment } from '@/types';
import { PiggyBank, Plus, CheckCircle2, ExternalLink, Calendar, Edit3, Trash2, X } from 'lucide-react';
import { BudgetPlannerModule } from './BudgetPlannerModule';
import { LifeVisionModule } from './LifeVisionModule';
import { getHiddenPagesForSpace } from '@/lib/space-pages';

interface WishlistFinancesModuleProps {
  initialBudgetId?: string | null;
  onClearInitialBudget?: () => void;
  onOpenCommitment?: (commitment: Commitment) => void;
}

const FREQUENCY_OPTIONS: { key: GoalFrequency; label: string; desc: string }[] = [
  { key: 'monthly', label: 'Monthly Goal', desc: 'Saved or spent each month' },
  { key: 'weekly', label: 'Weekly Goal', desc: 'Saved or budgeted each week' },
  { key: 'date', label: 'By Target Date', desc: 'A specific target deadline' },
  { key: 'general', label: 'General Savings', desc: 'Open goal without a deadline' },
];

function sanitizeDateOnly(val?: string): string | undefined {
  if (!val) return undefined;
  const match = val.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : undefined;
}

function getCurrentYearMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getEndOfMonthDate(yearMonth: string): string {
  const parts = yearMonth.split('-');
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const lastDay = new Date(y, m, 0).getDate();
  return `${parts[0]}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

export function WishlistFinancesModule({
  initialBudgetId,
  onClearInitialBudget,
  onOpenCommitment,
}: WishlistFinancesModuleProps = {}) {
  const { wishlistItems, budgetPlans, activeSpaceId, spaces, addWishlistItem, updateWishlistItem, deleteWishlistItem, contributeToWishlist } = useSynk();
  const [financeModeChoice, setFinanceMode] = useState<'goals' | 'vision' | 'budget'>(
    initialBudgetId ? 'budget' : 'goals'
  );
  const hiddenPages = getHiddenPagesForSpace(spaces, activeSpaceId);
  const goalsHidden = hiddenPages.has('goals');
  const budgetHidden = hiddenPages.has('budget');
  const financeMode: 'goals' | 'vision' | 'budget' =
    financeModeChoice === 'vision'
      ? 'vision'
      : goalsHidden && !budgetHidden
        ? 'budget'
        : budgetHidden
          ? 'goals'
          : financeModeChoice;
  const showFinanceSwitcher = !goalsHidden && !budgetHidden;
  const [prevInitialBudgetId, setPrevInitialBudgetId] = useState<string | null>(initialBudgetId || null);

  if ((initialBudgetId || null) !== prevInitialBudgetId) {
    setPrevInitialBudgetId(initialBudgetId || null);
    if (initialBudgetId) {
      setFinanceMode('budget');
    }
  }
  
  const [currency, setCurrency] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('synk_currency_pref') || 'KSh';
    }
    return 'KSh';
  });

  const handleCurrencyChange = (newCurr: string) => {
    setCurrency(newCurr);
    try {
      localStorage.setItem('synk_currency_pref', newCurr);
    } catch {}
  };

  const formatMoney = (amount: number, curr = currency) => {
    return `${curr} ${Math.round(amount || 0).toLocaleString()}`;
  };

  const [selectedFilter, setSelectedFilter] = useState<'all' | GoalFrequency>('all');
  const [showAddSheet, setShowAddSheet] = useState(false);
  const [pickerSpaceId, setPickerSpaceId] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [activeItem, setActiveItem] = useState<WishlistItem | null>(null);
  const [isEditingActive, setIsEditingActive] = useState(false);
  const [quickAmounts, setQuickAmounts] = useState<Record<string, string>>({});

  // Form states (Add)
  const [title, setTitle] = useState('');
  const [targetAmount, setTargetAmount] = useState('100');
  const [frequency, setFrequency] = useState<GoalFrequency>('monthly');
  const [targetMonth, setTargetMonth] = useState(getCurrentYearMonth);
  const [isRecurringMonthly, setIsRecurringMonthly] = useState(false);
  const [targetDate, setTargetDate] = useState('');
  const [url, setUrl] = useState('');

  // Form states (Edit)
  const [editTitle, setEditTitle] = useState('');
  const [editTargetAmount, setEditTargetAmount] = useState('100');
  const [editCurrentAmount, setEditCurrentAmount] = useState('0');
  const [editFrequency, setEditFrequency] = useState<GoalFrequency>('monthly');
  const [editTargetMonth, setEditTargetMonth] = useState(getCurrentYearMonth);
  const [editIsRecurringMonthly, setEditIsRecurringMonthly] = useState(false);
  const [editTargetDate, setEditTargetDate] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [customAddAmount, setCustomAddAmount] = useState('');

  const filteredItems = wishlistItems
    .filter((w) => (activeSpaceId === 'all' ? true : w.space_id === activeSpaceId))
    .filter((w) => {
      if (selectedFilter === 'all') return true;
      const itemFreq = w.frequency || (w.target_date ? 'date' : 'monthly');
      return itemFreq === selectedFilter;
    });

  const handleOpenAddSheet = () => {
    setPickerSpaceId('');
    setAddError(null);
    setShowAddSheet(true);
  };

  const handleOpenCard = (item: WishlistItem) => {
    setActiveItem(item);
    setIsEditingActive(false);
    setEditTitle(item.title);
    setEditTargetAmount(String(item.target_amount));
    setEditCurrentAmount(String(item.current_amount));
    const itemFreq = item.frequency || (item.target_date ? 'date' : 'monthly');
    setEditFrequency(itemFreq);
    if (itemFreq === 'monthly') {
      if (item.target_date) {
        setEditTargetMonth(item.target_date.substring(0, 7));
        setEditIsRecurringMonthly(false);
      } else {
        setEditTargetMonth(getCurrentYearMonth());
        setEditIsRecurringMonthly(true);
      }
    } else {
      setEditTargetMonth(getCurrentYearMonth());
      setEditIsRecurringMonthly(false);
    }
    setEditTargetDate(item.target_date || (item.cooling_until ? item.cooling_until.split('T')[0] : ''));
    setEditUrl(item.url || '');
    setCustomAddAmount('');
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const effectiveSpaceId = activeSpaceId !== 'all' ? activeSpaceId : pickerSpaceId;
    if (!effectiveSpaceId) {
      setAddError('Pick a space first');
      return;
    }

    let sanitizedDate: string | undefined;
    if (frequency === 'date') {
      sanitizedDate = sanitizeDateOnly(targetDate);
    } else if (frequency === 'monthly') {
      sanitizedDate = isRecurringMonthly ? undefined : getEndOfMonthDate(targetMonth);
    }

    const res = addWishlistItem({
      space_id: effectiveSpaceId,
      title: title.trim(),
      target_amount: Math.max(0, parseFloat(targetAmount) || 0),
      current_amount: 0,
      frequency,
      target_date: sanitizedDate,
      cooling_hours: frequency === 'weekly' ? 7 : frequency === 'monthly' ? 30 : 0,
      cooling_until: sanitizedDate ? `${sanitizedDate}T23:59:59.000Z` : undefined,
      url: url.trim() || undefined,
      is_purchased: false,
    });

    if (!res.success) {
      setAddError(res.message || 'Failed to add goal');
      return;
    }

    setTitle('');
    setTargetAmount('100');
    setFrequency('monthly');
    setTargetMonth(getCurrentYearMonth());
    setIsRecurringMonthly(false);
    setTargetDate('');
    setUrl('');
    setPickerSpaceId('');
    setAddError(null);
    setShowAddSheet(false);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem || !editTitle.trim()) return;

    const targetVal = Math.max(0, parseFloat(editTargetAmount) || 0);
    const currentVal = Math.max(0, parseFloat(editCurrentAmount) || 0);

    let sanitizedDate: string | undefined;
    if (editFrequency === 'date') {
      sanitizedDate = sanitizeDateOnly(editTargetDate);
    } else if (editFrequency === 'monthly') {
      sanitizedDate = editIsRecurringMonthly ? undefined : getEndOfMonthDate(editTargetMonth);
    }

    updateWishlistItem(activeItem.id, {
      title: editTitle.trim(),
      target_amount: targetVal,
      current_amount: currentVal,
      frequency: editFrequency,
      target_date: sanitizedDate,
      cooling_until: sanitizedDate ? `${sanitizedDate}T23:59:59.000Z` : undefined,
      url: editUrl.trim() || undefined,
      is_purchased: targetVal > 0 && currentVal >= targetVal,
    });

    setActiveItem({
      ...activeItem,
      title: editTitle.trim(),
      target_amount: targetVal,
      current_amount: currentVal,
      frequency: editFrequency,
      target_date: sanitizedDate,
      url: editUrl.trim() || undefined,
      is_purchased: targetVal > 0 && currentVal >= targetVal,
    });

    setIsEditingActive(false);
  };

  const handleAddCustomMoney = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem) return;
    const addVal = parseFloat(customAddAmount);
    if (!addVal || addVal <= 0) return;

    contributeToWishlist(activeItem.id, addVal);
    const newCurrent = Math.min(activeItem.current_amount + addVal, activeItem.target_amount);
    setActiveItem({
      ...activeItem,
      current_amount: newCurrent,
      is_purchased: newCurrent >= activeItem.target_amount,
    });
    setCustomAddAmount('');
  };

  const handleDeleteActive = () => {
    if (!activeItem) return;
    if (confirm(`Are you sure you want to delete "${activeItem.title}"?`)) {
      deleteWishlistItem(activeItem.id);
      setActiveItem(null);
    }
  };

  const getFrequencyBadge = (item: WishlistItem) => {
    const freq = item.frequency || (item.target_date ? 'date' : 'monthly');
    if (freq === 'weekly') return 'Weekly Goal';
    if (freq === 'monthly') {
      if (item.target_date) {
        const parts = item.target_date.split('-');
        if (parts.length >= 2) {
          const y = parseInt(parts[0], 10);
          const m = parseInt(parts[1], 10);
          const dateObj = new Date(y, m - 1, 1);
          const label = dateObj.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
          return `${label} Goal`;
        }
      }
      return 'Recurring Monthly';
    }
    if (freq === 'date' && (item.target_date || item.cooling_until)) {
      const d = item.target_date || item.cooling_until?.split('T')[0];
      return `Target: ${d}`;
    }
    return 'General Savings';
  };

  const budgetCount = budgetPlans.filter(
    (b) => activeSpaceId === 'all' || b.space_id === activeSpaceId
  ).length;

  return (
    <div className="space-y-4">
      {/* Top Mode Switcher: Savings Goals | Life Vision | Budget Plan */}
      {showFinanceSwitcher && (
      <div className="bg-[#EAECEF]/80 p-1 rounded-full grid grid-cols-3 gap-1">
        <button
          type="button"
          onClick={() => setFinanceMode('goals')}
          className={`py-2 px-2.5 rounded-full text-xs font-bold transition-all flex items-center justify-center gap-1 whitespace-nowrap ${
            financeMode === 'goals'
              ? 'bg-white text-[#111315] shadow-xs'
              : 'text-[#7E8695] hover:text-[#111315]'
          }`}
        >
          <span>Savings</span>
        </button>
        <button
          type="button"
          onClick={() => setFinanceMode('vision')}
          className={`py-2 px-2.5 rounded-full text-xs font-bold transition-all flex items-center justify-center gap-1 whitespace-nowrap ${
            financeMode === 'vision'
              ? 'bg-white text-[#111315] shadow-xs'
              : 'text-[#7E8695] hover:text-[#111315]'
          }`}
        >
          <span>Life Vision</span>
        </button>
        <button
          type="button"
          onClick={() => setFinanceMode('budget')}
          className={`py-2 px-2.5 rounded-full text-xs font-bold transition-all flex items-center justify-center gap-1 whitespace-nowrap ${
            financeMode === 'budget'
              ? 'bg-white text-[#111315] shadow-xs'
              : 'text-[#7E8695] hover:text-[#111315]'
          }`}
        >
          <span>Budget</span>
          {budgetCount > 0 && (
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                financeMode === 'budget' ? 'bg-[#E6F8F3] text-[#00BA88]' : 'bg-white/70 text-[#7E8695]'
              }`}
            >
              {budgetCount}
            </span>
          )}
        </button>
      </div>
      )}

      {/* Top Header & Shared Currency Selector */}
      {financeMode !== 'vision' && (
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-extrabold text-[#111315] tracking-tight">
            {financeMode === 'budget' ? 'Budget Planner' : 'Goals & Savings'}
          </h2>
          <p className="text-xs text-[#7E8695] mt-0.5">
            {financeMode === 'budget'
              ? 'Auto-calculates item costs as you add them'
              : `${filteredItems.length} active ${filteredItems.length === 1 ? 'goal' : 'goals'}`}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Currency Selector */}
          <select
            value={currency}
            onChange={(e) => handleCurrencyChange(e.target.value)}
            className="bg-white border border-black/[0.08] text-[#111315] text-[11px] font-bold rounded-full px-2.5 py-1.5 focus:outline-none shadow-xs cursor-pointer"
            title="Currency"
          >
            <option value="KSh">KSh</option>
            <option value="$">$</option>
            <option value="€">€</option>
            <option value="£">£</option>
          </select>

          {financeMode === 'goals' && (
            <button
              onClick={handleOpenAddSheet}
              disabled={spaces.length === 0}
              className="flex items-center gap-1 px-3.5 py-2 rounded-full bg-[#181A1D] text-white text-xs font-bold whitespace-nowrap shadow-soft active:scale-95 transition-transform disabled:opacity-50 disabled:pointer-events-none"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3] shrink-0" />
              <span>New Goal</span>
            </button>
          )}
        </div>
      </div>
      )}

      {financeMode === 'vision' ? (
        <LifeVisionModule />
      ) : financeMode === 'budget' ? (
        <BudgetPlannerModule
          currency={currency}
          formatMoney={formatMoney}
          initialBudgetId={initialBudgetId}
          onClearInitialBudget={onClearInitialBudget}
          onOpenCommitment={onOpenCommitment}
        />
      ) : (
        <>

      {/* Frequency Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
        <button
          onClick={() => setSelectedFilter('all')}
          className={`px-3 py-1.5 rounded-full text-xs font-bold shrink-0 transition-all ${
            selectedFilter === 'all'
              ? 'bg-[#181A1D] text-white shadow-sm'
              : 'bg-white text-[#7E8695] hover:text-[#111315] border border-black/[0.04]'
          }`}
        >
          All Goals
        </button>
        <button
          onClick={() => setSelectedFilter('monthly')}
          className={`px-3 py-1.5 rounded-full text-xs font-bold shrink-0 transition-all ${
            selectedFilter === 'monthly'
              ? 'bg-[#181A1D] text-white shadow-sm'
              : 'bg-white text-[#7E8695] hover:text-[#111315] border border-black/[0.04]'
          }`}
        >
          Monthly
        </button>
        <button
          onClick={() => setSelectedFilter('weekly')}
          className={`px-3 py-1.5 rounded-full text-xs font-bold shrink-0 transition-all ${
            selectedFilter === 'weekly'
              ? 'bg-[#181A1D] text-white shadow-sm'
              : 'bg-white text-[#7E8695] hover:text-[#111315] border border-black/[0.04]'
          }`}
        >
          Weekly
        </button>
        <button
          onClick={() => setSelectedFilter('date')}
          className={`px-3 py-1.5 rounded-full text-xs font-bold shrink-0 transition-all ${
            selectedFilter === 'date'
              ? 'bg-[#181A1D] text-white shadow-sm'
              : 'bg-white text-[#7E8695] hover:text-[#111315] border border-black/[0.04]'
          }`}
        >
          By Date
        </button>
        <button
          onClick={() => setSelectedFilter('general')}
          className={`px-3 py-1.5 rounded-full text-xs font-bold shrink-0 transition-all ${
            selectedFilter === 'general'
              ? 'bg-[#181A1D] text-white shadow-sm'
              : 'bg-white text-[#7E8695] hover:text-[#111315] border border-black/[0.04]'
          }`}
        >
          General
        </button>
      </div>

      {/* Goals Feed */}
      <div className="space-y-3">
        {filteredItems.length === 0 ? (
          <div className="text-center py-12 px-4 rounded-[32px] bg-white shadow-card border border-black/[0.02] text-[#7E8695] space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#E6F8F3] flex items-center justify-center text-[#00BA88] mx-auto">
              <PiggyBank className="w-6 h-6 stroke-[2]" />
            </div>
            <div>
              <p className="text-sm font-extrabold text-[#111315]">No goals in this view</p>
              <p className="text-xs mt-1 text-[#7E8695] max-w-xs mx-auto">
                Set monthly savings, weekly targets, or trip funds to track your milestones together.
              </p>
            </div>
            <button
              onClick={handleOpenAddSheet}
              disabled={spaces.length === 0}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-95 transition-transform shadow-soft disabled:opacity-50 disabled:pointer-events-none"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
              <span>Create Goal</span>
            </button>
          </div>
        ) : (
          filteredItems.map((item) => {
            const progress = item.target_amount > 0 
              ? Math.min(Math.round((item.current_amount / item.target_amount) * 100), 100) 
              : 100;
            const remaining = Math.max(0, item.target_amount - item.current_amount);

            return (
              <div
                key={item.id}
                onClick={() => handleOpenCard(item)}
                className="bg-white rounded-[26px] p-5 shadow-card border border-black/[0.03] space-y-3 cursor-pointer hover:border-black/[0.08] active:scale-[0.99] transition-all"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#F4F6F8] text-[#555A64]">
                        {getFrequencyBadge(item)}
                      </span>
                      {activeSpaceId === 'all' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F6F8] text-[#7E8695]">
                          {spaces.find((s) => s.id === item.space_id)?.name || 'Space'}
                        </span>
                      )}
                      {item.is_purchased && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E6F8F3] text-[#00BA88] flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          Completed
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-extrabold text-[#111315] tracking-tight truncate mt-1">
                      {item.title}
                    </h3>
                    <div className="text-xs text-[#7E8695] mt-0.5">
                      <span className="font-bold text-[#111315]">{formatMoney(item.current_amount)}</span> saved of {formatMoney(item.target_amount)}
                      {!item.is_purchased && remaining > 0 && (
                        <span className="text-[#A3AAB8]"> ({formatMoney(remaining)} to go)</span>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-sm font-extrabold text-[#00BA88] font-mono">
                      {progress}%
                    </span>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="w-full h-2 rounded-full bg-[#F4F6F8] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      item.is_purchased ? 'bg-[#00BA88]' : 'bg-[#181A1D]'
                    }`}
                    style={{ width: `${progress}%` }}
                  />
                </div>

                {/* Quick Contribute & Spacebox */}
                <div 
                  className="flex items-center justify-between pt-2 border-t border-[#F4F6F8] gap-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="text-[11px] font-medium text-[#7E8695] shrink-0">Quick adjust:</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!item.is_purchased && (
                      <div className="flex items-center bg-[#F4F6F8] rounded-full p-0.5 border border-black/[0.04]">
                        <button
                          type="button"
                          onClick={() => {
                            const step = parseFloat(quickAmounts[item.id] || '100') || 0;
                            if (step > 0) contributeToWishlist(item.id, -step);
                          }}
                          className="w-7 h-7 rounded-full bg-white text-[#111315] hover:bg-[#EAECEF] flex items-center justify-center text-xs font-black shadow-xs active:scale-90 transition-transform"
                          title="Subtract amount"
                        >
                          -
                        </button>
                        <div className="flex items-center px-1.5">
                          <span className="text-[10px] font-bold text-[#7E8695] mr-0.5">{currency}</span>
                          <input
                            type="number"
                            min="1"
                            value={quickAmounts[item.id] ?? '100'}
                            onChange={(e) => setQuickAmounts((prev) => ({ ...prev, [item.id]: e.target.value }))}
                            className="w-14 bg-transparent text-center text-xs font-bold text-[#111315] focus:outline-none py-0.5"
                            title="Quick adjustment amount"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const step = parseFloat(quickAmounts[item.id] || '100') || 0;
                            if (step > 0) contributeToWishlist(item.id, step);
                          }}
                          className="w-7 h-7 rounded-full bg-[#00BA88] text-white hover:bg-[#009b70] flex items-center justify-center text-xs font-black shadow-xs active:scale-90 transition-transform"
                          title="Add amount"
                        >
                          +
                        </button>
                      </div>
                    )}
                    <button
                      onClick={() => handleOpenCard(item)}
                      className="px-2.5 py-1.5 rounded-full bg-[#181A1D] text-white text-[11px] font-bold active:scale-95 transition-transform ml-1"
                    >
                      Details
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* CARD DETAILS & EDIT MODAL */}
      {activeItem && (
        <div className="fixed inset-0 z-[70] bg-black/40 backdrop-blur-sm flex flex-col justify-end p-3 sm:p-4 pb-4 sm:pb-12 overflow-y-auto">
          <div className="absolute inset-0" onClick={() => setActiveItem(null)} />

          <div className="relative bg-white rounded-[32px] p-5 sm:p-6 max-w-md w-full mx-auto shadow-2xl space-y-4 max-h-[85dvh] overflow-y-auto overscroll-contain my-auto sm:my-0">
            <div className="w-12 h-1.5 rounded-full bg-[#EAECEF] mx-auto -mt-2 mb-2" />

            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#F4F6F8] text-[#555A64]">
                {getFrequencyBadge(activeItem)}
              </span>
              <button
                onClick={() => setActiveItem(null)}
                className="p-1 rounded-full text-[#7E8695] hover:bg-[#F4F6F8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!isEditingActive ? (
              /* VIEW MODE */
              <div className="space-y-4">
                <div>
                  <h3 className="text-xl font-extrabold text-[#111315] tracking-tight">
                    {activeItem.title}
                  </h3>
                  {activeItem.url && (
                    <a
                      href={activeItem.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-[#00BA88] font-bold hover:underline mt-1"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>View link or store</span>
                    </a>
                  )}
                </div>

                {/* Progress Details */}
                <div className="p-4 rounded-2xl bg-[#F9FAFB] border border-[#EAECEF] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-[#7E8695]">Current Balance</span>
                    <span className="text-sm font-extrabold text-[#111315]">
                      {formatMoney(activeItem.current_amount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-[#7E8695]">Target Amount</span>
                    <span className="text-sm font-bold text-[#111315]">
                      {formatMoney(activeItem.target_amount)}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#EAECEF] overflow-hidden mt-1">
                    <div
                      className={`h-full ${activeItem.is_purchased ? 'bg-[#00BA88]' : 'bg-[#181A1D]'}`}
                      style={{
                        width: `${activeItem.target_amount > 0 ? Math.min(100, Math.round((activeItem.current_amount / activeItem.target_amount) * 100)) : 100}%`,
                      }}
                    />
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-bold text-[#00BA88]">
                      {activeItem.target_amount > 0 ? Math.min(100, Math.round((activeItem.current_amount / activeItem.target_amount) * 100)) : 100}% Funded
                    </span>
                  </div>
                </div>

                {/* Add Custom Money Form */}
                <form onSubmit={handleAddCustomMoney} className="flex gap-2">
                  <div className="relative flex-1">
                    <span className="text-xs font-bold text-[#7E8695] absolute left-3 top-1/2 -translate-y-1/2">
                      {currency}
                    </span>
                    <input
                      type="number"
                      placeholder="Add amount..."
                      value={customAddAmount}
                      onChange={(e) => setCustomAddAmount(e.target.value)}
                      className="w-full bg-[#F4F6F8] rounded-2xl pl-11 pr-3 py-2.5 text-xs text-[#111315] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-2xl bg-[#00BA88] text-white text-xs font-bold active:scale-95"
                  >
                    Add Funds
                  </button>
                </form>

                {/* Actions */}
                <div className="flex items-center gap-2 pt-2 border-t border-[#F4F6F8]">
                  <button
                    type="button"
                    onClick={() => setIsEditingActive(true)}
                    className="flex-1 py-3 rounded-2xl bg-[#F4F6F8] text-[#111315] text-xs font-bold flex items-center justify-center gap-1.5 active:scale-98"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Goal</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDeleteActive}
                    className="p-3 rounded-2xl bg-[#FFF0F4] text-[#FF3B69] hover:bg-[#FFE0E8] active:scale-95"
                    title="Delete Goal"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              /* EDIT MODE */
              <form onSubmit={handleEditSubmit} className="space-y-3">
                <div className="flex items-center justify-between pb-1 border-b border-[#F4F6F8]">
                  <span className="text-xs font-bold text-[#111315]">Editing Goal</span>
                  <button
                    type="button"
                    onClick={() => setIsEditingActive(false)}
                    className="text-xs font-bold text-[#7E8695]"
                  >
                    Cancel
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Goal Name</label>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2.5 text-xs text-[#111315] focus:outline-none"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Target Budget ({currency})</label>
                    <input
                      type="number"
                      value={editTargetAmount}
                      onChange={(e) => setEditTargetAmount(e.target.value)}
                      className="w-full bg-[#F4F6F8] rounded-2xl px-3 py-2 text-xs text-[#111315] focus:outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Current Saved ({currency})</label>
                    <input
                      type="number"
                      value={editCurrentAmount}
                      onChange={(e) => setEditCurrentAmount(e.target.value)}
                      className="w-full bg-[#F4F6F8] rounded-2xl px-3 py-2 text-xs text-[#111315] focus:outline-none"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Frequency</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {FREQUENCY_OPTIONS.map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setEditFrequency(opt.key)}
                        className={`p-2 rounded-xl text-left border transition-all ${
                          editFrequency === opt.key
                            ? 'border-[#00BA88] bg-[#00BA88]/10 text-[#00BA88]'
                            : 'border-[#EAECEF] bg-[#F9FAFB] text-[#7E8695]'
                        }`}
                      >
                        <div className="text-xs font-bold">{opt.label}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {editFrequency === 'monthly' && (
                  <div className="space-y-2 bg-[#F9FAFB] p-3 rounded-2xl border border-[#EAECEF]">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-bold text-[#111315]">Designated Month</label>
                      <label className="flex items-center gap-1.5 text-[11px] text-[#7E8695] font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editIsRecurringMonthly}
                          onChange={(e) => setEditIsRecurringMonthly(e.target.checked)}
                          className="rounded border-[#EAECEF] text-[#00BA88] focus:ring-0"
                        />
                        <span>Recurring every month</span>
                      </label>
                    </div>
                    {!editIsRecurringMonthly && (
                      <div className="relative">
                        <Calendar className="w-4 h-4 text-[#7E8695] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="month"
                          value={editTargetMonth}
                          onChange={(e) => setEditTargetMonth(e.target.value)}
                          className="w-full bg-white rounded-xl pl-9 pr-4 py-2 text-xs font-semibold text-[#111315] border border-black/[0.06] focus:outline-none"
                          required={!editIsRecurringMonthly}
                        />
                      </div>
                    )}
                  </div>
                )}

                {editFrequency === 'date' && (
                  <div>
                    <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Target Deadline</label>
                    <input
                      type="date"
                      value={editTargetDate}
                      onChange={(e) => setEditTargetDate(e.target.value)}
                      className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2 text-xs text-[#111315] focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Link (Optional)</label>
                  <input
                    type="url"
                    value={editUrl}
                    onChange={(e) => setEditUrl(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                  />
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="submit"
                    className="flex-1 py-3 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98"
                  >
                    Save Changes
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteActive}
                    className="px-4 py-3 rounded-full bg-[#FFF0F4] text-[#FF3B69] text-xs font-bold active:scale-95"
                  >
                    Delete
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* CREATE NEW GOAL SHEET */}
      {showAddSheet && (
        <div className="fixed inset-0 z-[70] bg-black/40 backdrop-blur-sm flex flex-col justify-end p-3 sm:p-4 pb-4 sm:pb-12 overflow-y-auto">
          <div className="absolute inset-0" onClick={() => setShowAddSheet(false)} />

          <div className="relative bg-white rounded-[32px] p-5 sm:p-6 max-w-md w-full mx-auto shadow-2xl space-y-4 max-h-[85dvh] overflow-y-auto overscroll-contain my-auto sm:my-0">
            <div className="w-12 h-1.5 rounded-full bg-[#EAECEF] mx-auto -mt-2 mb-2" />

            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[#111315]">New Goal or Savings</h3>
                <p className="text-xs text-[#7E8695]">Choose weekly, monthly, or a target date</p>
              </div>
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
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Goal Name</label>
                <input
                  type="text"
                  placeholder="e.g. Weekend Trip, Grocery Fund, New Laptop"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Target Budget ({currency})</label>
                <input
                  type="number"
                  placeholder="e.g. 200"
                  value={targetAmount}
                  onChange={(e) => setTargetAmount(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2.5 text-xs text-[#111315] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Timeline & Frequency</label>
                <div className="grid grid-cols-2 gap-2">
                  {FREQUENCY_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setFrequency(opt.key)}
                      className={`p-2.5 rounded-2xl text-left border transition-all ${
                        frequency === opt.key
                          ? 'border-[#00BA88] bg-[#00BA88]/10 text-[#00BA88]'
                          : 'border-[#EAECEF] bg-[#F9FAFB] text-[#7E8695]'
                      }`}
                    >
                      <div className="text-xs font-bold">{opt.label}</div>
                      <div className="text-[10px] text-[#A3AAB8] mt-0.5">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {frequency === 'monthly' && (
                <div className="space-y-2 bg-[#F9FAFB] p-3 rounded-2xl border border-[#EAECEF]">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-[#111315]">Designated Month</label>
                    <label className="flex items-center gap-1.5 text-[11px] text-[#7E8695] font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isRecurringMonthly}
                        onChange={(e) => setIsRecurringMonthly(e.target.checked)}
                        className="rounded border-[#EAECEF] text-[#00BA88] focus:ring-0"
                      />
                      <span>Recurring every month</span>
                    </label>
                  </div>
                  {!isRecurringMonthly && (
                    <div className="relative">
                      <Calendar className="w-4 h-4 text-[#7E8695] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="month"
                        value={targetMonth}
                        onChange={(e) => setTargetMonth(e.target.value)}
                        className="w-full bg-white rounded-xl pl-9 pr-4 py-2 text-xs font-semibold text-[#111315] border border-black/[0.06] focus:outline-none"
                        required={!isRecurringMonthly}
                      />
                    </div>
                  )}
                </div>
              )}

              {frequency === 'date' && (
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Target Date Deadline</label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-[#7E8695] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="date"
                      value={targetDate}
                      onChange={(e) => setTargetDate(e.target.value)}
                      className="w-full bg-[#F4F6F8] rounded-2xl pl-9 pr-4 py-2.5 text-xs text-[#111315] focus:outline-none"
                      required={frequency === 'date'}
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Link (Optional)</label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98 transition-transform mt-2 shadow-lg"
              >
                Save Goal
              </button>
            </form>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
