'use client';

import React, { useState, useEffect } from 'react';
import { useSynk } from '@/lib/store';
import { WishlistItem } from '@/types';
import { PiggyBank, Clock, Plus, CheckCircle2, ShieldCheck, DollarSign, ExternalLink } from 'lucide-react';

export function WishlistFinancesModule() {
  const { wishlistItems, activeSpaceId, spaces, addWishlistItem, contributeToWishlist } = useSynk();
  const [showAddModal, setShowAddModal] = useState(false);
  const [title, setTitle] = useState('');
  const [targetAmount, setTargetAmount] = useState('100');
  const [coolingHours, setCoolingHours] = useState('48');
  const [url, setUrl] = useState('');

  const filteredItems = wishlistItems.filter((w) => {
    if (activeSpaceId === 'all') return true;
    return w.space_id === activeSpaceId;
  });

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title) return;

    const hours = parseInt(coolingHours, 10) || 0;
    const coolingUntil = hours > 0 
      ? new Date(Date.now() + hours * 60 * 60 * 1000).toISOString() 
      : undefined;

    addWishlistItem({
      space_id: activeSpaceId !== 'all' ? activeSpaceId : spaces[0]?.id || '',
      title,
      target_amount: parseFloat(targetAmount) || 0,
      current_amount: 0,
      cooling_hours: hours,
      cooling_until: coolingUntil,
      url,
      is_purchased: false,
    });

    setTitle('');
    setTargetAmount('100');
    setUrl('');
    setShowAddModal(false);
  };

  const [now, setNow] = useState<number>(0);

  useEffect(() => {
    setNow(Date.now());
  }, []);

  const getCoolingStatus = (item: WishlistItem) => {
    if (!item.cooling_until) return null;
    const diff = new Date(item.cooling_until).getTime() - (now || Date.now());
    if (diff <= 0) {
      return { cooled: true, label: 'Cooldown Complete (Safe to Buy)' };
    }
    const hoursLeft = Math.ceil(diff / (1000 * 60 * 60));
    return { cooled: false, label: `${hoursLeft}h Impulse Cooldown Remaining` };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-zinc-900/60 border border-zinc-800 p-4 rounded-2xl">
        <div>
          <h2 className="text-lg font-bold text-zinc-100 flex items-center gap-2">
            <PiggyBank className="w-5 h-5 text-indigo-400" />
            Wishlist & Savings Goals
          </h2>
          <p className="text-xs text-zinc-400">
            Pool funds for date getaways and curb impulse buys with cooldown timers.
          </p>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-lg shadow-indigo-600/20 transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>New Goal / Wish</span>
        </button>
      </div>

      {/* Wishlist Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredItems.length === 0 ? (
          <div className="col-span-full text-center py-12 rounded-2xl border border-dashed border-zinc-800 text-zinc-500 text-xs">
            No items in this space. Add shared trip pots or personal wishlist goals.
          </div>
        ) : (
          filteredItems.map((item) => {
            const cooling = getCoolingStatus(item);
            const progress = item.target_amount > 0 
              ? Math.min(Math.round((item.current_amount / item.target_amount) * 100), 100) 
              : 100;

            return (
              <div
                key={item.id}
                className="p-4 rounded-2xl border border-zinc-800 bg-zinc-900/80 hover:border-zinc-700 transition-all space-y-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-zinc-100 flex items-center gap-2">
                      {item.title}
                      {item.url && (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-zinc-500 hover:text-indigo-400 transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </h3>

                    <div className="text-xs text-zinc-400 mt-1">
                      <span className="font-semibold text-zinc-200">
                        ${item.current_amount}
                      </span>
                      {' of '}
                      <span>${item.target_amount}</span>
                    </div>
                  </div>

                  {item.is_purchased ? (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      Funded
                    </span>
                  ) : (
                    <span className="text-xs font-bold text-indigo-400 font-mono">
                      {progress}%
                    </span>
                  )}
                </div>

                {/* Progress Bar */}
                <div className="w-full h-2 rounded-full bg-zinc-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 ${
                      item.is_purchased ? 'bg-emerald-500' : 'bg-indigo-500'
                    }`}
                    style={{ width: `${progress}%` }}
                  />
                </div>

                {/* Cooling Timer Badge */}
                {cooling && (
                  <div
                    className={`p-2 rounded-xl text-xs flex items-center gap-2 ${
                      cooling.cooled
                        ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-300'
                        : 'bg-amber-500/10 border border-amber-500/30 text-amber-300'
                    }`}
                  >
                    {cooling.cooled ? (
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Clock className="w-4 h-4 text-amber-400 animate-pulse" />
                    )}
                    <span>{cooling.label}</span>
                  </div>
                )}

                {/* Action buttons */}
                {!item.is_purchased && (
                  <div className="flex items-center gap-2 pt-1 border-t border-zinc-800">
                    <span className="text-xs text-zinc-500">Quick Contribute:</span>
                    <button
                      onClick={() => contributeToWishlist(item.id, 20)}
                      className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium transition-colors"
                    >
                      +$20
                    </button>
                    <button
                      onClick={() => contributeToWishlist(item.id, 50)}
                      className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium transition-colors"
                    >
                      +$50
                    </button>
                    <button
                      onClick={() => contributeToWishlist(item.id, item.target_amount - item.current_amount)}
                      className="px-2.5 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 text-xs font-medium ml-auto transition-colors"
                    >
                      Fund Remaining
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* ADD GOAL MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-md w-full p-6 shadow-2xl text-zinc-100">
            <h3 className="text-lg font-bold mb-1 flex items-center gap-2">
              <PiggyBank className="w-5 h-5 text-indigo-400" />
              Add Savings Goal or Wish
            </h3>
            <p className="text-xs text-zinc-400 mb-4">
              Set a target budget and an optional cooling period.
            </p>

            <form onSubmit={handleAddSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  Item or Goal Name
                </label>
                <input
                  type="text"
                  placeholder="e.g., Weekend Getaway Airbnb"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    Target Budget ($)
                  </label>
                  <input
                    type="number"
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(e.target.value)}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    Cooldown (Hours)
                  </label>
                  <select
                    value={coolingHours}
                    onChange={(e) => setCoolingHours(e.target.value)}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="0">No Cooldown (Direct)</option>
                    <option value="24">24 Hours</option>
                    <option value="48">48 Hours (Recommended)</option>
                    <option value="72">72 Hours</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  Product Link (Optional)
                </label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
                >
                  Save Goal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
