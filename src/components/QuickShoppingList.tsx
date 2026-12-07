'use client';

import React, { useMemo, useState } from 'react';
import { useSynk } from '@/lib/store';
import { Check, Plus, ShoppingCart, Tag, Trash2, X } from 'lucide-react';
import { createWhatsAppShareUrl } from '@/lib/whatsapp';
import { WhatsAppIcon } from './icons/WhatsAppIcon';

const DEFAULT_LISTS = ['Supermarket', 'Town Run', 'Gifts'];

export function QuickShoppingList() {
  const {
    quickShoppingItems,
    activeSpaceId,
    spaces,
    addQuickShoppingItem,
    toggleQuickShoppingItem,
    deleteQuickShoppingItem,
    clearCheckedQuickItems,
  } = useSynk();

  const [selectedList, setSelectedList] = useState<string>('All');
  const [customLists, setCustomLists] = useState<string[]>([]);
  const [showNewListInput, setShowNewListInput] = useState(false);
  const [newListName, setNewListName] = useState('');

  // Quick inline add state
  const [itemTitle, setItemTitle] = useState('');
  const [itemQty, setItemQty] = useState('');
  const [itemError, setItemError] = useState<string | null>(null);

  const spaceItems = useMemo(
    () =>
      quickShoppingItems.filter(
        (item) => activeSpaceId === 'all' || item.space_id === activeSpaceId
      ),
    [quickShoppingItems, activeSpaceId]
  );

  // Merge default runs + custom runs + any existing list names from items
  const availableLists = useMemo(() => {
    const set = new Set<string>(DEFAULT_LISTS);
    customLists.forEach((l) => set.add(l));
    spaceItems.forEach((item) => {
      if (item.list_name?.trim()) set.add(item.list_name.trim());
    });
    return Array.from(set);
  }, [customLists, spaceItems]);

  const filteredItems = useMemo(() => {
    if (selectedList === 'All') return spaceItems;
    return spaceItems.filter((item) => item.list_name === selectedList);
  }, [spaceItems, selectedList]);

  const pendingItems = filteredItems.filter((i) => !i.is_checked);
  const checkedItems = filteredItems.filter((i) => i.is_checked);

  const targetListForNewItem = selectedList === 'All' ? 'Supermarket' : selectedList;

  const handleCreateCustomList = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newListName.trim();
    if (!clean) return;
    if (!availableLists.includes(clean)) {
      setCustomLists((prev) => [...prev, clean]);
    }
    setSelectedList(clean);
    setNewListName('');
    setShowNewListInput(false);
  };

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setItemError(null);
    if (!itemTitle.trim()) return;

    const effectiveSpaceId =
      activeSpaceId !== 'all'
        ? activeSpaceId
        : spaces.find((s) => s.space_type === 'personal')?.id || spaces[0]?.id || '';

    const res = addQuickShoppingItem({
      space_id: effectiveSpaceId,
      list_name: targetListForNewItem,
      title: itemTitle.trim(),
      quantity: itemQty.trim() || null,
      note: null,
      is_checked: false,
    });

    if (!res.success) {
      setItemError(res.message || 'Could not add item.');
      return;
    }

    setItemTitle('');
    setItemQty('');
  };

  const handleShareWhatsApp = () => {
    if (filteredItems.length === 0) return;
    const heading =
      selectedList === 'All' ? '*QUICK SHOPPING LIST*' : `*${selectedList.toUpperCase()} LIST*`;
    const lines = [heading, ''];
    if (pendingItems.length > 0) {
      pendingItems.forEach((item) => {
        const qty = item.quantity ? ` (${item.quantity})` : '';
        const tag = selectedList === 'All' ? ` [${item.list_name}]` : '';
        lines.push(`- [ ] ${item.title}${qty}${tag}`);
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

  return (
    <div className="space-y-3.5">
      {/* Header summary + quick WhatsApp share */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-[#7E8695]">
            {pendingItems.length === 0
              ? 'Draft rough lists for supermarket, town runs, or gifts'
              : `${pendingItems.length} ${pendingItems.length === 1 ? 'item' : 'items'} left to pick up`}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {filteredItems.length > 0 && (
            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="p-2 rounded-full bg-[#E6F8F3] text-[#25D366] hover:bg-[#d6f6e1] active:scale-95 transition-all"
              title="Share quick list on WhatsApp"
              aria-label="Share quick list on WhatsApp"
            >
              <WhatsAppIcon className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Run / Errand List Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
        <button
          type="button"
          onClick={() => setSelectedList('All')}
          className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-all ${
            selectedList === 'All'
              ? 'bg-[#181A1D] text-white shadow-sm'
              : 'bg-white text-[#7E8695] border border-black/[0.04] hover:text-[#111315]'
          }`}
        >
          All
        </button>

        {availableLists.map((listName) => {
          const count = spaceItems.filter((i) => i.list_name === listName && !i.is_checked).length;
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
          onClick={() => setShowNewListInput((prev) => !prev)}
          className="px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 bg-[#E6F8F3] text-[#00BA88] hover:bg-[#d6f6e1] flex items-center gap-1 active:scale-95 transition-all"
        >
          <Plus className="w-3 h-3 stroke-[3]" />
          <span>New Run</span>
        </button>
      </div>

      {/* Inline Custom Run Name Creator */}
      {showNewListInput && (
        <form
          onSubmit={handleCreateCustomList}
          className="bg-white rounded-[22px] p-2.5 shadow-card border border-[#00BA88]/25 flex items-center gap-2"
        >
          <Tag className="w-4 h-4 text-[#00BA88] ml-1.5 shrink-0" />
          <input
            type="text"
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
            placeholder="e.g. Friend's Birthday Gifts or Weekend Errands"
            maxLength={60}
            className="flex-1 min-w-0 bg-transparent text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
            autoFocus
          />
          <button
            type="submit"
            disabled={!newListName.trim()}
            className="px-3 py-1.5 rounded-full bg-[#181A1D] text-white text-[11px] font-bold whitespace-nowrap disabled:opacity-40"
          >
            Create
          </button>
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
        </form>
      )}

      {/* Fast Inline Add Bar (Zero modal friction) */}
      <form
        onSubmit={handleQuickAdd}
        className="bg-white rounded-[24px] p-2.5 shadow-card border border-black/[0.03] space-y-2"
      >
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={itemTitle}
            onChange={(e) => setItemTitle(e.target.value)}
            placeholder={`Add to ${targetListForNewItem} (e.g. Gift wrap, Milk, Charger)...`}
            maxLength={160}
            className="flex-1 min-w-0 bg-[#F4F6F8] rounded-2xl px-3.5 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
          />
          <input
            type="text"
            value={itemQty}
            onChange={(e) => setItemQty(e.target.value)}
            placeholder="Qty"
            maxLength={20}
            className="w-14 bg-[#F4F6F8] rounded-2xl px-2.5 py-2.5 text-xs text-center text-[#111315] placeholder-[#A3AAB8] focus:outline-none shrink-0"
          />
          <button
            type="submit"
            disabled={!itemTitle.trim() || spaces.length === 0}
            className="w-9 h-9 rounded-full bg-[#181A1D] text-white flex items-center justify-center shrink-0 active:scale-95 transition-transform disabled:opacity-40"
            aria-label="Add item"
            title="Add item"
          >
            <Plus className="w-4 h-4 stroke-[2.8]" />
          </button>
        </div>

        {itemError && (
          <p className="text-[11px] font-bold text-[#FF3B69] px-1">{itemError}</p>
        )}
      </form>

      {/* Items List */}
      {filteredItems.length === 0 ? (
        <div className="text-center py-10 px-5 rounded-[28px] bg-white shadow-card border border-black/[0.02] text-[#7E8695] space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-[#E6F8F3] flex items-center justify-center text-[#00BA88] mx-auto">
            <ShoppingCart className="w-5 h-5 stroke-[2]" />
          </div>
          <div>
            <p className="text-sm font-extrabold text-[#111315]">
              {selectedList === 'All' ? 'Your quick list is empty' : `No items in ${selectedList}`}
            </p>
            <p className="text-xs mt-1 text-[#7E8695] max-w-xs mx-auto leading-relaxed">
              Jot down anything you need to grab on a supermarket trip, town run, or gift shopping without cluttering your home restock tracker.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Pending Items */}
          {pendingItems.length > 0 && (
            <div className="bg-white rounded-[26px] divide-y divide-[#F4F6F8] shadow-card border border-black/[0.02] overflow-hidden">
              {pendingItems.map((item) => (
                <div
                  key={item.id}
                  onClick={() => toggleQuickShoppingItem(item.id)}
                  className="px-4 py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#FAFAFB] active:bg-[#F4F6F8] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-5 h-5 rounded-full border-2 border-[#D6DBE3] flex items-center justify-center shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#111315] truncate">{item.title}</p>
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        {selectedList === 'All' && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F6F8] text-[#7E8695]">
                            {item.list_name}
                          </span>
                        )}
                        {item.quantity && (
                          <span className="text-[10px] font-bold text-[#00BA88]">
                            Qty: {item.quantity}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteQuickShoppingItem(item.id);
                    }}
                    className="p-1.5 text-[#A3AAB8] hover:text-[#FF3B69] shrink-0 active:scale-90 transition-transform"
                    aria-label="Delete item"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Checked / Bought Items */}
          {checkedItems.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-extrabold text-[#7E8695] uppercase tracking-wider">
                  Picked Up ({checkedItems.length})
                </span>
                <button
                  type="button"
                  onClick={() => clearCheckedQuickItems(activeSpaceId, selectedList)}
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
                      <span className="w-5 h-5 rounded-full bg-[#00BA88] text-white flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#A3AAB8] line-through truncate">
                          {item.title}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteQuickShoppingItem(item.id);
                      }}
                      className="p-1.5 text-[#A3AAB8] hover:text-[#FF3B69] shrink-0"
                      aria-label="Delete item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
