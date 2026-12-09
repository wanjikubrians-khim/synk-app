'use client';

import React, { useMemo, useRef, useState } from 'react';
import { useSynk } from '@/lib/store';
import {
  Calendar,
  Camera,
  Check,
  ImageDown,
  ListPlus,
  Plus,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { createWhatsAppShareUrl } from '@/lib/whatsapp';
import { WhatsAppIcon } from './icons/WhatsAppIcon';
import { ScanListModal } from './ScanListModal';
import type { ScannedListItem } from '@/lib/list-scanner';

const DEFAULT_LISTS = ['Supermarket', 'Town Run', 'Gifts'];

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

export function QuickShoppingList() {
  const {
    quickShoppingItems,
    activeSpaceId,
    spaces,
    addQuickShoppingItem,
    addQuickShoppingItems,
    toggleQuickShoppingItem,
    updateQuickShoppingItem,
    deleteQuickShoppingItem,
    clearCheckedQuickItems,
  } = useSynk();

  const todayIso = getLocalIso(0);

  // Default to All lists & All Dates so shared lists created by teammates are immediately visible
  const [selectedList, setSelectedList] = useState<string>('All');
  const [selectedDate, setSelectedDate] = useState<string>('all');
  const [newItemDate, setNewItemDate] = useState<string>(todayIso);
  const [customLists, setCustomLists] = useState<string[]>([]);
  const [showNewListInput, setShowNewListInput] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [newListDate, setNewListDate] = useState<string>(todayIso);

  // Continuous checklist line state
  const [draftLine, setDraftLine] = useState('');
  const [editingValues, setEditingValues] = useState<Record<string, string>>({});
  const [showBulkDraft, setShowBulkDraft] = useState(false);
  const [bulkDraftText, setBulkDraftText] = useState('');
  const [itemError, setItemError] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [exportingImage, setExportingImage] = useState(false);
  const [showScanner, setShowScanner] = useState(false);

  const newLineInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (msg: string) => {
    setStatusToast(msg);
    setTimeout(() => setStatusToast(null), 2400);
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

  // Lists with active items appear first so teammates immediately see shared lists
  const availableLists = useMemo(() => {
    const set = new Set<string>();
    customLists.forEach((l) => set.add(l));
    spaceItems.forEach((item) => {
      if (item.list_name?.trim()) set.add(item.list_name.trim());
    });
    DEFAULT_LISTS.forEach((l) => set.add(l));

    return Array.from(set).sort((a, b) => {
      const aCount = spaceItems.filter((i) => i.list_name === a && !i.is_checked).length;
      const bCount = spaceItems.filter((i) => i.list_name === b && !i.is_checked).length;
      if (aCount > 0 && bCount === 0) return -1;
      if (bCount > 0 && aCount === 0) return 1;
      return 0;
    });
  }, [customLists, spaceItems]);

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

  const pendingItems = filteredItems.filter((i) => !i.is_checked);
  const checkedItems = filteredItems.filter((i) => i.is_checked);
  const totalAllPending = spaceItems.filter((i) => !i.is_checked).length;

  const targetListForNewItem = selectedList === 'All' ? 'Supermarket' : selectedList;
  const effectiveNewItemDate = selectedDate !== 'all' ? selectedDate : newItemDate;
  const activeDateChipLabel =
    selectedDate === 'all' ? 'All Dates' : formatShortDate(selectedDate);
  const activeDateFullLabel =
    selectedDate === 'all' ? 'All Dates' : formatFullDateLabel(selectedDate);

  const getEffectiveSpaceId = () =>
    activeSpaceId !== 'all'
      ? activeSpaceId
      : spaces.find((s) => s.space_type === 'personal')?.id || spaces[0]?.id || '';

  const handleCreateCustomList = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newListName.trim();
    if (!clean) return;
    if (!availableLists.includes(clean)) {
      setCustomLists((prev) => [...prev, clean]);
    }
    const chosenDate = newListDate || todayIso;
    setSelectedList(clean);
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
    const res =
      lines.length > 1
        ? addQuickShoppingItems(
            lines.map((t) => ({
              space_id: effectiveSpaceId,
              list_name: targetListForNewItem,
              list_date: effectiveNewItemDate,
              title: t,
              quantity: null,
              note: null,
              is_checked: false,
            }))
          )
        : addQuickShoppingItem({
            space_id: effectiveSpaceId,
            list_name: targetListForNewItem,
            list_date: effectiveNewItemDate,
            title: lines[0],
            quantity: null,
            note: null,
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
      const res = addQuickShoppingItems(
        lines.map((t) => ({
          space_id: effectiveSpaceId,
          list_name: targetListForNewItem,
          list_date: effectiveNewItemDate,
          title: t,
          quantity: null,
          note: null,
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
    const res = addQuickShoppingItems(
      lines.map((t) => ({
        space_id: effectiveSpaceId,
        list_name: targetListForNewItem,
        list_date: effectiveNewItemDate,
        title: t,
        quantity: null,
        note: null,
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

  // Share as WhatsApp Text
  const handleShareWhatsAppText = () => {
    if (filteredItems.length === 0) return;
    const listTitle = selectedList === 'All' ? 'QUICK SHOPPING LIST' : `${selectedList.toUpperCase()} LIST`;
    const heading =
      selectedDate === 'all' ? `*${listTitle}*` : `*${listTitle} (${activeDateFullLabel})*`;
    const lines = [heading, ''];
    if (pendingItems.length > 0) {
      pendingItems.forEach((item) => {
        const qty = item.quantity ? ` (${item.quantity})` : '';
        const listTag = selectedList === 'All' ? ` [${item.list_name}]` : '';
        const dateTag = selectedDate === 'all' ? ` (${formatShortDate(getItemDate(item))})` : '';
        lines.push(`- [ ] ${item.title}${qty}${listTag}${dateTag}`);
      });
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

  // Generate crisp 2x PNG Checklist Card Image
  const generateQuickListImage = async (): Promise<Blob | null> => {
    return new Promise((resolve) => {
      const scale = 2;
      const width = 440 * scale;
      const paddingX = 32 * scale;
      const rowHeight = 36 * scale;
      const headerHeight = 128 * scale;
      const footerHeight = 64 * scale;

      const allDisplayItems = [...pendingItems, ...checkedItems];
      const listHeight = Math.max(1, allDisplayItems.length) * rowHeight;
      const height = headerHeight + listHeight + footerHeight;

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

      // Checklist rows
      let y = 136 * scale;
      allDisplayItems.forEach((item) => {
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
      ctx.fillText(`${allDisplayItems.length} items`, width - paddingX, height - 18 * scale);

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

  return (
    <div className="space-y-3">
      {/* Run / Errand List Filter Pills (All first so every shared list is immediately visible) */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
        <button
          type="button"
          onClick={() => setSelectedList('All')}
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
              onClick={() => setSelectedList(listName)}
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

      {/* Date Filter Strip: All Dates + saved list dates + direct Pick Date */}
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

        <label
          className="relative px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 bg-white text-[#555A64] border border-black/[0.05] hover:border-black/[0.12] flex items-center gap-1 cursor-pointer"
          title="Select a date"
        >
          <Calendar className="w-3 h-3 text-[#00BA88]" />
          <span>Select Date</span>
          <input
            type="date"
            value={effectiveNewItemDate}
            onChange={(e) => {
              if (e.target.value) {
                setSelectedDate(e.target.value);
                setNewItemDate(e.target.value);
              }
            }}
            className="absolute inset-0 opacity-0 cursor-pointer"
            aria-label="Select list date"
          />
        </label>
      </div>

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
              placeholder="e.g. Picnic Supplies or Supermarket"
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
        {/* Pad Header: List Title + Date + Action Controls */}
        <div className="px-4 py-3 border-b border-[#F4F6F8] bg-[#FAFAFB] space-y-2.5">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <h3 className="text-sm font-extrabold text-[#111315] truncate">
                {selectedList === 'All' ? 'All Quick Lists' : selectedList}
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E6F8F3] text-[#00BA88] shrink-0 whitespace-nowrap">
                {activeDateChipLabel}
              </span>
            </div>
            <p className="text-[11px] font-medium text-[#7E8695] truncate">
              {selectedDate === 'all'
                ? `${pendingItems.length} ${pendingItems.length === 1 ? 'item' : 'items'} left across all dates`
                : `${activeDateFullLabel} · ${pendingItems.length} ${pendingItems.length === 1 ? 'item' : 'items'} left`}
            </p>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setShowScanner(true)}
              className="px-2.5 py-1.5 rounded-full bg-[#E6F8F3] text-[#00BA88] text-[11px] font-bold flex items-center gap-1 whitespace-nowrap hover:bg-[#d6f6e1] active:scale-95 transition-all"
              title="Scan a handwritten list photo"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Scan</span>
            </button>

            <button
              type="button"
              onClick={() => setShowBulkDraft((prev) => !prev)}
              className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors active:scale-95 ${
                showBulkDraft
                  ? 'bg-[#181A1D] text-white'
                  : 'bg-[#F4F6F8] text-[#555A64] hover:text-[#111315]'
              }`}
              title="Paste or write multiple lines at once"
            >
              <ListPlus className="w-3.5 h-3.5" />
              <span>Multi-line</span>
            </button>

            {filteredItems.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleShareWhatsAppText}
                  className="px-2.5 py-1.5 rounded-full bg-[#E6F8F3] text-[#111315] text-[11px] font-bold flex items-center gap-1 whitespace-nowrap hover:bg-[#d6f6e1] active:scale-95 transition-all"
                  title="Send list as WhatsApp text"
                >
                  <WhatsAppIcon className="w-3.5 h-3.5 text-[#25D366]" />
                  <span>Text</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleShareOrSaveImage()}
                  disabled={exportingImage}
                  className="px-2.5 py-1.5 rounded-full bg-[#F4F6F8] text-[#111315] text-[11px] font-bold flex items-center gap-1 whitespace-nowrap hover:bg-[#EAECEF] active:scale-95 transition-all disabled:opacity-50"
                  title="Share or save list as image"
                >
                  <ImageDown className="w-3.5 h-3.5 text-[#00BA88]" />
                  <span>Image</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Optional Multi-line Bulk Textarea Mode */}
        {showBulkDraft && (
          <form onSubmit={handleBulkDraftSubmit} className="p-3.5 bg-[#F9FAFB] border-b border-[#F4F6F8] space-y-2">
            <textarea
              rows={4}
              value={bulkDraftText}
              onChange={(e) => setBulkDraftText(e.target.value)}
              placeholder={`Write or paste one item per line for ${targetListForNewItem} (${formatShortDate(effectiveNewItemDate)}):\nMilk\nBread\nGift wrap\nBirthday card`}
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

        {/* Interactive Checklist Lines */}
        <div className="divide-y divide-[#F4F6F8]">
          {pendingItems.map((item) => {
            const currentVal = editingValues[item.id] ?? item.title;
            const itemDateIso = getItemDate(item);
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
                  {selectedList === 'All' && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F6F8] text-[#7E8695] whitespace-nowrap">
                      {item.list_name}
                    </span>
                  )}
                  {selectedDate === 'all' && itemDateIso && (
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
          })}

          {/* Always-Ready Next Checkbox Line */}
          <div className="px-4 py-3 flex items-center gap-3 bg-[#FAFAFB]/70">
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
                pendingItems.length === 0
                  ? `Add item to ${targetListForNewItem} (${formatShortDate(effectiveNewItemDate)})...`
                  : 'Add next item (press Enter)...'
              }
              maxLength={160}
              disabled={spaces.length === 0}
              className="flex-1 min-w-0 bg-transparent text-xs font-semibold text-[#111315] placeholder-[#A3AAB8] focus:outline-none py-0.5"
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
                  <p className="text-xs font-semibold text-[#A3AAB8] line-through truncate">
                    {item.title}
                  </p>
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

      <ScanListModal
        isOpen={showScanner}
        mode="shopping"
        targetLabel={`${targetListForNewItem} (${formatShortDate(effectiveNewItemDate)})`}
        onClose={() => setShowScanner(false)}
        onImportItems={(scanned: ScannedListItem[]) => {
          const effectiveSpaceId = getEffectiveSpaceId();
          const res = addQuickShoppingItems(
            scanned.map((s) => ({
              space_id: effectiveSpaceId,
              list_name: targetListForNewItem,
              list_date: effectiveNewItemDate,
              title: s.title,
              quantity: s.quantity || null,
              note: null,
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
