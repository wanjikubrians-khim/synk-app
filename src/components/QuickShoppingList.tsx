'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSynk } from '@/lib/store';
import type { QuickShoppingItem } from '@/types';
import {
  ArrowRightLeft,
  Calculator,
  Calendar,
  Camera,
  Check,
  ImageDown,
  ListPlus,
  MapPin,
  MoreHorizontal,
  Plus,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { createWhatsAppShareUrl } from '@/lib/whatsapp';
import { WhatsAppIcon } from './icons/WhatsAppIcon';
import { ScanListModal } from './ScanListModal';
import type { ScannedListItem } from '@/lib/list-scanner';
import {
  SUGGESTED_STOPS,
  buildBudgetItemsFromQuickList,
  groupQuickItemsByStop,
  normalizeStopName,
} from '@/lib/quick-list';

const DEFAULT_LISTS = ['Supermarket', 'Town Run', 'Gifts'];

interface QuickShoppingListProps {
  onOpenBudget?: (budgetId: string, spaceId?: string) => void;
  /** Open straight onto this list (e.g. tapped from a plan) */
  initialListName?: string | null;
  onClearInitialList?: () => void;
}

function getLocalIso(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseLocalDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

function formatShortDate(iso: string): string {
  return parseLocalDate(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatFullDateLabel(iso: string): string {
  return parseLocalDate(iso).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function parseLinesIntoTitles(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) =>
      line
        .trim()
        .replace(/^([-*•]|\d+[.)]|\[[ xX]?\])\s*/g, '')
        .trim()
    )
    .filter(Boolean);
}

export function QuickShoppingList({
  onOpenBudget,
  initialListName,
  onClearInitialList,
}: QuickShoppingListProps = {}) {
  const {
    quickShoppingItems,
    budgetPlans,
    budgetItems,
    activeSpaceId,
    spaces,
    addQuickShoppingItem,
    addQuickShoppingItems,
    toggleQuickShoppingItem,
    updateQuickShoppingItem,
    deleteQuickShoppingItem,
    clearCheckedQuickItems,
    addBudgetPlan,
    addBudgetItem,
  } = useSynk();

  const todayIso = getLocalIso(0);

  // Default to All lists & All Dates so shared lists created by teammates are immediately visible
  const [selectedList, setSelectedList] = useState<string>('All');
  const [selectedDate, setSelectedDate] = useState<string>('all');
  const [newItemDate, setNewItemDate] = useState<string>(todayIso);
  const [draftListName, setDraftListName] = useState<string>('Supermarket');
  const [draftStop, setDraftStop] = useState<string>('');
  const [customLists, setCustomLists] = useState<string[]>([]);
  const [showNewListInput, setShowNewListInput] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [newListDate, setNewListDate] = useState<string>(todayIso);

  // Jump to a specific list when opened from a plan
  const [prevInitialListName, setPrevInitialListName] = useState<string | null>(null);
  if ((initialListName || null) !== prevInitialListName) {
    setPrevInitialListName(initialListName || null);
    const target = initialListName?.trim();
    if (target) {
      setSelectedList(target);
      setDraftListName(target);
      setSelectedDate('all');
      setCustomLists((prev) => (prev.includes(target) ? prev : [...prev, target]));
    }
  }
  useEffect(() => {
    if (initialListName) onClearInitialList?.();
  }, [initialListName, onClearInitialList]);

  // Continuous checklist line state
  const [draftLine, setDraftLine] = useState('');
  const [editingValues, setEditingValues] = useState<Record<string, string>>({});
  const [showBulkDraft, setShowBulkDraft] = useState(false);
  const [bulkDraftText, setBulkDraftText] = useState('');
  const [itemError, setItemError] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [exportingImage, setExportingImage] = useState(false);
  const [showScanner, setShowScanner] = useState(false);

  // Move / Stop modal state for any existing item
  const [organizingItem, setOrganizingItem] = useState<QuickShoppingItem | null>(null);
  const [orgListName, setOrgListName] = useState('');
  const [orgCustomListName, setOrgCustomListName] = useState('');
  const [orgStop, setOrgStop] = useState('');
  const [orgDate, setOrgDate] = useState(todayIso);

  // Convert to Budget modal state
  const [showBudgetModal, setShowBudgetModal] = useState(false);
  const [budgetMode, setBudgetMode] = useState<'new' | 'existing'>('new');
  const [budgetTitle, setBudgetTitle] = useState('');
  const [budgetLimitInput, setBudgetLimitInput] = useState('');
  const [targetExistingBudgetId, setTargetExistingBudgetId] = useState('');
  const [includeCheckedInBudget, setIncludeCheckedInBudget] = useState(false);
  const [budgetModalError, setBudgetModalError] = useState<string | null>(null);

  const newLineInputRef = useRef<HTMLInputElement | null>(null);
  const composerRef = useRef<HTMLDivElement | null>(null);
  const [composerFocused, setComposerFocused] = useState(false);
  const [showMoreActions, setShowMoreActions] = useState(false);

  const showToast = (msg: string) => {
    setStatusToast(msg);
    setTimeout(() => setStatusToast(null), 2600);
  };

  const getItemDate = (item: { list_date?: string; created_at?: string }) =>
    item.list_date || (item.created_at ? item.created_at.slice(0, 10) : todayIso);

  const spaceItems = useMemo(
    () =>
      quickShoppingItems.filter(
        (item) => activeSpaceId === 'all' || item.space_id === activeSpaceId
      ),
    [quickShoppingItems, activeSpaceId]
  );

  const spaceBudgets = useMemo(
    () =>
      budgetPlans.filter(
        (b) => activeSpaceId === 'all' || b.space_id === activeSpaceId
      ),
    [budgetPlans, activeSpaceId]
  );

  // Lists with active items appear first so teammates immediately see shared lists
  const availableLists = useMemo(() => {
    const set = new Set<string>();
    customLists.forEach((l) => set.add(l));
    spaceItems.forEach((item) => {
      if (item.list_name?.trim()) set.add(item.list_name.trim());
    });
    // Suggested lists only fill in when the space has none yet, to keep the row calm
    if (set.size === 0) set.add(DEFAULT_LISTS[0]);

    return Array.from(set).sort((a, b) => {
      const aCount = spaceItems.filter((i) => i.list_name === a && !i.is_checked).length;
      const bCount = spaceItems.filter((i) => i.list_name === b && !i.is_checked).length;
      if (aCount > 0 && bCount === 0) return -1;
      if (bCount > 0 && aCount === 0) return 1;
      return 0;
    });
  }, [customLists, spaceItems]);

  // Known shop/stop suggestions combining user stops + helpful presets
  const knownStops = useMemo(() => {
    const map = new Map<string, string>();
    spaceItems.forEach((item) => {
      const s = normalizeStopName(item.note);
      if (s && !map.has(s.toLowerCase())) {
        map.set(s.toLowerCase(), s);
      }
    });
    SUGGESTED_STOPS.forEach((s) => {
      if (!map.has(s.toLowerCase())) {
        map.set(s.toLowerCase(), s);
      }
    });
    return Array.from(map.values());
  }, [spaceItems]);

  // Only show dates that actually have saved items (plus currently picked date if user chose one)
  const savedDates = useMemo(() => {
    const set = new Set<string>();
    if (selectedDate !== 'all') {
      set.add(selectedDate);
    }
    spaceItems.forEach((item) => {
      if (selectedList === 'All' || item.list_name === selectedList) {
        const d = getItemDate(item);
        if (d) set.add(d);
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spaceItems, selectedList, selectedDate]);

  const filteredItems = useMemo(() => {
    const list = spaceItems.filter((item) => {
      const listMatch = selectedList === 'All' || item.list_name === selectedList;
      const dateMatch = selectedDate === 'all' || getItemDate(item) === selectedDate;
      return listMatch && dateMatch;
    });
    return [...list].sort((a, b) => {
      const dateCmp = getItemDate(a).localeCompare(getItemDate(b));
      if (dateCmp !== 0) return dateCmp;
      return new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spaceItems, selectedList, selectedDate]);

  const pendingItems = useMemo(
    () => filteredItems.filter((i) => !i.is_checked),
    [filteredItems]
  );
  const checkedItems = useMemo(
    () => filteredItems.filter((i) => i.is_checked),
    [filteredItems]
  );
  const groupedPending = useMemo(
    () => groupQuickItemsByStop(pendingItems),
    [pendingItems]
  );
  const hasStopGroups = groupedPending.some((g) => g.stop !== '');
  const totalAllPending = spaceItems.filter((i) => !i.is_checked).length;
  const listsWithPendingCount = new Set(
    pendingItems.map((i) => (i.list_name || '').trim().toLowerCase())
  ).size;

  const targetListForNewItem =
    selectedList === 'All'
      ? availableLists.includes(draftListName)
        ? draftListName
        : availableLists[0] || 'Supermarket'
      : selectedList;
  const effectiveNewItemDate = selectedDate !== 'all' ? selectedDate : newItemDate;
  const activeDateFullLabel =
    selectedDate === 'all' ? 'All Dates' : formatFullDateLabel(selectedDate);

  const getEffectiveSpaceId = () =>
    activeSpaceId !== 'all'
      ? activeSpaceId
      : spaces.find((s) => s.space_type === 'personal')?.id || spaces[0]?.id || '';

  const getCurrencyPref = () => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('synk_currency_pref') || 'KSh';
    }
    return 'KSh';
  };

  const handleSelectListTab = (listName: string) => {
    setSelectedList(listName);
    if (listName !== 'All') {
      setDraftListName(listName);
    }
  };

  const handleCreateCustomList = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newListName.trim();
    if (!clean) return;
    if (!availableLists.includes(clean)) {
      setCustomLists((prev) => [...prev, clean]);
    }
    const chosenDate = newListDate || todayIso;
    setSelectedList(clean);
    setDraftListName(clean);
    setSelectedDate(chosenDate);
    setNewItemDate(chosenDate);
    setNewListName('');
    setShowNewListInput(false);
    setTimeout(() => newLineInputRef.current?.focus(), 40);
  };

  const commitDraftLine = () => {
    setItemError(null);
    const lines = parseLinesIntoTitles(draftLine);
    if (lines.length === 0) return;

    const effectiveSpaceId = getEffectiveSpaceId();
    const cleanStop = normalizeStopName(draftStop) || null;
    const res =
      lines.length > 1
        ? addQuickShoppingItems(
            lines.map((t) => ({
              space_id: effectiveSpaceId,
              list_name: targetListForNewItem,
              list_date: effectiveNewItemDate,
              title: t,
              quantity: null,
              note: cleanStop,
              is_checked: false,
            }))
          )
        : addQuickShoppingItem({
            space_id: effectiveSpaceId,
            list_name: targetListForNewItem,
            list_date: effectiveNewItemDate,
            title: lines[0],
            quantity: null,
            note: cleanStop,
            is_checked: false,
          });

    if (!res.success) {
      setItemError(res.message || 'Could not add item.');
      return;
    }

    setDraftLine('');
    requestAnimationFrame(() => newLineInputRef.current?.focus());
  };

  const handleDraftKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitDraftLine();
    }
  };

  const handleDraftPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (pasted && pasted.includes('\n')) {
      e.preventDefault();
      const lines = parseLinesIntoTitles(pasted);
      if (lines.length === 0) return;
      const effectiveSpaceId = getEffectiveSpaceId();
      const cleanStop = normalizeStopName(draftStop) || null;
      const res = addQuickShoppingItems(
        lines.map((t) => ({
          space_id: effectiveSpaceId,
          list_name: targetListForNewItem,
          list_date: effectiveNewItemDate,
          title: t,
          quantity: null,
          note: cleanStop,
          is_checked: false,
        }))
      );
      if (res.success) {
        setDraftLine('');
        showToast(`Added ${lines.length} items`);
      }
    }
  };

  const handleBulkDraftSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setItemError(null);
    const lines = parseLinesIntoTitles(bulkDraftText);
    if (lines.length === 0) return;
    const effectiveSpaceId = getEffectiveSpaceId();
    const cleanStop = normalizeStopName(draftStop) || null;
    const res = addQuickShoppingItems(
      lines.map((t) => ({
        space_id: effectiveSpaceId,
        list_name: targetListForNewItem,
        list_date: effectiveNewItemDate,
        title: t,
        quantity: null,
        note: cleanStop,
        is_checked: false,
      }))
    );
    if (!res.success) {
      setItemError(res.message || 'Could not add items.');
      return;
    }
    setBulkDraftText('');
    setShowBulkDraft(false);
    showToast(`Added ${lines.length} ${lines.length === 1 ? 'item' : 'items'}`);
  };

  const handleInlineEditBlur = (id: string, originalTitle: string) => {
    const edited = editingValues[id];
    if (edited === undefined) return;
    const clean = edited.trim();
    setEditingValues((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    if (!clean) {
      deleteQuickShoppingItem(id);
      return;
    }
    if (clean !== originalTitle) {
      updateQuickShoppingItem(id, { title: clean });
    }
  };

  const openOrganizeModal = (item: QuickShoppingItem) => {
    setOrganizingItem(item);
    setOrgListName(item.list_name || 'Supermarket');
    setOrgCustomListName('');
    setOrgStop(normalizeStopName(item.note));
    setOrgDate(getItemDate(item));
  };

  const handleSaveOrganizeItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!organizingItem) return;
    const finalList = orgCustomListName.trim() || orgListName.trim() || organizingItem.list_name;
    const finalStop = normalizeStopName(orgStop) || null;
    const finalDate = orgDate || getItemDate(organizingItem);

    if (finalList && !availableLists.includes(finalList)) {
      setCustomLists((prev) => [...prev, finalList]);
    }

    updateQuickShoppingItem(organizingItem.id, {
      list_name: finalList,
      note: finalStop,
      list_date: finalDate,
    });

    const summary = finalStop ? `${finalList} (${finalStop})` : finalList;
    showToast(`Updated "${organizingItem.title}" to ${summary}`);
    setOrganizingItem(null);
  };

  const openBudgetModal = () => {
    const defaultName =
      selectedList === 'All' ? 'Shopping Budget' : `${selectedList} Budget`;
    setBudgetTitle(defaultName.slice(0, 80));
    setBudgetLimitInput('');
    setBudgetMode('new');
    setTargetExistingBudgetId(spaceBudgets[0]?.id || '');
    setIncludeCheckedInBudget(pendingItems.length === 0 && checkedItems.length > 0);
    setBudgetModalError(null);
    setShowBudgetModal(true);
  };

  const budgetPreview = useMemo(() => {
    const existingForTarget =
      budgetMode === 'existing' && targetExistingBudgetId
        ? budgetItems.filter((bi) => bi.budget_id === targetExistingBudgetId)
        : [];
    return buildBudgetItemsFromQuickList({
      quickItems: filteredItems,
      existingBudgetItems: existingForTarget,
      includeChecked: includeCheckedInBudget,
    });
  }, [
    budgetMode,
    targetExistingBudgetId,
    budgetItems,
    filteredItems,
    includeCheckedInBudget,
  ]);

  const handleConfirmSendToBudget = (e: React.FormEvent) => {
    e.preventDefault();
    setBudgetModalError(null);

    if (budgetPreview.itemsToAdd.length === 0) {
      setBudgetModalError(
        budgetPreview.skippedDuplicateCount > 0
          ? 'All selected items are already in that budget.'
          : 'No items selected to send to a budget.'
      );
      return;
    }

    const effectiveSpaceId = getEffectiveSpaceId();
    let targetBudgetId = '';
    let targetSpaceId = effectiveSpaceId;

    if (budgetMode === 'new') {
      const cleanTitle = budgetTitle.trim();
      if (!cleanTitle) {
        setBudgetModalError('Give your new budget a name.');
        return;
      }
      const res = addBudgetPlan({
        space_id: effectiveSpaceId,
        title: cleanTitle,
        budget_limit: Math.max(0, parseFloat(budgetLimitInput) || 0),
        start_date: selectedDate !== 'all' ? selectedDate : null,
        end_date: null,
        commitment_id: null,
      });
      if (!res.success || !res.budget) {
        setBudgetModalError(res.message || 'Could not create budget.');
        return;
      }
      targetBudgetId = res.budget.id;
      targetSpaceId = res.budget.space_id;
    } else {
      const existing = spaceBudgets.find((b) => b.id === targetExistingBudgetId);
      if (!existing) {
        setBudgetModalError('Select an existing budget first.');
        return;
      }
      targetBudgetId = existing.id;
      targetSpaceId = existing.space_id;
    }

    budgetPreview.itemsToAdd.forEach((line) => {
      addBudgetItem({
        budget_id: targetBudgetId,
        space_id: targetSpaceId,
        title: line.title,
        unit_cost: line.unit_cost,
        quantity: line.quantity,
        is_paid: line.is_paid,
      });
    });

    setShowBudgetModal(false);
    if (onOpenBudget) {
      onOpenBudget(targetBudgetId, targetSpaceId);
    } else {
      showToast(
        `Sent ${budgetPreview.itemsToAdd.length} ${
          budgetPreview.itemsToAdd.length === 1 ? 'item' : 'items'
        } to Budget Planner`
      );
    }
  };

  // Share as WhatsApp Text (grouped by stop when stops are present)
  const handleShareWhatsAppText = () => {
    if (filteredItems.length === 0) return;
    const listTitle = selectedList === 'All' ? 'QUICK SHOPPING LIST' : `${selectedList.toUpperCase()} LIST`;
    const heading =
      selectedDate === 'all' ? `*${listTitle}*` : `*${listTitle} (${activeDateFullLabel})*`;
    const lines = [heading, ''];

    if (pendingItems.length > 0) {
      if (hasStopGroups) {
        groupedPending.forEach((group, idx) => {
          if (idx > 0) lines.push('');
          if (group.stop) lines.push(`*${group.stop}*`);
          group.items.forEach((item) => {
            const qty = item.quantity ? ` (${item.quantity})` : '';
            const listTag = selectedList === 'All' ? ` [${item.list_name}]` : '';
            const dateTag = selectedDate === 'all' ? ` (${formatShortDate(getItemDate(item))})` : '';
            lines.push(`- [ ] ${item.title}${qty}${listTag}${dateTag}`);
          });
        });
      } else {
        pendingItems.forEach((item) => {
          const qty = item.quantity ? ` (${item.quantity})` : '';
          const listTag = selectedList === 'All' ? ` [${item.list_name}]` : '';
          const dateTag = selectedDate === 'all' ? ` (${formatShortDate(getItemDate(item))})` : '';
          lines.push(`- [ ] ${item.title}${qty}${listTag}${dateTag}`);
        });
      }
    }
    if (checkedItems.length > 0) {
      lines.push('');
      lines.push('Done:');
      checkedItems.forEach((item) => {
        const qty = item.quantity ? ` (${item.quantity})` : '';
        lines.push(`- [x] ${item.title}${qty}`);
      });
    }
    lines.push('', 'Sent via Synk');
    window.open(createWhatsAppShareUrl(lines.join('\n')), '_blank');
  };

  // Generate crisp 2x PNG Checklist Card Image (includes stop headers when present)
  const generateQuickListImage = async (): Promise<Blob | null> => {
    return new Promise((resolve) => {
      const scale = 2;
      const width = 440 * scale;
      const paddingX = 32 * scale;
      const rowHeight = 36 * scale;
      const groupHeaderHeight = 30 * scale;
      const headerHeight = 128 * scale;
      const footerHeight = 64 * scale;

      type RenderRow =
        | { kind: 'header'; label: string }
        | { kind: 'item'; item: QuickShoppingItem };

      const renderRows: RenderRow[] = [];
      if (hasStopGroups) {
        groupedPending.forEach((group) => {
          if (group.stop) {
            renderRows.push({ kind: 'header', label: group.stop });
          }
          group.items.forEach((item) => renderRows.push({ kind: 'item', item }));
        });
        if (checkedItems.length > 0) {
          renderRows.push({ kind: 'header', label: 'Done' });
          checkedItems.forEach((item) => renderRows.push({ kind: 'item', item }));
        }
      } else {
        [...pendingItems, ...checkedItems].forEach((item) =>
          renderRows.push({ kind: 'item', item })
        );
      }

      const contentHeight = Math.max(
        rowHeight,
        renderRows.reduce(
          (sum, row) => sum + (row.kind === 'header' ? groupHeaderHeight : rowHeight),
          0
        )
      );
      const height = headerHeight + contentHeight + footerHeight;

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = '#181A1D';
      ctx.fillRect(0, 0, width, 10 * scale);

      // Title
      ctx.textAlign = 'left';
      ctx.fillStyle = '#111315';
      ctx.font = `800 ${22 * scale}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
      ctx.fillText(selectedList === 'All' ? 'Quick Shopping List' : selectedList, paddingX, 58 * scale);

      // Subtitle
      ctx.fillStyle = '#7E8695';
      ctx.font = `600 ${12 * scale}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
      ctx.fillText(
        `${activeDateFullLabel}  •  ${pendingItems.length} left  •  ${checkedItems.length} done`,
        paddingX,
        82 * scale
      );

      // Divider
      ctx.strokeStyle = '#EAECEF';
      ctx.lineWidth = 1.5 * scale;
      ctx.beginPath();
      ctx.moveTo(paddingX, 104 * scale);
      ctx.lineTo(width - paddingX, 104 * scale);
      ctx.stroke();

      // Rows
      let y = 136 * scale;
      renderRows.forEach((row) => {
        if (row.kind === 'header') {
          ctx.fillStyle = '#00BA88';
          ctx.font = `800 ${11 * scale}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
          ctx.fillText(row.label.toUpperCase(), paddingX, y - 4 * scale);
          y += groupHeaderHeight;
          return;
        }

        const { item } = row;
        const boxSize = 16 * scale;
        const boxY = y - 13 * scale;

        if (item.is_checked) {
          ctx.fillStyle = '#00BA88';
          ctx.beginPath();
          ctx.roundRect(paddingX, boxY, boxSize, boxSize, 4 * scale);
          ctx.fill();

          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2.2 * scale;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(paddingX + 4 * scale, boxY + 8.5 * scale);
          ctx.lineTo(paddingX + 7 * scale, boxY + 11.5 * scale);
          ctx.lineTo(paddingX + 12 * scale, boxY + 5 * scale);
          ctx.stroke();
        } else {
          ctx.strokeStyle = '#C5CCD6';
          ctx.lineWidth = 2 * scale;
          ctx.beginPath();
          ctx.roundRect(paddingX, boxY, boxSize, boxSize, 4 * scale);
          ctx.stroke();
        }

        const qtyText = item.quantity ? ` (${item.quantity})` : '';
        const rawLabel = `${item.title}${qtyText}`;
        const label = rawLabel.length > 38 ? `${rawLabel.slice(0, 38)}...` : rawLabel;

        ctx.font = `600 ${14 * scale}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
        ctx.fillStyle = item.is_checked ? '#A3AAB8' : '#111315';
        const textX = paddingX + 26 * scale;
        ctx.fillText(label, textX, y);

        if (item.is_checked) {
          const textWidth = ctx.measureText(label).width;
          ctx.strokeStyle = '#A3AAB8';
          ctx.lineWidth = 1.4 * scale;
          ctx.beginPath();
          ctx.moveTo(textX, y - 4 * scale);
          ctx.lineTo(textX + textWidth, y - 4 * scale);
          ctx.stroke();
        }

        y += rowHeight;
      });

      ctx.strokeStyle = '#F4F6F8';
      ctx.lineWidth = 1.5 * scale;
      ctx.beginPath();
      ctx.moveTo(paddingX, height - 42 * scale);
      ctx.lineTo(width - paddingX, height - 42 * scale);
      ctx.stroke();

      ctx.fillStyle = '#A3AAB8';
      ctx.font = `600 ${11 * scale}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText('Synk Quick List', paddingX, height - 18 * scale);

      ctx.textAlign = 'right';
      ctx.fillText(`${pendingItems.length + checkedItems.length} items`, width - paddingX, height - 18 * scale);

      canvas.toBlob((blob) => resolve(blob), 'image/png');
    });
  };

  // Share as Image (mobile Web Share straight to WhatsApp, desktop PNG download)
  const handleShareOrSaveImage = async () => {
    if (filteredItems.length === 0 || exportingImage) return;
    setExportingImage(true);
    try {
      const blob = await generateQuickListImage();
      if (!blob) return;
      const slug = `${selectedList || 'quick-list'}-${selectedDate}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const file = new File([blob], `synk-${slug}.png`, { type: 'image/png' });

      if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: `${selectedList} (${activeDateFullLabel})`,
          });
          return;
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') return;
        }
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `synk-${slug}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Saved checklist image (PNG)');
    } finally {
      setExportingImage(false);
    }
  };

  const renderPendingRow = (item: QuickShoppingItem) => {
    const currentVal = editingValues[item.id] ?? item.title;
    const itemDateIso = getItemDate(item);
    // Only label rows with list / date when that actually tells them apart
    const showListTag = selectedList === 'All' && listsWithPendingCount > 1;
    const showDateTag = selectedDate === 'all' && savedDates.length > 1 && Boolean(itemDateIso);
    return (
      <div key={item.id} className="px-4 py-2.5 flex items-center gap-2.5 group">
        <button
          type="button"
          onClick={() => toggleQuickShoppingItem(item.id)}
          className="w-5 h-5 rounded-md border-2 border-[#C5CCD6] hover:border-[#00BA88] flex items-center justify-center shrink-0 transition-colors active:scale-90"
          aria-label={`Check off ${item.title}`}
        />

        <input
          type="text"
          value={currentVal}
          onChange={(e) =>
            setEditingValues((prev) => ({ ...prev, [item.id]: e.target.value }))
          }
          onBlur={() => handleInlineEditBlur(item.id, item.title)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.currentTarget.blur();
              newLineInputRef.current?.focus();
            }
          }}
          maxLength={160}
          className="flex-1 min-w-0 bg-transparent text-xs font-semibold text-[#111315] focus:outline-none py-0.5"
        />

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => openOrganizeModal(item)}
            className={`text-[10px] font-bold rounded-full text-[#A3AAB8] hover:bg-[#E6F8F3] hover:text-[#00BA88] whitespace-nowrap inline-flex items-center gap-1 transition-colors active:scale-95 ${
              showListTag ? 'px-2 py-0.5 bg-[#F4F6F8] text-[#555A64]' : 'p-1.5'
            }`}
            title="Move to another list or set shop/stop"
            aria-label={`Move ${item.title} or set shop`}
          >
            <ArrowRightLeft className="w-3 h-3 shrink-0" />
            {showListTag && <span>{item.list_name}</span>}
          </button>

          {showDateTag && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E6F8F3] text-[#00BA88] whitespace-nowrap">
              {formatShortDate(itemDateIso)}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => deleteQuickShoppingItem(item.id)}
          className="p-1 text-[#C5CCD6] hover:text-[#FF3B69] shrink-0 active:scale-90 transition-transform"
          aria-label="Delete item"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Run / Errand List Filter Pills (All first so every shared list is immediately visible) */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
        <button
          type="button"
          onClick={() => handleSelectListTab('All')}
          className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all ${
            selectedList === 'All'
              ? 'bg-[#181A1D] text-white shadow-sm'
              : 'bg-white text-[#7E8695] border border-black/[0.04] hover:text-[#111315]'
          }`}
        >
          <span>All</span>
          {totalAllPending > 0 && (
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                selectedList === 'All'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#F4F6F8] text-[#111315]'
              }`}
            >
              {totalAllPending}
            </span>
          )}
        </button>

        {availableLists.map((listName) => {
          const count = spaceItems.filter(
            (i) =>
              i.list_name === listName &&
              (selectedDate === 'all' || getItemDate(i) === selectedDate) &&
              !i.is_checked
          ).length;
          return (
            <button
              key={listName}
              type="button"
              onClick={() => handleSelectListTab(listName)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all ${
                selectedList === listName
                  ? 'bg-[#181A1D] text-white shadow-sm'
                  : 'bg-white text-[#7E8695] border border-black/[0.04] hover:text-[#111315]'
              }`}
            >
              <span>{listName}</span>
              {count > 0 && (
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                    selectedList === listName
                      ? 'bg-white/20 text-white'
                      : 'bg-[#F4F6F8] text-[#111315]'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            setNewListDate(effectiveNewItemDate);
            setShowNewListInput((prev) => !prev);
          }}
          className="px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 bg-[#E6F8F3] text-[#00BA88] hover:bg-[#d6f6e1] flex items-center gap-1 active:scale-95 transition-all"
        >
          <Plus className="w-3 h-3 stroke-[3]" />
          <span>New List</span>
        </button>
      </div>

      {/* Date Filter Strip: only when items span more than one day (or a date is picked) */}
      {(savedDates.length > 1 || selectedDate !== 'all') && (
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
        <button
          type="button"
          onClick={() => setSelectedDate('all')}
          className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 flex items-center gap-1 transition-all ${
            selectedDate === 'all'
              ? 'bg-[#E6F8F3] text-[#00BA88] border border-[#00BA88]/30'
              : 'bg-white text-[#7E8695] border border-black/[0.04] hover:text-[#111315]'
          }`}
        >
          <Calendar className="w-3 h-3 shrink-0" />
          <span>All Dates</span>
        </button>

        {savedDates.map((dateIso) => {
          const isSelected = dateIso === selectedDate;
          const datePendingCount = spaceItems.filter(
            (i) =>
              getItemDate(i) === dateIso &&
              (selectedList === 'All' || i.list_name === selectedList) &&
              !i.is_checked
          ).length;

          return (
            <button
              key={dateIso}
              type="button"
              onClick={() => {
                setSelectedDate(dateIso);
                setNewItemDate(dateIso);
              }}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 flex items-center gap-1 transition-all ${
                isSelected
                  ? 'bg-[#E6F8F3] text-[#00BA88] border border-[#00BA88]/30'
                  : 'bg-white text-[#7E8695] border border-black/[0.04] hover:text-[#111315]'
              }`}
            >
              <Calendar className="w-3 h-3 shrink-0" />
              <span>{formatShortDate(dateIso)}</span>
              {datePendingCount > 0 && (
                <span className="text-[10px] font-extrabold opacity-80">({datePendingCount})</span>
              )}
            </button>
          );
        })}

      </div>
      )}

      {/* Inline Custom List Name + Date Creator */}
      {showNewListInput && (
        <form
          onSubmit={handleCreateCustomList}
          className="bg-white rounded-[22px] p-3 shadow-card border border-[#00BA88]/25 space-y-2"
        >
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#00BA88] ml-1 shrink-0" />
            <input
              type="text"
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
              placeholder="e.g. Town Trip, Picnic Supplies, or Kamukunji"
              maxLength={60}
              className="flex-1 min-w-0 bg-transparent text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
              autoFocus
            />
            <button
              type="button"
              onClick={() => {
                setShowNewListInput(false);
                setNewListName('');
              }}
              className="p-1 text-[#A3AAB8] hover:text-[#111315]"
              aria-label="Cancel new list"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {DEFAULT_LISTS.some((l) => !availableLists.includes(l)) && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {DEFAULT_LISTS.filter((l) => !availableLists.includes(l)).map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setNewListName(suggestion)}
                  className="px-2.5 py-1 rounded-full bg-[#F4F6F8] text-[11px] font-bold text-[#555A64] hover:text-[#111315]"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#F4F6F8]">
            <input
              type="date"
              value={newListDate}
              onChange={(e) => setNewListDate(e.target.value)}
              className="bg-[#F4F6F8] rounded-xl px-2.5 py-1.5 text-[11px] font-semibold text-[#111315] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!newListName.trim()}
              className="px-3.5 py-1.5 rounded-full bg-[#181A1D] text-white text-[11px] font-bold whitespace-nowrap disabled:opacity-40"
            >
              Create List
            </button>
          </div>
        </form>
      )}

      {statusToast && (
        <div className="px-3.5 py-2 rounded-2xl bg-[#E6F8F3] text-[#00BA88] text-xs font-bold">
          {statusToast}
        </div>
      )}

      {/* ====================================================== */}
      {/* CONTINUOUS CHECKLIST PAD (Write all items in one space)*/}
      {/* ====================================================== */}
      <div className="bg-white rounded-[28px] shadow-card border border-black/[0.03] overflow-hidden">
        {/* Pad Header: title, count and compact actions */}
        <div className="px-4 py-3 border-b border-[#F4F6F8]">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-[#111315] truncate">
                {selectedList === 'All' ? 'All Lists' : selectedList}
              </h3>
              <p className="text-[11px] font-medium text-[#7E8695] truncate">
                {pendingItems.length === 0
                  ? 'Nothing left to get'
                  : `${pendingItems.length} ${pendingItems.length === 1 ? 'item' : 'items'} left`}
                {selectedDate !== 'all' ? ` · ${activeDateFullLabel}` : ''}
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setShowScanner(true)}
                className="w-8 h-8 rounded-full bg-[#F4F6F8] text-[#555A64] hover:text-[#111315] flex items-center justify-center active:scale-95 transition-all"
                title="Scan a handwritten list photo"
                aria-label="Scan a handwritten list photo"
              >
                <Camera className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowBulkDraft((prev) => !prev)}
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors active:scale-95 ${
                  showBulkDraft ? 'bg-[#181A1D] text-white' : 'bg-[#F4F6F8] text-[#555A64] hover:text-[#111315]'
                }`}
                title="Paste or write multiple lines at once"
                aria-label="Paste or write multiple lines at once"
              >
                <ListPlus className="w-4 h-4" />
              </button>
              {filteredItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowMoreActions((prev) => !prev)}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors active:scale-95 ${
                    showMoreActions ? 'bg-[#181A1D] text-white' : 'bg-[#F4F6F8] text-[#555A64] hover:text-[#111315]'
                  }`}
                  title="Share or budget this list"
                  aria-label="More list actions"
                  aria-expanded={showMoreActions}
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {showMoreActions && filteredItems.length > 0 && (
            <div className="mt-2.5 grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setShowMoreActions(false);
                  openBudgetModal();
                }}
                className="py-2 rounded-xl bg-[#F4F6F8] text-[#111315] text-[11px] font-bold flex items-center justify-center gap-1 active:scale-95 transition-all"
                title="Send these items to Budget Planner to add prices"
              >
                <Calculator className="w-3.5 h-3.5 text-[#00BA88]" />
                <span>Budget</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMoreActions(false);
                  handleShareWhatsAppText();
                }}
                className="py-2 rounded-xl bg-[#F4F6F8] text-[#111315] text-[11px] font-bold flex items-center justify-center gap-1 active:scale-95 transition-all"
                title="Send list as WhatsApp text"
              >
                <WhatsAppIcon className="w-3.5 h-3.5 text-[#25D366]" />
                <span>WhatsApp</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMoreActions(false);
                  void handleShareOrSaveImage();
                }}
                disabled={exportingImage}
                className="py-2 rounded-xl bg-[#F4F6F8] text-[#111315] text-[11px] font-bold flex items-center justify-center gap-1 active:scale-95 transition-all disabled:opacity-50"
                title="Share or save list as image"
              >
                <ImageDown className="w-3.5 h-3.5 text-[#00BA88]" />
                <span>Image</span>
              </button>
            </div>
          )}
        </div>

        {/* Optional Multi-line Bulk Textarea Mode */}
        {showBulkDraft && (
          <form onSubmit={handleBulkDraftSubmit} className="p-3.5 bg-[#F9FAFB] border-b border-[#F4F6F8] space-y-2">
            <textarea
              rows={4}
              value={bulkDraftText}
              onChange={(e) => setBulkDraftText(e.target.value)}
              placeholder={`Write or paste one item per line for ${targetListForNewItem}${
                draftStop.trim() ? ` at ${draftStop.trim()}` : ''
              } (${formatShortDate(effectiveNewItemDate)}):\nMilk\nBread\nMaasai shuka`}
              className="w-full bg-white border border-black/[0.05] rounded-2xl px-3.5 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none leading-relaxed"
              autoFocus
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold text-[#7E8695]">
                Each line becomes a checkable item
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowBulkDraft(false);
                    setBulkDraftText('');
                  }}
                  className="px-3 py-1.5 rounded-full text-[11px] font-bold text-[#7E8695] hover:bg-[#EAECEF]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!bulkDraftText.trim()}
                  className="px-3.5 py-1.5 rounded-full bg-[#00BA88] text-white text-[11px] font-bold active:scale-95 disabled:opacity-40"
                >
                  Add All Lines
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Interactive Checklist Lines (automatically grouped by shop/stop when stops are used) */}
        <div className="divide-y divide-[#F4F6F8]">
          {hasStopGroups
            ? groupedPending.map((group) => (
                <div key={group.stop || 'other'} className="divide-y divide-[#F4F6F8]">
                  <div className="px-4 py-2 bg-[#F9FAFB] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <MapPin className="w-3.5 h-3.5 text-[#00BA88] shrink-0" />
                      <span className="text-[11px] font-extrabold text-[#111315] truncate">
                        {group.stop}
                      </span>
                      <span className="text-[10px] font-bold text-[#7E8695]">
                        ({group.items.length})
                      </span>
                    </div>
                    {group.stop !== 'Other Items' && (
                      <button
                        type="button"
                        onClick={() => {
                          setDraftStop(group.stop);
                          newLineInputRef.current?.focus();
                        }}
                        className="text-[10px] font-bold text-[#00BA88] hover:underline whitespace-nowrap shrink-0"
                      >
                        + Add here
                      </button>
                    )}
                  </div>
                  {group.items.map((item) => renderPendingRow(item))}
                </div>
              ))
            : pendingItems.map((item) => renderPendingRow(item))}

          {pendingItems.length === 0 && (
            <div className="px-4 pt-4 pb-1 text-[11px] text-[#A3AAB8]">
              Type an item below, paste a list, or scan a photo.
            </div>
          )}

          {/* Always-ready add line; list / shop / date options appear while typing */}
          <div
            ref={composerRef}
            onFocus={() => setComposerFocused(true)}
            onBlur={() => {
              setTimeout(() => {
                const root = composerRef.current;
                if (root && !root.contains(document.activeElement)) setComposerFocused(false);
              }, 150);
            }}
          >
            <div className="px-4 py-3 flex items-center gap-3">
              <span className="w-5 h-5 rounded-md border-2 border-dashed border-[#C5CCD6] flex items-center justify-center shrink-0 text-[#A3AAB8]">
                <Plus className="w-3 h-3 stroke-[2.6]" />
              </span>

              <input
                ref={newLineInputRef}
                type="text"
                value={draftLine}
                onChange={(e) => setDraftLine(e.target.value)}
                onKeyDown={handleDraftKeyDown}
                onPaste={handleDraftPaste}
                placeholder={
                  selectedList === 'All' ? `Add item to ${targetListForNewItem}...` : 'Add an item...'
                }
                maxLength={160}
                disabled={spaces.length === 0}
                className="flex-1 min-w-0 bg-transparent text-[16px] sm:text-xs font-semibold text-[#111315] placeholder-[#A3AAB8] focus:outline-none py-0.5"
              />

              {draftLine.trim() && (
                <button
                  type="button"
                  onClick={commitDraftLine}
                  className="px-3 py-1 rounded-full bg-[#181A1D] text-white text-[11px] font-bold whitespace-nowrap active:scale-95 transition-transform shrink-0"
                >
                  Add
                </button>
              )}
            </div>

            {(composerFocused || draftLine.trim() || draftStop.trim()) && (
              <div className="px-4 pb-3 -mt-1 flex items-center gap-1.5 flex-wrap">
                {selectedList === 'All' && (
                  <div className="inline-flex items-center gap-1 bg-[#F4F6F8] rounded-full px-2.5 py-1">
                    <Tag className="w-3 h-3 text-[#00BA88] shrink-0" />
                    <select
                      value={targetListForNewItem}
                      onChange={(e) => setDraftListName(e.target.value)}
                      aria-label="Choose list for new items"
                      className="bg-transparent text-[11px] font-bold text-[#111315] focus:outline-none cursor-pointer"
                    >
                      {availableLists.map((listName) => (
                        <option key={listName} value={listName}>
                          {listName}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="flex-1 min-w-[120px] inline-flex items-center gap-1 bg-[#F4F6F8] rounded-full px-2.5 py-1">
                  <MapPin className="w-3 h-3 text-[#7E8695] shrink-0" />
                  <input
                    type="text"
                    list="quick-list-stop-suggestions"
                    value={draftStop}
                    onChange={(e) => setDraftStop(e.target.value)}
                    placeholder="Shop (optional)"
                    maxLength={40}
                    className="flex-1 min-w-0 bg-transparent text-[16px] sm:text-[11px] font-semibold text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                  />
                  {draftStop && (
                    <button
                      type="button"
                      onClick={() => setDraftStop('')}
                      className="text-[#A3AAB8] hover:text-[#111315]"
                      aria-label="Clear shop stop"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                  <datalist id="quick-list-stop-suggestions">
                    {knownStops.map((stop) => (
                      <option key={stop} value={stop} />
                    ))}
                  </datalist>
                </div>

                <label
                  className="relative inline-flex items-center gap-1 bg-[#F4F6F8] rounded-full px-2.5 py-1 text-[11px] font-bold text-[#555A64] cursor-pointer"
                  title="Date for new items"
                >
                  <Calendar className="w-3 h-3 text-[#00BA88]" />
                  <span>{effectiveNewItemDate === todayIso ? 'Today' : formatShortDate(effectiveNewItemDate)}</span>
                  <input
                    type="date"
                    value={effectiveNewItemDate}
                    onChange={(e) => {
                      if (!e.target.value) return;
                      setNewItemDate(e.target.value);
                      if (selectedDate !== 'all') setSelectedDate(e.target.value);
                    }}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                    aria-label="Date for new items"
                  />
                </label>
              </div>
            )}
          </div>
        </div>

        {itemError && (
          <div className="px-4 py-2 bg-[#FFF0F4] text-[#FF3B69] text-[11px] font-bold">
            {itemError}
          </div>
        )}
      </div>

      {/* Checked / Picked Up Items */}
      {checkedItems.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-extrabold text-[#7E8695] uppercase tracking-wider">
              Done ({checkedItems.length})
            </span>
            <button
              type="button"
              onClick={() =>
                clearCheckedQuickItems(
                  activeSpaceId,
                  selectedList,
                  selectedDate === 'all' ? undefined : selectedDate
                )
              }
              className="text-[11px] font-bold text-[#FF3B69] hover:underline"
            >
              Clear Done
            </button>
          </div>

          <div className="bg-white/80 rounded-[24px] divide-y divide-[#F4F6F8] border border-black/[0.02] overflow-hidden">
            {checkedItems.map((item) => (
              <div
                key={item.id}
                onClick={() => toggleQuickShoppingItem(item.id)}
                className="px-4 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-white transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-5 h-5 rounded-md bg-[#00BA88] text-white flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#A3AAB8] line-through truncate">
                      {item.title}
                    </p>
                    {normalizeStopName(item.note) && (
                      <p className="text-[10px] text-[#A3AAB8] truncate">
                        {normalizeStopName(item.note)}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteQuickShoppingItem(item.id);
                  }}
                  className="p-1 text-[#A3AAB8] hover:text-[#FF3B69] shrink-0"
                  aria-label="Delete item"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ====================================================== */}
      {/* MOVE ITEM / SET SHOP STOP MODAL                        */}
      {/* ====================================================== */}
      {organizingItem && (
        <div className="fixed inset-0 z-[80] bg-black/50 backdrop-blur-sm flex flex-col justify-end sm:justify-center p-3 sm:p-4">
          <div className="absolute inset-0" onClick={() => setOrganizingItem(null)} />
          <form
            onSubmit={handleSaveOrganizeItem}
            className="relative bg-white rounded-[28px] p-5 max-w-md w-full mx-auto shadow-2xl border border-black/[0.03] space-y-4 max-h-[85dvh] overflow-y-auto overscroll-contain"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-[#111315] truncate">
                  Organize &ldquo;{organizingItem.title}&rdquo;
                </h3>
                <p className="text-[11px] text-[#7E8695]">
                  Move to another run or tag the exact shop/stop
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOrganizingItem(null)}
                className="p-1.5 rounded-full text-[#A3AAB8] hover:text-[#111315] hover:bg-[#F4F6F8]"
                aria-label="Close organize dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Move to List / Run */}
            <div className="space-y-2">
              <label className="block text-[11px] font-bold text-[#7E8695] uppercase tracking-wider">
                List / Run
              </label>
              <div className="flex flex-wrap gap-1.5">
                {availableLists.map((listName) => {
                  const active = !orgCustomListName.trim() && orgListName === listName;
                  return (
                    <button
                      key={listName}
                      type="button"
                      onClick={() => {
                        setOrgListName(listName);
                        setOrgCustomListName('');
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                        active
                          ? 'bg-[#181A1D] text-white shadow-sm'
                          : 'bg-[#F4F6F8] text-[#555A64] hover:text-[#111315]'
                      }`}
                    >
                      {listName}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                value={orgCustomListName}
                onChange={(e) => setOrgCustomListName(e.target.value)}
                placeholder="Or type a brand new list name..."
                maxLength={60}
                className="w-full bg-[#F4F6F8] rounded-2xl px-3.5 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
              />
            </div>

            {/* Shop / Stop inside the run */}
            <div className="space-y-2">
              <label className="block text-[11px] font-bold text-[#7E8695] uppercase tracking-wider">
                Shop / Stop (optional)
              </label>
              <input
                type="text"
                value={orgStop}
                onChange={(e) => setOrgStop(e.target.value)}
                placeholder="e.g. Supermarket, Kamukunji, Luthuli"
                maxLength={40}
                className="w-full bg-[#F4F6F8] rounded-2xl px-3.5 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5">
                {knownStops.slice(0, 8).map((stop) => (
                  <button
                    key={stop}
                    type="button"
                    onClick={() => setOrgStop(stop)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
                      orgStop.trim().toLowerCase() === stop.toLowerCase()
                        ? 'bg-[#E6F8F3] text-[#00BA88] border border-[#00BA88]/30'
                        : 'bg-[#F9FAFB] text-[#555A64] border border-black/[0.04]'
                    }`}
                  >
                    {stop}
                  </button>
                ))}
                {orgStop && (
                  <button
                    type="button"
                    onClick={() => setOrgStop('')}
                    className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#FFF0F4] text-[#FF3B69]"
                  >
                    Clear stop
                  </button>
                )}
              </div>
            </div>

            {/* Date */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-[#7E8695] uppercase tracking-wider">
                Date
              </label>
              <input
                type="date"
                value={orgDate}
                onChange={(e) => setOrgDate(e.target.value)}
                className="w-full bg-[#F4F6F8] rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-[#111315] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-full bg-[#181A1D] text-white text-xs font-bold shadow-md active:scale-98 transition-transform"
            >
              Save Changes
            </button>
          </form>
        </div>
      )}

      {/* ====================================================== */}
      {/* SEND QUICK LIST TO BUDGET PLANNER MODAL                */}
      {/* ====================================================== */}
      {showBudgetModal && (
        <div className="fixed inset-0 z-[80] bg-black/50 backdrop-blur-sm flex flex-col justify-end sm:justify-center p-3 sm:p-4">
          <div className="absolute inset-0" onClick={() => setShowBudgetModal(false)} />
          <form
            onSubmit={handleConfirmSendToBudget}
            className="relative bg-white rounded-[28px] p-5 max-w-md w-full mx-auto shadow-2xl border border-black/[0.03] space-y-4 max-h-[85dvh] overflow-y-auto overscroll-contain"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-[#181A1D] text-[#00BA88] flex items-center justify-center shrink-0">
                  <Calculator className="w-4 h-4 stroke-[2.2]" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-[#111315] truncate">
                    Budget This Quick List
                  </h3>
                  <p className="text-[11px] text-[#7E8695]">
                    Import items into Budget Planner so you can add prices
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBudgetModal(false)}
                className="p-1.5 rounded-full text-[#A3AAB8] hover:text-[#111315] hover:bg-[#F4F6F8]"
                aria-label="Close budget dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {spaceBudgets.length > 0 && (
              <div className="bg-[#F4F6F8] p-1 rounded-full grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => setBudgetMode('new')}
                  className={`py-2 px-3 rounded-full text-xs font-bold transition-all ${
                    budgetMode === 'new'
                      ? 'bg-white text-[#111315] shadow-xs'
                      : 'text-[#7E8695]'
                  }`}
                >
                  New Budget
                </button>
                <button
                  type="button"
                  onClick={() => setBudgetMode('existing')}
                  className={`py-2 px-3 rounded-full text-xs font-bold transition-all ${
                    budgetMode === 'existing'
                      ? 'bg-white text-[#111315] shadow-xs'
                      : 'text-[#7E8695]'
                  }`}
                >
                  Add to Existing
                </button>
              </div>
            )}

            {budgetMode === 'new' ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                    Budget Name
                  </label>
                  <input
                    type="text"
                    value={budgetTitle}
                    onChange={(e) => setBudgetTitle(e.target.value)}
                    placeholder="e.g. Supermarket Budget"
                    maxLength={80}
                    required
                    className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs font-semibold text-[#111315] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                    Budget Limit ({getCurrencyPref()}, optional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={budgetLimitInput}
                    onChange={(e) => setBudgetLimitInput(e.target.value)}
                    placeholder="e.g. 5000"
                    className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs font-semibold text-[#111315] focus:outline-none"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                  Choose Budget
                </label>
                <select
                  value={targetExistingBudgetId}
                  onChange={(e) => setTargetExistingBudgetId(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs font-semibold text-[#111315] focus:outline-none"
                >
                  {spaceBudgets.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {checkedItems.length > 0 && (
              <label className="flex items-center gap-2 text-xs font-semibold text-[#555A64] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeCheckedInBudget}
                  onChange={(e) => setIncludeCheckedInBudget(e.target.checked)}
                  className="rounded accent-[#00BA88]"
                />
                <span>Include {checkedItems.length} already checked items</span>
              </label>
            )}

            <div className="p-3 rounded-2xl bg-[#F9FAFB] border border-[#EAECEF] text-xs text-[#555A64]">
              <span className="font-extrabold text-[#111315]">
                {budgetPreview.itemsToAdd.length}{' '}
                {budgetPreview.itemsToAdd.length === 1 ? 'item' : 'items'}
              </span>{' '}
              will be added to Budget Planner.
              {budgetPreview.skippedDuplicateCount > 0 && (
                <span className="block text-[11px] text-[#7E8695] mt-0.5">
                  {budgetPreview.skippedDuplicateCount} already in that budget will be skipped.
                </span>
              )}
            </div>

            {budgetModalError && (
              <div className="p-3 rounded-2xl bg-[#FFF0F4] text-[#FF3B69] text-xs font-semibold">
                {budgetModalError}
              </div>
            )}

            <button
              type="submit"
              disabled={budgetPreview.itemsToAdd.length === 0}
              className="w-full py-3.5 rounded-full bg-[#00BA88] text-white text-xs font-extrabold shadow-md active:scale-98 transition-transform disabled:opacity-40"
            >
              {budgetMode === 'new' ? 'Create & Open Budget' : 'Add Items & Open Budget'}
            </button>
          </form>
        </div>
      )}

      <ScanListModal
        isOpen={showScanner}
        mode="shopping"
        targetLabel={`${targetListForNewItem}${draftStop.trim() ? ` (${draftStop.trim()})` : ''}`}
        onClose={() => setShowScanner(false)}
        onImportItems={(scanned: ScannedListItem[]) => {
          const effectiveSpaceId = getEffectiveSpaceId();
          const cleanStop = normalizeStopName(draftStop) || null;
          const res = addQuickShoppingItems(
            scanned.map((s) => ({
              space_id: effectiveSpaceId,
              list_name: targetListForNewItem,
              list_date: effectiveNewItemDate,
              title: s.title,
              quantity: s.quantity || null,
              note: cleanStop,
              is_checked: false,
            }))
          );
          if (res.success) {
            showToast(`Imported ${scanned.length} ${scanned.length === 1 ? 'item' : 'items'} from photo`);
          }
        }}
      />
    </div>
  );
}
