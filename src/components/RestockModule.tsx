'use client';

import React, { useState } from 'react';
import { useSynk } from '@/lib/store';
import { RestockItem, RestockCategory } from '@/types';
import { 
  ShoppingBag, 
  Plus, 
  Trash2, 
  Check, 
  RotateCcw,
  Sparkles,
  MessageCircle
} from 'lucide-react';
import { createWhatsAppShareUrl, formatRestockWhatsAppMessage } from '@/lib/whatsapp';

const CATEGORIES: { key: RestockCategory; label: string }[] = [
  { key: 'produce', label: 'Produce' },
  { key: 'fridge', label: 'Fridge' },
  { key: 'pantry', label: 'Pantry' },
  { key: 'household', label: 'Household' },
  { key: 'snacks', label: 'Snacks' },
  { key: 'personal', label: 'Personal' },
];

export function RestockModule() {
  const { 
    restockItems, 
    activeSpaceId, 
    activeSpace,
    spaces, 
    toggleRestockLow, 
    toggleRestockComplete, 
    deleteRestockItem, 
    addRestockItem 
  } = useSynk();

  const handleShareWhatsAppGroceries = () => {
    const text = formatRestockWhatsAppMessage(restockItems, activeSpace?.name || 'Our Home');
    window.open(createWhatsAppShareUrl(text), '_blank');
  };

  const [supermarketMode, setSupermarketMode] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [showAddSheet, setShowAddSheet] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<RestockCategory>('produce');
  const [quantity, setQuantity] = useState('1');
  const [targetSpaceId, setTargetSpaceId] = useState(activeSpaceId !== 'all' ? activeSpaceId : spaces[0]?.id || '');

  const filteredItems = restockItems.filter((item) => {
    const spaceMatches = activeSpaceId === 'all' || item.space_id === activeSpaceId;
    const categoryMatches = selectedCategory === 'all' || item.category === selectedCategory;
    return spaceMatches && categoryMatches;
  });

  const lowStockItems = filteredItems.filter((i) => i.is_low && !i.is_completed);
  const regularItems = filteredItems.filter((i) => !i.is_low && !i.is_completed);
  const completedItems = filteredItems.filter((i) => i.is_completed);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name) return;
    addRestockItem({
      space_id: targetSpaceId || spaces[0]?.id || '',
      name,
      category,
      quantity,
      is_low: true,
      is_completed: false,
    });
    setName('');
    setQuantity('1');
    setShowAddSheet(false);
  };

  return (
    <div className="space-y-5">
      {/* Top Header & Serene Actions */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-extrabold text-[#111315] tracking-tight">
            Restock & Pantry
          </h2>
          <p className="text-xs text-[#7E8695] mt-0.5">
            {lowStockItems.length > 0 ? `${lowStockItems.length} items needed` : 'All stocked up'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setSupermarketMode(!supermarketMode)}
            className={`p-2 rounded-full transition-all active:scale-95 ${
              supermarketMode
                ? 'bg-[#00BA88] text-white'
                : 'bg-white text-[#7E8695] border border-black/[0.03] hover:text-[#111315]'
            }`}
            title="Supermarket Aisle Mode"
          >
            <Sparkles className="w-4 h-4" />
          </button>

          {restockItems.length > 0 && (
            <button
              onClick={handleShareWhatsAppGroceries}
              className="p-2 rounded-full bg-[#E6F8F3] text-[#00BA88] hover:bg-[#d6f4ea] active:scale-95 transition-all"
              title="Share grocery list on WhatsApp"
            >
              <MessageCircle className="w-4 h-4" />
            </button>
          )}

          <button
            onClick={() => setShowAddSheet(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#181A1D] text-white text-xs font-bold shadow-soft active:scale-95 transition-transform"
          >
            <Plus className="w-3.5 h-3.5 stroke-[3]" />
            <span>Add</span>
          </button>
        </div>
      </div>

      {/* Horizontal Category Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
        <button
          onClick={() => setSelectedCategory('all')}
          className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
            selectedCategory === 'all'
              ? 'bg-[#181A1D] text-white shadow-sm'
              : 'bg-white text-[#7E8695] border border-black/[0.03] hover:text-[#111315]'
          }`}
        >
          All ({filteredItems.length})
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat.key}
            onClick={() => setSelectedCategory(cat.key)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
              selectedCategory === cat.key
                ? 'bg-[#181A1D] text-white shadow-sm'
                : 'bg-white text-[#7E8695] border border-black/[0.03] hover:text-[#111315]'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Needed This Trip */}
      {lowStockItems.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-extrabold text-[#FF3B69] uppercase tracking-wider">
              Needed This Trip ({lowStockItems.length})
            </span>
          </div>

          <div className="space-y-2">
            {lowStockItems.map((item) => (
              <div
                key={item.id}
                className={`rounded-[24px] bg-white border border-black/[0.03] shadow-card transition-all flex items-center justify-between gap-3 ${
                  supermarketMode ? 'p-4' : 'p-3.5'
                }`}
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <button
                    onClick={() => toggleRestockComplete(item.id)}
                    className="w-7 h-7 rounded-full border-2 border-[#00BA88] flex items-center justify-center shrink-0 active:scale-90 transition-transform"
                    title="Mark bought"
                  >
                    <Check className="w-4 h-4 text-transparent hover:text-[#00BA88]" />
                  </button>
                  <div className="min-w-0">
                    <h4 className={`font-extrabold text-[#111315] truncate ${supermarketMode ? 'text-base' : 'text-sm'}`}>
                      {item.name}
                    </h4>
                    <span className="text-[11px] text-[#7E8695] font-semibold uppercase">
                      {item.category} {item.quantity ? `· ${item.quantity}` : ''}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => toggleRestockLow(item.id)}
                    className="text-[11px] font-bold px-3 py-1.5 rounded-full bg-[#F4F6F8] text-[#111315]"
                  >
                    In Stock
                  </button>
                  <button
                    onClick={() => deleteRestockItem(item.id)}
                    className="p-1.5 rounded-full text-[#A3AAB8] hover:text-[#FF3B69]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pantry Items */}
      <div className="space-y-2">
        <div className="text-xs font-extrabold text-[#7E8695] uppercase tracking-wider px-1">
          Pantry & Home Items ({regularItems.length})
        </div>

        {regularItems.length === 0 && lowStockItems.length === 0 ? (
          <div className="text-center py-12 px-4 rounded-[32px] bg-white shadow-card border border-black/[0.02] text-[#7E8695] space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#E6F8F3] flex items-center justify-center text-[#00BA88] mx-auto">
              <ShoppingBag className="w-6 h-6 stroke-[2]" />
            </div>
            <div>
              <p className="text-sm font-extrabold text-[#111315]">Your restock list is empty</p>
              <p className="text-xs mt-1 text-[#7E8695] max-w-xs mx-auto">
                Add groceries, pantry staples, or household items to keep everything in sync before your next supermarket run.
              </p>
            </div>
            <button
              onClick={() => setShowAddSheet(true)}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-95 transition-transform shadow-soft"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
              <span>Add First Item</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {regularItems.map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-[22px] bg-white border border-black/[0.03] shadow-card flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    onClick={() => toggleRestockComplete(item.id)}
                    className="w-5 h-5 rounded-full border border-[#D1D5DB] flex items-center justify-center shrink-0"
                  >
                    <Check className="w-3 h-3 text-transparent hover:text-[#00BA88]" />
                  </button>
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-[#111315] truncate block">{item.name}</span>
                    <span className="text-[10px] text-[#7E8695] uppercase font-semibold">
                      {item.category} {item.quantity ? `· ${item.quantity}` : ''}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => toggleRestockLow(item.id)}
                    className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-[#FFF0F4] text-[#FF3B69]"
                  >
                    Need
                  </button>
                  <button
                    onClick={() => deleteRestockItem(item.id)}
                    className="p-1 text-[#A3AAB8] hover:text-[#FF3B69]"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Restocked Items */}
      {completedItems.length > 0 && (
        <div className="space-y-2 pt-2">
          <div className="text-xs font-extrabold text-[#7E8695] uppercase tracking-wider px-1">
            Restocked ({completedItems.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {completedItems.map((item) => (
              <div
                key={item.id}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white shadow-soft text-xs text-[#7E8695] border border-black/[0.03]"
              >
                <span className="line-through">{item.name}</span>
                <button
                  onClick={() => toggleRestockComplete(item.id)}
                  className="hover:text-[#111315]"
                  title="Move back to needed"
                >
                  <RotateCcw className="w-3 h-3 text-[#00BA88]" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ADD ITEM SHEET (Elevated z-[70] with bottom padding so button is 100% visible) */}
      {showAddSheet && (
        <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm flex flex-col justify-end p-4 pb-10">
          <div className="absolute inset-0" onClick={() => setShowAddSheet(false)} />

          <div className="relative bg-white rounded-[32px] p-6 max-w-md w-full mx-auto shadow-2xl space-y-4">
            <div className="w-12 h-1.5 rounded-full bg-[#EAECEF] mx-auto -mt-2 mb-2" />

            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#111315]">Add Restock Item</h3>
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
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Item Name</label>
                <input
                  type="text"
                  placeholder="e.g. Oat Milk Barista Blend"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as RestockCategory)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3 py-2.5 text-xs text-[#111315] focus:outline-none"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Quantity</label>
                  <input
                    type="text"
                    placeholder="e.g. 2 cartons"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3 py-2.5 text-xs text-[#111315] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98 transition-transform mt-2 shadow-lg"
              >
                Add to Restock
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
