'use client';

import React, { useMemo, useState } from 'react';
import { useSynk } from '@/lib/store';
import { BudgetItem, Commitment } from '@/types';
import {
  AlertCircle,
  Calculator,
  Calendar,
  Camera,
  Check,
  Edit3,
  Link2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { createWhatsAppShareUrl } from '@/lib/whatsapp';
import { WhatsAppIcon } from './icons/WhatsAppIcon';
import { ScanListModal } from './ScanListModal';
import type { ScannedListItem } from '@/lib/list-scanner';

interface BudgetPlannerModuleProps {
  currency: string;
  formatMoney: (amount: number, curr?: string) => string;
  initialBudgetId?: string | null;
  onClearInitialBudget?: () => void;
  onOpenCommitment?: (commitment: Commitment) => void;
}

const STARTER_BUDGETS = [
  'Monthly Budget',
  'Supermarket Run',
  'Town & Gifts',
  'Weekend Trip',
];

function formatBudgetDateRange(start?: string | null, end?: string | null): string | null {
  if (!start && !end) return null;
  const fmt = (iso: string) => {
    const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
    if (!y || !m || !d) return iso;
    return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };
  if (start && end && end !== start) {
    return `${fmt(start)} - ${fmt(end)}`;
  }
  return fmt(start || end || '');
}

export function BudgetPlannerModule({
  currency,
  formatMoney,
  initialBudgetId,
  onClearInitialBudget,
  onOpenCommitment,
}: BudgetPlannerModuleProps) {
  const {
    budgetPlans,
    budgetItems,
    commitments,
    activeSpaceId,
    spaces,
    addBudgetPlan,
    updateBudgetPlan,
    deleteBudgetPlan,
    addBudgetItem,
    updateBudgetItem,
    toggleBudgetItemPaid,
    deleteBudgetItem,
  } = useSynk();

  const spaceBudgets = useMemo(
    () =>
      budgetPlans.filter(
        (b) => activeSpaceId === 'all' || b.space_id === activeSpaceId
      ),
    [budgetPlans, activeSpaceId]
  );

  const spacePlans = useMemo(
    () =>
      commitments
        .filter((c) => activeSpaceId === 'all' || c.space_id === activeSpaceId)
        .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime()),
    [commitments, activeSpaceId]
  );

  const [selectedBudgetId, setSelectedBudgetId] = useState<string>(initialBudgetId || '');
  const [prevInitialBudgetId, setPrevInitialBudgetId] = useState<string | null>(initialBudgetId || null);
  const [showScanner, setShowScanner] = useState(false);

  if ((initialBudgetId || null) !== prevInitialBudgetId) {
    setPrevInitialBudgetId(initialBudgetId || null);
    if (initialBudgetId) {
      setSelectedBudgetId(initialBudgetId);
    }
  }

  const activeBudget = useMemo(() => {
    if (spaceBudgets.length === 0) return null;
    const found = spaceBudgets.find((b) => b.id === selectedBudgetId);
    return found || spaceBudgets[0];
  }, [spaceBudgets, selectedBudgetId]);

  const activeItems = useMemo(() => {
    if (!activeBudget) return [];
    return budgetItems.filter((item) => item.budget_id === activeBudget.id);
  }, [budgetItems, activeBudget]);

  const linkedCommitment = useMemo(() => {
    if (!activeBudget?.commitment_id) return null;
    return commitments.find((c) => c.id === activeBudget.commitment_id) || null;
  }, [activeBudget, commitments]);

  // Create budget modal state
  const [showNewBudgetSheet, setShowNewBudgetSheet] = useState(false);
  const [newBudgetTitle, setNewBudgetTitle] = useState('');
  const [newBudgetLimit, setNewBudgetLimit] = useState('');
  const [newBudgetStartDate, setNewBudgetStartDate] = useState('');
  const [newBudgetEndDate, setNewBudgetEndDate] = useState('');
  const [newBudgetCommitmentId, setNewBudgetCommitmentId] = useState('');
  const [budgetFormError, setBudgetFormError] = useState<string | null>(null);

  // Edit active budget modal state
  const [showEditBudgetSheet, setShowEditBudgetSheet] = useState(false);
  const [editBudgetTitle, setEditBudgetTitle] = useState('');
  const [editBudgetLimit, setEditBudgetLimit] = useState('');
  const [editBudgetStartDate, setEditBudgetStartDate] = useState('');
  const [editBudgetEndDate, setEditBudgetEndDate] = useState('');
  const [editBudgetCommitmentId, setEditBudgetCommitmentId] = useState('');

  // Fast inline add item state
  const [itemTitle, setItemTitle] = useState('');
  const [itemCost, setItemCost] = useState('');
  const [itemQty, setItemQty] = useState('1');
  const [itemError, setItemError] = useState<string | null>(null);

  // Inline edit item modal state
  const [editingItem, setEditingItem] = useState<BudgetItem | null>(null);
  const [editItemTitle, setEditItemTitle] = useState('');
  const [editItemCost, setEditItemCost] = useState('');
  const [editItemQty, setEditItemQty] = useState('1');

  // Automatic Live Calculator Totals
  const { totalPlanned, totalPaid, totalRemainingToSpend } = useMemo(() => {
    let planned = 0;
    let paid = 0;
    for (const item of activeItems) {
      const lineTotal = (Number(item.unit_cost) || 0) * (Number(item.quantity) || 1);
      planned += lineTotal;
      if (item.is_paid) paid += lineTotal;
    }
    return {
      totalPlanned: planned,
      totalPaid: paid,
      totalRemainingToSpend: Math.max(0, planned - paid),
    };
  }, [activeItems]);

  // Live preview as the user types a new item's cost & quantity
  const draftLineCost = useMemo(() => {
    const cost = parseFloat(itemCost);
    const qty = parseFloat(itemQty);
    if (!Number.isFinite(cost) || cost <= 0) return 0;
    const safeQty = Number.isFinite(qty) && qty > 0 ? qty : 1;
    return cost * safeQty;
  }, [itemCost, itemQty]);

  const projectedTotal = totalPlanned + draftLineCost;
  const budgetLimit = activeBudget ? Number(activeBudget.budget_limit) || 0 : 0;
  const limitDiff = budgetLimit > 0 ? budgetLimit - projectedTotal : 0;
  const limitPercent =
    budgetLimit > 0 ? Math.min(100, Math.round((projectedTotal / budgetLimit) * 100)) : 0;

  const openNewBudgetModal = (prefillTitle = '') => {
    setNewBudgetTitle(prefillTitle);
    setNewBudgetLimit('');
    setNewBudgetStartDate('');
    setNewBudgetEndDate('');
    setNewBudgetCommitmentId('');
    setBudgetFormError(null);
    setShowNewBudgetSheet(true);
  };

  const isNewBudgetDateInvalid = Boolean(
    newBudgetStartDate && newBudgetEndDate && newBudgetEndDate < newBudgetStartDate
  );
  const isEditBudgetDateInvalid = Boolean(
    editBudgetStartDate && editBudgetEndDate && editBudgetEndDate < editBudgetStartDate
  );

  const handleCreateBudget = (e: React.FormEvent) => {
    e.preventDefault();
    setBudgetFormError(null);
    if (!newBudgetTitle.trim()) {
      setBudgetFormError('Give your budget a name.');
      return;
    }
    if (isNewBudgetDateInvalid) {
      return;
    }

    const linkedPlan = newBudgetCommitmentId
      ? commitments.find((c) => c.id === newBudgetCommitmentId)
      : null;

    const effectiveSpaceId =
      linkedPlan?.space_id ||
      (activeSpaceId !== 'all'
        ? activeSpaceId
        : spaces.find((s) => s.space_type === 'personal')?.id || spaces[0]?.id || '');

    const res = addBudgetPlan({
      space_id: effectiveSpaceId,
      title: newBudgetTitle.trim(),
      budget_limit: Math.max(0, parseFloat(newBudgetLimit) || 0),
      start_date: newBudgetStartDate || null,
      end_date: newBudgetEndDate || null,
      commitment_id: newBudgetCommitmentId || null,
    });

    if (!res.success) {
      setBudgetFormError(res.message || 'Could not create budget.');
      return;
    }

    if (res.budget?.id) {
      setSelectedBudgetId(res.budget.id);
      onClearInitialBudget?.();
    }
    setShowNewBudgetSheet(false);
  };

  const handleOpenEditBudget = () => {
    if (!activeBudget) return;
    setEditBudgetTitle(activeBudget.title);
    setEditBudgetLimit(activeBudget.budget_limit > 0 ? String(activeBudget.budget_limit) : '');
    setEditBudgetStartDate(activeBudget.start_date || '');
    setEditBudgetEndDate(activeBudget.end_date || '');
    setEditBudgetCommitmentId(activeBudget.commitment_id || '');
    setShowEditBudgetSheet(true);
  };

  const handleSaveEditBudget = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBudget || !editBudgetTitle.trim() || isEditBudgetDateInvalid) return;
    updateBudgetPlan(activeBudget.id, {
      title: editBudgetTitle.trim(),
      budget_limit: Math.max(0, parseFloat(editBudgetLimit) || 0),
      start_date: editBudgetStartDate || null,
      end_date: editBudgetEndDate || null,
      commitment_id: editBudgetCommitmentId || null,
    });
    setShowEditBudgetSheet(false);
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    setItemError(null);
    if (!activeBudget) return;
    if (!itemTitle.trim()) {
      setItemError('Enter an item name.');
      return;
    }

    const costVal = Math.max(0, parseFloat(itemCost) || 0);
    const qtyVal = Math.max(0.01, parseFloat(itemQty) || 1);

    const res = addBudgetItem({
      budget_id: activeBudget.id,
      space_id: activeBudget.space_id,
      title: itemTitle.trim(),
      unit_cost: costVal,
      quantity: qtyVal,
      is_paid: false,
    });

    if (!res.success) {
      setItemError(res.message || 'Could not add item.');
      return;
    }

    setItemTitle('');
    setItemCost('');
    setItemQty('1');
  };

  const handleOpenEditItem = (item: BudgetItem) => {
    setEditingItem(item);
    setEditItemTitle(item.title);
    setEditItemCost(String(item.unit_cost));
    setEditItemQty(String(item.quantity));
  };

  const handleSaveEditItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !editItemTitle.trim()) return;
    updateBudgetItem(editingItem.id, {
      title: editItemTitle.trim(),
      unit_cost: Math.max(0, parseFloat(editItemCost) || 0),
      quantity: Math.max(0.01, parseFloat(editItemQty) || 1),
    });
    setEditingItem(null);
  };

  const handleShareBudgetWhatsApp = () => {
    if (!activeBudget) return;
    const lines = [`*BUDGET: ${activeBudget.title.toUpperCase()}*`, ''];
    activeItems.forEach((item) => {
      const lineTotal = (Number(item.unit_cost) || 0) * (Number(item.quantity) || 1);
      const qtyPart = item.quantity !== 1 ? ` (${item.quantity} x ${formatMoney(item.unit_cost)})` : '';
      const mark = item.is_paid ? '[x]' : '[ ]';
      lines.push(`- ${mark} ${item.title}${qtyPart}: ${formatMoney(lineTotal)}`);
    });
    lines.push('');
    lines.push(`*Total:* ${formatMoney(totalPlanned)}`);
    if (budgetLimit > 0) {
      const diff = budgetLimit - totalPlanned;
      lines.push(`*Budget Cap:* ${formatMoney(budgetLimit)}`);
      lines.push(diff >= 0 ? `*Remaining:* ${formatMoney(diff)}` : `*Over Budget:* ${formatMoney(Math.abs(diff))}`);
    }
    lines.push('', 'Sent via Synk');
    window.open(createWhatsAppShareUrl(lines.join('\n')), '_blank');
  };

  return (
    <div className="space-y-4">
      {/* Budget Switcher Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
        {spaceBudgets.map((b) => {
          const isSelected = activeBudget?.id === b.id;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => setSelectedBudgetId(b.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-all ${
                isSelected
                  ? 'bg-[#181A1D] text-white shadow-sm'
                  : 'bg-white text-[#7E8695] border border-black/[0.04] hover:text-[#111315]'
              }`}
            >
              {b.title}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => openNewBudgetModal()}
          disabled={spaces.length === 0}
          className="px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 bg-[#E6F8F3] text-[#00BA88] hover:bg-[#d6f6e1] flex items-center gap-1 active:scale-95 transition-all disabled:opacity-40"
        >
          <Plus className="w-3.5 h-3.5 stroke-[3]" />
          <span>New Budget</span>
        </button>
      </div>

      {/* Empty State when no budget exists yet */}
      {!activeBudget ? (
        <div className="text-center py-10 px-5 rounded-[30px] bg-white shadow-card border border-black/[0.02] space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#E6F8F3] flex items-center justify-center text-[#00BA88] mx-auto">
            <Calculator className="w-6 h-6 stroke-[2]" />
          </div>
          <div>
            <p className="text-sm font-extrabold text-[#111315]">Draft your first budget</p>
            <p className="text-xs mt-1 text-[#7E8695] max-w-xs mx-auto leading-relaxed">
              Add items and prices as you plan. The calculator adds everything automatically and tracks how much you have left.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-1.5 pt-1">
            {STARTER_BUDGETS.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => openNewBudgetModal(name)}
                disabled={spaces.length === 0}
                className="px-3 py-1.5 rounded-full bg-[#F4F6F8] hover:bg-[#181A1D] hover:text-white text-[#111315] text-xs font-bold transition-colors active:scale-95"
              >
                + {name}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* Automatic Live Calculator Card */}
          <div className="bg-[#181A1D] text-white rounded-[28px] p-5 shadow-card space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-white/60 flex items-center gap-1.5">
                  <Calculator className="w-3 h-3 text-[#00BA88]" />
                  <span>Live Budget Total</span>
                </div>
                <h3 className="text-sm font-extrabold truncate mt-0.5">{activeBudget.title}</h3>
                {(formatBudgetDateRange(activeBudget.start_date, activeBudget.end_date) || linkedCommitment) && (
                  <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                    {formatBudgetDateRange(activeBudget.start_date, activeBudget.end_date) && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/10 text-white/85">
                        <Calendar className="w-2.5 h-2.5 text-[#00BA88]" />
                        <span>{formatBudgetDateRange(activeBudget.start_date, activeBudget.end_date)}</span>
                      </span>
                    )}
                    {linkedCommitment && (
                      <button
                        type="button"
                        onClick={() => onOpenCommitment?.(linkedCommitment)}
                        className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#00BA88]/20 text-[#00BA88] hover:bg-[#00BA88]/30 transition-colors"
                        title="Open linked plan"
                      >
                        <Link2 className="w-2.5 h-2.5" />
                        <span className="truncate max-w-[160px]">{linkedCommitment.title}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowScanner(true)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-[#00BA88] flex items-center justify-center active:scale-90 transition-transform"
                  title="Scan handwritten budget list photo"
                  aria-label="Scan handwritten budget list"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
                {activeItems.length > 0 && (
                  <button
                    type="button"
                    onClick={handleShareBudgetWhatsApp}
                    className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-[#25D366] flex items-center justify-center active:scale-90 transition-transform"
                    title="Share budget on WhatsApp"
                    aria-label="Share budget on WhatsApp"
                  >
                    <WhatsAppIcon className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleOpenEditBudget}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/80 flex items-center justify-center active:scale-90 transition-transform"
                  title="Edit budget name or limit"
                  aria-label="Edit budget"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Auto-summed total + live draft preview */}
            <div>
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-3xl font-black tracking-tight tabular-nums">
                  {formatMoney(
                    projectedTotal === 0 && budgetLimit > 0 ? budgetLimit : projectedTotal
                  )}
                </span>
                {projectedTotal === 0 && budgetLimit > 0 && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/10 text-white/80">
                    Budget Limit
                  </span>
                )}
                {draftLineCost > 0 && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#00BA88]/20 text-[#00BA88] tabular-nums">
                    +{formatMoney(draftLineCost)} typing
                  </span>
                )}
              </div>

              {/* Optional Budget Limit Bar */}
              {budgetLimit > 0 && (
                <div className="mt-3 space-y-1.5">
                  <div className="w-full h-2 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        limitDiff < 0 ? 'bg-[#FF3B69]' : 'bg-[#00BA88]'
                      }`}
                      style={{ width: `${Math.max(4, limitPercent)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-bold tabular-nums">
                    <span className="text-white/60">Limit: {formatMoney(budgetLimit)}</span>
                    <span className={limitDiff < 0 ? 'text-[#FF3B69]' : 'text-[#00BA88]'}>
                      {limitDiff >= 0
                        ? `${formatMoney(limitDiff)} left`
                        : `Over by ${formatMoney(Math.abs(limitDiff))}`}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Paid vs To Spend Mini Stats */}
            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/10">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-white/50">
                  Paid / Bought
                </div>
                <div className="text-xs font-extrabold text-[#00BA88] tabular-nums mt-0.5">
                  {formatMoney(totalPaid)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-bold uppercase tracking-wider text-white/50">
                  Left to Spend
                </div>
                <div className="text-xs font-extrabold text-white tabular-nums mt-0.5">
                  {formatMoney(
                    activeItems.length === 0 && budgetLimit > 0
                      ? budgetLimit
                      : totalRemainingToSpend
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Fast Inline Add-Item Calculator Row */}
          <form
            onSubmit={handleAddItem}
            className="bg-white rounded-[24px] p-3 shadow-card border border-black/[0.03] space-y-2"
          >
            <input
              type="text"
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              placeholder="Add item (e.g. Cooking oil, Gift bag, Transport)..."
              maxLength={120}
              className="w-full bg-[#F4F6F8] rounded-2xl px-3.5 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0 bg-[#F4F6F8] rounded-2xl px-3 py-2 flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#7E8695] shrink-0">{currency}</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={itemCost}
                  onChange={(e) => setItemCost(e.target.value)}
                  placeholder="Cost"
                  className="w-full min-w-0 bg-transparent text-xs font-bold text-[#111315] placeholder-[#A3AAB8] focus:outline-none tabular-nums"
                />
              </div>
              <div className="w-20 bg-[#F4F6F8] rounded-2xl px-2.5 py-2 flex items-center gap-1 shrink-0">
                <span className="text-[10px] font-bold text-[#7E8695]">x</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="1"
                  step="any"
                  value={itemQty}
                  onChange={(e) => setItemQty(e.target.value)}
                  placeholder="1"
                  aria-label="Quantity"
                  className="w-full min-w-0 bg-transparent text-xs font-bold text-[#111315] text-center focus:outline-none tabular-nums"
                />
              </div>
              <button
                type="submit"
                disabled={!itemTitle.trim()}
                className="px-4 py-2.5 rounded-2xl bg-[#00BA88] text-white text-xs font-bold whitespace-nowrap shadow-xs active:scale-95 transition-transform disabled:opacity-40 flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5 stroke-[3]" />
                <span>Add</span>
              </button>
            </div>

            {itemError && (
              <p className="text-[11px] font-bold text-[#FF3B69] px-1">{itemError}</p>
            )}
          </form>

          {/* Itemized Budget List */}
          {activeItems.length === 0 ? (
            <div className="text-center py-8 px-4 rounded-[26px] bg-white shadow-card border border-black/[0.02] text-[#7E8695]">
              <p className="text-xs font-bold text-[#111315]">No items in {activeBudget.title} yet</p>
              <p className="text-[11px] mt-1">
                Start typing an item and its cost above to watch the total calculate automatically.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-[26px] divide-y divide-[#F4F6F8] shadow-card border border-black/[0.02] overflow-hidden">
              {activeItems.map((item) => {
                const lineTotal = (Number(item.unit_cost) || 0) * (Number(item.quantity) || 1);
                return (
                  <div
                    key={item.id}
                    className="px-3.5 py-3 flex items-center justify-between gap-2.5 hover:bg-[#FAFAFB] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => toggleBudgetItemPaid(item.id)}
                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                        item.is_paid
                          ? 'bg-[#00BA88] text-white'
                          : 'border-2 border-[#D6DBE3] hover:border-[#00BA88]'
                      }`}
                      aria-label={item.is_paid ? 'Mark unpaid' : 'Mark paid'}
                    >
                      {item.is_paid && <Check className="w-3 h-3 stroke-[3]" />}
                    </button>

                    <div
                      onClick={() => handleOpenEditItem(item)}
                      className="flex-1 min-w-0 cursor-pointer"
                    >
                      <p
                        className={`text-xs font-bold truncate ${
                          item.is_paid ? 'text-[#A3AAB8] line-through' : 'text-[#111315]'
                        }`}
                      >
                        {item.title}
                      </p>
                      {item.quantity !== 1 && (
                        <p className="text-[10px] font-semibold text-[#7E8695] tabular-nums">
                          {item.quantity} x {formatMoney(item.unit_cost)}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenEditItem(item)}
                      className={`text-xs font-extrabold tabular-nums shrink-0 ${
                        item.is_paid ? 'text-[#A3AAB8]' : 'text-[#111315]'
                      }`}
                    >
                      {formatMoney(lineTotal)}
                    </button>

                    <button
                      type="button"
                      onClick={() => deleteBudgetItem(item.id)}
                      className="p-1 text-[#A3AAB8] hover:text-[#FF3B69] shrink-0 active:scale-90 transition-transform"
                      aria-label="Delete item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}

              {/* Summary Footer Row */}
              <div className="px-4 py-3 bg-[#FAFAFB] flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-[#7E8695] uppercase tracking-wider">
                  Total ({activeItems.length} {activeItems.length === 1 ? 'item' : 'items'})
                </span>
                <span className="text-sm font-black text-[#111315] tabular-nums">
                  {formatMoney(totalPlanned)}
                </span>
              </div>
            </div>
          )}
        </>
      )}

      {/* NEW BUDGET MODAL */}
      {showNewBudgetSheet && (
        <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm flex flex-col justify-end p-3 sm:p-4 pb-4 sm:pb-10 overflow-y-auto">
          <div className="absolute inset-0" onClick={() => setShowNewBudgetSheet(false)} />
          <div className="relative bg-white rounded-[32px] p-5 sm:p-6 max-w-md w-full mx-auto shadow-2xl space-y-4 max-h-[85dvh] overflow-y-auto overscroll-contain my-auto sm:my-0">
            <div className="w-12 h-1.5 rounded-full bg-[#EAECEF] mx-auto -mt-2 mb-1" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#111315]">New Budget Plan</h3>
              <button
                type="button"
                onClick={() => setShowNewBudgetSheet(false)}
                className="p-1.5 rounded-full text-[#7E8695] hover:bg-[#F4F6F8]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {budgetFormError && (
              <div className="p-3 rounded-2xl bg-[#FFF0F4] text-[#FF3B69] text-xs font-bold">
                {budgetFormError}
              </div>
            )}

            <form onSubmit={handleCreateBudget} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Budget Name</label>
                <input
                  type="text"
                  value={newBudgetTitle}
                  onChange={(e) => setNewBudgetTitle(e.target.value)}
                  placeholder="e.g. December Budget or Town Shopping"
                  maxLength={80}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                  Spending Limit in {currency} (optional)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={newBudgetLimit}
                  onChange={(e) => setNewBudgetLimit(e.target.value)}
                  placeholder="Leave blank to just auto-total items"
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                />
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                      Date / Start (optional)
                    </label>
                    <input
                      type="date"
                      value={newBudgetStartDate}
                      onChange={(e) => setNewBudgetStartDate(e.target.value)}
                      className="w-full bg-[#F4F6F8] rounded-2xl px-3 py-2.5 text-xs text-[#111315] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      className={`block text-[11px] font-bold mb-1 ${
                        isNewBudgetDateInvalid ? 'text-[#FF3B69]' : 'text-[#7E8695]'
                      }`}
                    >
                      End Date (optional)
                    </label>
                    <input
                      type="date"
                      value={newBudgetEndDate}
                      min={newBudgetStartDate || undefined}
                      onChange={(e) => setNewBudgetEndDate(e.target.value)}
                      aria-invalid={isNewBudgetDateInvalid}
                      className={`w-full rounded-2xl px-3 py-2.5 text-xs focus:outline-none transition-all ${
                        isNewBudgetDateInvalid
                          ? 'bg-[#FFF0F4] text-[#B91C1C] ring-2 ring-[#FF3B69] border border-[#FF3B69]/40'
                          : 'bg-[#F4F6F8] text-[#111315]'
                      }`}
                    />
                  </div>
                </div>
                {isNewBudgetDateInvalid && (
                  <div className="p-2.5 rounded-2xl bg-[#FFF0F4] border border-[#FF3B69]/30 text-[#D32F2F] text-[11px] font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-[#FF3B69] shrink-0" />
                    <span>End date cannot be earlier than start date.</span>
                  </div>
                )}
              </div>

              {spacePlans.length > 0 && (
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                    Link to a Planned Event (optional)
                  </label>
                  <select
                    value={newBudgetCommitmentId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewBudgetCommitmentId(val);
                      if (val) {
                        const plan = spacePlans.find((p) => p.id === val);
                        if (plan && !newBudgetStartDate) {
                          setNewBudgetStartDate(plan.start_time.split('T')[0]);
                        }
                      }
                    }}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3.5 py-2.5 text-xs text-[#111315] focus:outline-none"
                  >
                    <option value="">No linked plan</option>
                    {spacePlans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({new Date(p.start_time).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="submit"
                disabled={isNewBudgetDateInvalid}
                className="w-full py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-[0.98] shadow-lg disabled:opacity-45 disabled:pointer-events-none"
              >
                Create Budget
              </button>
            </form>
          </div>
        </div>
      )}

      {/* EDIT BUDGET MODAL */}
      {showEditBudgetSheet && activeBudget && (
        <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm flex flex-col justify-end p-3 sm:p-4 pb-4 sm:pb-10 overflow-y-auto">
          <div className="absolute inset-0" onClick={() => setShowEditBudgetSheet(false)} />
          <div className="relative bg-white rounded-[32px] p-5 sm:p-6 max-w-md w-full mx-auto shadow-2xl space-y-4 max-h-[85dvh] overflow-y-auto overscroll-contain my-auto sm:my-0">
            <div className="w-12 h-1.5 rounded-full bg-[#EAECEF] mx-auto -mt-2 mb-1" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#111315]">Edit Budget</h3>
              <button
                type="button"
                onClick={() => setShowEditBudgetSheet(false)}
                className="p-1.5 rounded-full text-[#7E8695] hover:bg-[#F4F6F8]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditBudget} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Budget Name</label>
                <input
                  type="text"
                  value={editBudgetTitle}
                  onChange={(e) => setEditBudgetTitle(e.target.value)}
                  maxLength={80}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                  Spending Limit in {currency} (0 for no limit)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={editBudgetLimit}
                  onChange={(e) => setEditBudgetLimit(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] focus:outline-none"
                />
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                      Date / Start (optional)
                    </label>
                    <input
                      type="date"
                      value={editBudgetStartDate}
                      onChange={(e) => setEditBudgetStartDate(e.target.value)}
                      className="w-full bg-[#F4F6F8] rounded-2xl px-3 py-2.5 text-xs text-[#111315] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      className={`block text-[11px] font-bold mb-1 ${
                        isEditBudgetDateInvalid ? 'text-[#FF3B69]' : 'text-[#7E8695]'
                      }`}
                    >
                      End Date (optional)
                    </label>
                    <input
                      type="date"
                      value={editBudgetEndDate}
                      min={editBudgetStartDate || undefined}
                      onChange={(e) => setEditBudgetEndDate(e.target.value)}
                      aria-invalid={isEditBudgetDateInvalid}
                      className={`w-full rounded-2xl px-3 py-2.5 text-xs focus:outline-none transition-all ${
                        isEditBudgetDateInvalid
                          ? 'bg-[#FFF0F4] text-[#B91C1C] ring-2 ring-[#FF3B69] border border-[#FF3B69]/40'
                          : 'bg-[#F4F6F8] text-[#111315]'
                      }`}
                    />
                  </div>
                </div>
                {isEditBudgetDateInvalid && (
                  <div className="p-2.5 rounded-2xl bg-[#FFF0F4] border border-[#FF3B69]/30 text-[#D32F2F] text-[11px] font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-[#FF3B69] shrink-0" />
                    <span>End date cannot be earlier than start date.</span>
                  </div>
                )}
              </div>

              {spacePlans.length > 0 && (
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                    Linked Planned Event (optional)
                  </label>
                  <select
                    value={editBudgetCommitmentId}
                    onChange={(e) => setEditBudgetCommitmentId(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3.5 py-2.5 text-xs text-[#111315] focus:outline-none"
                  >
                    <option value="">No linked plan</option>
                    {spacePlans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({new Date(p.start_time).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  disabled={isEditBudgetDateInvalid}
                  className="flex-1 py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-[0.98] shadow-md disabled:opacity-45 disabled:pointer-events-none"
                >
                  Save Changes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteBudgetPlan(activeBudget.id);
                    setShowEditBudgetSheet(false);
                  }}
                  className="px-4 py-3.5 rounded-full bg-[#FFF0F4] text-[#FF3B69] hover:bg-[#FFE0E8] text-xs font-bold active:scale-95"
                  title="Delete budget"
                  aria-label="Delete budget"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT ITEM MODAL */}
      {editingItem && (
        <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm flex flex-col justify-end p-3 sm:p-4 pb-4 sm:pb-10 overflow-y-auto">
          <div className="absolute inset-0" onClick={() => setEditingItem(null)} />
          <div className="relative bg-white rounded-[32px] p-5 sm:p-6 max-w-md w-full mx-auto shadow-2xl space-y-4 max-h-[85dvh] overflow-y-auto overscroll-contain my-auto sm:my-0">
            <div className="w-12 h-1.5 rounded-full bg-[#EAECEF] mx-auto -mt-2 mb-1" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#111315]">Edit Budget Item</h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1.5 rounded-full text-[#7E8695] hover:bg-[#F4F6F8]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditItem} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Item Name</label>
                <input
                  type="text"
                  value={editItemTitle}
                  onChange={(e) => setEditItemTitle(e.target.value)}
                  maxLength={120}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                    Unit Cost ({currency})
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    value={editItemCost}
                    onChange={(e) => setEditItemCost(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3.5 py-2.5 text-xs text-[#111315] focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Quantity</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    step="any"
                    value={editItemQty}
                    onChange={(e) => setEditItemQty(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3.5 py-2.5 text-xs text-[#111315] focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center justify-between bg-[#F9FAFB] rounded-2xl px-4 py-2.5 text-xs">
                <span className="font-bold text-[#7E8695]">Item Subtotal</span>
                <span className="font-extrabold text-[#111315] tabular-nums">
                  {formatMoney(
                    Math.max(0, parseFloat(editItemCost) || 0) * Math.max(0.01, parseFloat(editItemQty) || 1)
                  )}
                </span>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  className="flex-1 py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-[0.98] shadow-md"
                >
                  Save Changes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteBudgetItem(editingItem.id);
                    setEditingItem(null);
                  }}
                  className="px-4 py-3.5 rounded-full bg-[#FFF0F4] text-[#FF3B69] hover:bg-[#FFE0E8] text-xs font-bold active:scale-95"
                  title="Delete item"
                  aria-label="Delete item"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {activeBudget && (
        <ScanListModal
          isOpen={showScanner}
          mode="budget"
          targetLabel={activeBudget.title}
          currency={currency}
          onClose={() => setShowScanner(false)}
          onImportItems={(scanned: ScannedListItem[]) => {
            for (const item of scanned) {
              addBudgetItem({
                budget_id: activeBudget.id,
                space_id: activeBudget.space_id,
                title: item.quantity ? `${item.title} (${item.quantity})` : item.title,
                unit_cost: item.unit_cost,
                quantity: item.numeric_qty,
                is_paid: false,
              });
            }
          }}
        />
      )}
    </div>
  );
}
