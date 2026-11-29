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
  Sparkles
} from 'lucide-react';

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
    spaces, 
    toggleRestockLow, 
    toggleRestockComplete, 
    deleteRestockItem, 
    addRestockItem 
  } = useSynk();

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
    <div className="space-y-4">
      {/* Action Row */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => setShowAddSheet(true)}
          className="flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-[#30d158] active:bg-[#28b84c] text-black text-xs font-bold shadow-sm transition-transform active:scale-98"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>Add Restock Item</span>
        </button>

        <button
          onClick={() => setSupermarketMode(!supermarketMode)}
          className={`flex items-center gap-1.5 py-3 px-4 rounded-2xl text-xs font-semibold border transition-all active:scale-98 ${
            supermarketMode
              ? 'bg-[#30d158] text-black border-[#30d158]'
              : 'bg-[#1c1c1e] text-[#d1d1d6] border-[#2c2c2e]'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Aisle Mode</span>
        </button>
      </div>

      {/* Horizontal Category Chips (Instagram Stories Style) */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
        <button
          onClick={() => setSelectedCategory('all')}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
            selectedCategory === 'all'
              ? 'bg-white text-black'
              : 'bg-[#1c1c1e] text-[#8e8e93] active:text-white'
          }`}
        >
          All ({filteredItems.length})
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat.key}
            onClick={() => setSelectedCategory(cat.key)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
              selectedCategory === cat.key
                ? 'bg-white text-black'
                : 'bg-[#1c1c1e] text-[#8e8e93] active:text-white'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Needs Restock Section */}
      {lowStockItems.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-bold text-[#ff9500] uppercase tracking-wider px-1">
            Needed This Trip ({lowStockItems.length})
          </div>
          <div className="space-y-2">
            {lowStockItems.map((item) => (
              <div
                key={item.id}
                className={`rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                  supermarketMode
                    ? 'p-4 bg-[#1c1c1e] border-[#ff9500]/40'
                    : 'p-3.5 bg-[#121214] border-[#262629]'
                }`}
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <button
                    onClick={() => toggleRestockComplete(item.id)}
                    className="w-7 h-7 rounded-full border-2 border-[#ff9500] flex items-center justify-center shrink-0 active:scale-90 transition-transform"
                    title="Mark bought"
                  >
                    <Check className="w-4 h-4 text-transparent hover:text-[#ff9500]" />
                  </button>
                  <div className="min-w-0">
                    <h4 className={`font-bold text-white truncate ${supermarketMode ? 'text-base' : 'text-sm'}`}>
                      {item.name}
                    </h4>
                    <span className="text-[10px] text-[#8e8e93] font-mono uppercase">
                      {item.category} {item.quantity ? `· ${item.quantity}` : ''}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => toggleRestockLow(item.id)}
                    className="text-[10px] font-semibold px-2 py-1 rounded-lg bg-[#2c2c2e] text-[#d1d1d6]"
                  >
                    In Stock
                  </button>
                  <button
                    onClick={() => deleteRestockItem(item.id)}
                    className="p-1 rounded text-[#8e8e93] hover:text-[#ff453a]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Standard Pantry Items */}
      <div className="space-y-2">
        <div className="text-[11px] font-bold text-[#8e8e93] uppercase tracking-wider px-1">
          Pantry & Home Items ({regularItems.length})
        </div>
        {regularItems.length === 0 && lowStockItems.length === 0 ? (
          <div className="text-center py-10 rounded-2xl bg-[#121214] border border-[#262629] text-[#8e8e93] text-xs">
            No items tracked. Tap 'Add Restock Item' to add essentials.
          </div>
        ) : (
          <div className="space-y-1.5">
            {regularItems.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-2xl bg-[#121214] border border-[#262629] flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    onClick={() => toggleRestockComplete(item.id)}
                    className="w-5 h-5 rounded-full border border-[#48484a] flex items-center justify-center shrink-0"
                  >
                    <Check className="w-3 h-3 text-transparent hover:text-white" />
                  </button>
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-white truncate block">{item.name}</span>
                    <span className="text-[10px] text-[#8e8e93] font-mono uppercase">
                      {item.category} {item.quantity ? `· ${item.quantity}` : ''}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => toggleRestockLow(item.id)}
                    className="text-[10px] font-semibold px-2 py-1 rounded-lg bg-[#ff9500]/15 text-[#ff9500]"
                  >
                    Need
                  </button>
                  <button
                    onClick={() => deleteRestockItem(item.id)}
                    className="p-1 rounded text-[#8e8e93] hover:text-[#ff453a]"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recently Restocked */}
      {completedItems.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-[#262629]">
          <div className="text-[11px] font-bold text-[#8e8e93] uppercase tracking-wider px-1">
            Restocked ({completedItems.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {completedItems.map((item) => (
              <div
                key={item.id}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1c1c1e] text-[11px] text-[#8e8e93]"
              >
                <span className="line-through">{item.name}</span>
                <button
                  onClick={() => toggleRestockComplete(item.id)}
                  className="hover:text-white"
                  title="Move back to needed"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ADD ITEM SHEET */}
      {showAddSheet && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex flex-col justify-end">
          <div className="absolute inset-0" onClick={() => setShowAddSheet(false)} />

          <div className="relative bg-[#1c1c1e] border-t border-[#2c2c2e] rounded-t-3xl p-5 pb-safe max-w-md w-full mx-auto shadow-2xl space-y-4">
            <div className="w-10 h-1 rounded-full bg-[#3a3a3c] mx-auto -mt-1 mb-2" />

            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white tracking-tight">Add Restock Item</h3>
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
                <label className="block text-[11px] font-semibold text-[#8e8e93] mb-1">Item Name</label>
                <input
                  type="text"
                  placeholder="e.g. Oat Milk Barista Blend"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#2c2c2e] border border-[#3a3a3c] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#8e8e93] focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#8e8e93] mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as RestockCategory)}
                    className="w-full bg-[#2c2c2e] border border-[#3a3a3c] rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#8e8e93] mb-1">Quantity</label>
                  <input
                    type="text"
                    placeholder="e.g. 2 cartons"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full bg-[#2c2c2e] border border-[#3a3a3c] rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#30d158] text-black text-xs font-bold active:scale-98 transition-transform mt-2"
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
