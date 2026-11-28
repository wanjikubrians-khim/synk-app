'use client';

import React, { useState } from 'react';
import { useSynk } from '@/lib/store';
import { RestockItem, RestockCategory } from '@/types';
import { 
  ShoppingBag, 
  AlertCircle, 
  CheckCircle2, 
  Plus, 
  Trash2, 
  Sparkles,
  Check,
  RotateCcw
} from 'lucide-react';

const CATEGORIES: { key: RestockCategory; label: string }[] = [
  { key: 'produce', label: 'Produce' },
  { key: 'fridge', label: 'Fridge & Dairy' },
  { key: 'pantry', label: 'Pantry' },
  { key: 'household', label: 'Household' },
  { key: 'snacks', label: 'Snacks' },
  { key: 'personal', label: 'Personal & Care' },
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
  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<RestockCategory>('produce');
  const [quantity, setQuantity] = useState('1');
  const [targetSpaceId, setTargetSpaceId] = useState(activeSpaceId !== 'all' ? activeSpaceId : spaces[0]?.id || '');

  // Filter items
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
      is_low: true, // newly added restock items start as low
      is_completed: false,
    });
    setName('');
    setQuantity('1');
    setShowAddModal(false);
  };

  return (
    <div className="space-y-6">
      {/* Top Controls */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-zinc-900/60 border border-zinc-800 p-4 rounded-2xl">
        <div>
          <h2 className="text-lg font-bold text-zinc-100 flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-emerald-500" />
            Restock & Supermarket Sync
          </h2>
          <p className="text-xs text-zinc-400">
            Never walk down grocery aisles guessing what is missing at home.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Supermarket Mode Toggle */}
          <button
            onClick={() => setSupermarketMode(!supermarketMode)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
              supermarketMode
                ? 'bg-emerald-500 text-zinc-950 border-emerald-400 shadow-lg shadow-emerald-500/20'
                : 'bg-zinc-800 text-zinc-300 border-zinc-700 hover:bg-zinc-700'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Supermarket Mode {supermarketMode ? 'ON' : 'OFF'}</span>
          </button>

          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-lg shadow-emerald-600/20 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Add Item</span>
          </button>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
        <button
          onClick={() => setSelectedCategory('all')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
            selectedCategory === 'all'
              ? 'bg-zinc-100 text-zinc-950 font-semibold'
              : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-200'
          }`}
        >
          All Items ({filteredItems.length})
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat.key}
            onClick={() => setSelectedCategory(cat.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              selectedCategory === cat.key
                ? 'bg-zinc-100 text-zinc-950 font-semibold'
                : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Low Stock / Urgent Section */}
      {lowStockItems.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-400 uppercase tracking-wider">
            <AlertCircle className="w-4 h-4" />
            <span>Running Low / Need This Trip ({lowStockItems.length})</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {lowStockItems.map((item) => (
              <div
                key={item.id}
                className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-all ${
                  supermarketMode
                    ? 'bg-zinc-900 border-amber-500/50 py-4 px-4 shadow-md'
                    : 'bg-zinc-900/80 border-amber-500/30'
                }`}
              >
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => toggleRestockComplete(item.id)}
                    className="w-6 h-6 rounded-lg border border-zinc-600 hover:border-emerald-400 flex items-center justify-center transition-colors"
                    title="Mark bought"
                  >
                    <Check className="w-4 h-4 text-transparent hover:text-emerald-400" />
                  </button>
                  <div>
                    <h4 className={`font-semibold text-zinc-100 ${supermarketMode ? 'text-base' : 'text-sm'}`}>
                      {item.name}
                    </h4>
                    <span className="text-[11px] text-zinc-400 uppercase font-mono">
                      {item.category} {item.quantity ? `· ${item.quantity}` : ''}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => toggleRestockLow(item.id)}
                    className="text-[11px] px-2 py-1 rounded bg-zinc-800 text-zinc-400 hover:text-zinc-200"
                  >
                    In Stock
                  </button>
                  <button
                    onClick={() => deleteRestockItem(item.id)}
                    className="p-1 rounded text-zinc-500 hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Regular Restock Items */}
      <div className="space-y-2">
        <div className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
          Standard Pantry Items ({regularItems.length})
        </div>
        {regularItems.length === 0 && lowStockItems.length === 0 ? (
          <div className="text-center py-8 rounded-xl border border-dashed border-zinc-800 text-zinc-500 text-xs">
            No items in this category. Add pantry staples above.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {regularItems.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-xl border border-zinc-800 bg-zinc-900/40 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => toggleRestockComplete(item.id)}
                    className="w-5 h-5 rounded border border-zinc-700 hover:border-emerald-400 flex items-center justify-center transition-colors"
                  >
                    <Check className="w-3.5 h-3.5 text-transparent hover:text-emerald-400" />
                  </button>
                  <div>
                    <h4 className="text-sm font-medium text-zinc-200">{item.name}</h4>
                    <span className="text-[11px] text-zinc-500 uppercase font-mono">
                      {item.category} {item.quantity ? `· ${item.quantity}` : ''}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => toggleRestockLow(item.id)}
                    className="text-[11px] px-2 py-1 rounded bg-amber-500/10 text-amber-400 hover:bg-amber-500/20"
                  >
                    Mark Low
                  </button>
                  <button
                    onClick={() => deleteRestockItem(item.id)}
                    className="p-1 rounded text-zinc-600 hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recently Checked Off / Restocked */}
      {completedItems.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-zinc-800/80">
          <div className="flex items-center gap-2 text-xs font-bold text-zinc-500 uppercase tracking-wider">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <span>Restocked & In Pantry ({completedItems.length})</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {completedItems.map((item) => (
              <div
                key={item.id}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-zinc-400"
              >
                <span className="line-through">{item.name}</span>
                <button
                  onClick={() => toggleRestockComplete(item.id)}
                  className="text-zinc-500 hover:text-zinc-200"
                  title="Move back to needed list"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ADD ITEM MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-md w-full p-6 shadow-2xl text-zinc-100">
            <h3 className="text-lg font-bold mb-1 flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-emerald-500" />
              Add Restock Item
            </h3>
            <p className="text-xs text-zinc-400 mb-4">
              Keep grocery tracking synchronized in real time.
            </p>

            <form onSubmit={handleAddSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  Item Name
                </label>
                <input
                  type="text"
                  placeholder="e.g., Cold Brew Concentrate"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as RestockCategory)}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    Quantity
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., 2 bottles"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  Target Space
                </label>
                <select
                  value={targetSpaceId}
                  onChange={(e) => setTargetSpaceId(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {spaces.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.space_type})
                    </option>
                  ))}
                </select>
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
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
                >
                  Save Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
