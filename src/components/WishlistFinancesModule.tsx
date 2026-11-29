'use client';

import React, { useState, useEffect } from 'react';
import { useSynk } from '@/lib/store';
import { WishlistItem } from '@/types';
import { PiggyBank, Clock, Plus, CheckCircle2, ShieldCheck, ExternalLink } from 'lucide-react';

export function WishlistFinancesModule() {
  const { wishlistItems, activeSpaceId, spaces, addWishlistItem, contributeToWishlist } = useSynk();
  const [showAddSheet, setShowAddSheet] = useState(false);
  const [title, setTitle] = useState('');
  const [targetAmount, setTargetAmount] = useState('100');
  const [coolingHours, setCoolingHours] = useState('48');
  const [url, setUrl] = useState('');
  const [now, setNow] = useState<number>(0);

  useEffect(() => {
    setNow(Date.now());
  }, []);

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
    setShowAddSheet(false);
  };

  const getCoolingStatus = (item: WishlistItem) => {
    if (!item.cooling_until || !now) return null;
    const diff = new Date(item.cooling_until).getTime() - now;
    if (diff <= 0) {
      return { cooled: true, label: 'Cooldown Complete (Safe to Buy)' };
    }
    const hoursLeft = Math.ceil(diff / (1000 * 60 * 60));
    return { cooled: false, label: `${hoursLeft}h Impulse Cooldown` };
  };

  return (
    <div className="space-y-5">
      {/* Top Header & Serene Actions */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-extrabold text-[#111315] tracking-tight">
            Goals & Wishlist
          </h2>
          <p className="text-xs text-[#7E8695] mt-0.5">
            {filteredItems.length} tracked items
          </p>
        </div>

        <button
          onClick={() => setShowAddSheet(true)}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#181A1D] text-white text-xs font-bold shadow-soft active:scale-95 transition-transform"
        >
          <Plus className="w-3.5 h-3.5 stroke-[3]" />
          <span>Add Goal</span>
        </button>
      </div>

      {/* Wishlist Feed */}
      <div className="space-y-3">
        {filteredItems.length === 0 ? (
          <div className="text-center py-12 px-4 rounded-[32px] bg-white shadow-card border border-black/[0.02] text-[#7E8695] space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#E6F8F3] flex items-center justify-center text-[#00BA88] mx-auto">
              <PiggyBank className="w-6 h-6 stroke-[2]" />
            </div>
            <div>
              <p className="text-sm font-extrabold text-[#111315]">No goals or wishes saved yet</p>
              <p className="text-xs mt-1 text-[#7E8695] max-w-xs mx-auto">
                Add a shared getaway fund, home purchase, or personal wish with impulse cooldown timers.
              </p>
            </div>
            <button
              onClick={() => setShowAddSheet(true)}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-95 transition-transform shadow-soft"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
              <span>Add First Goal</span>
            </button>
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
                className="bg-white rounded-[28px] p-5 shadow-card border border-black/[0.03] space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-base font-extrabold text-[#111315] tracking-tight truncate flex items-center gap-1.5">
                      {item.title}
                      {item.url && (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#7E8695] hover:text-[#00BA88]"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </h3>
                    <div className="text-xs text-[#7E8695] mt-0.5">
                      <span className="font-bold text-[#111315]">${item.current_amount}</span> of ${item.target_amount}
                    </div>
                  </div>

                  {item.is_purchased ? (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#E6F8F3] text-[#00BA88] flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      Funded
                    </span>
                  ) : (
                    <span className="text-xs font-extrabold text-[#00BA88] font-mono">
                      {progress}%
                    </span>
                  )}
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

                {/* Cooling Status */}
                {cooling && (
                  <div
                    className={`p-2.5 rounded-2xl text-xs flex items-center gap-2 ${
                      cooling.cooled
                        ? 'bg-[#E6F8F3] text-[#00BA88]'
                        : 'bg-[#FEF3C7] text-[#D97706]'
                    }`}
                  >
                    {cooling.cooled ? (
                      <ShieldCheck className="w-4 h-4" />
                    ) : (
                      <Clock className="w-4 h-4" />
                    )}
                    <span className="text-[11px] font-bold">{cooling.label}</span>
                  </div>
                )}

                {/* Quick Contribute */}
                {!item.is_purchased && (
                  <div className="flex items-center gap-2 pt-1 border-t border-[#F4F6F8]">
                    <span className="text-[11px] font-semibold text-[#7E8695]">Add:</span>
                    <button
                      onClick={() => contributeToWishlist(item.id, 20)}
                      className="px-3 py-1.5 rounded-full bg-[#F4F6F8] text-[#111315] text-xs font-bold active:scale-95 transition-transform"
                    >
                      +$20
                    </button>
                    <button
                      onClick={() => contributeToWishlist(item.id, 50)}
                      className="px-3 py-1.5 rounded-full bg-[#F4F6F8] text-[#111315] text-xs font-bold active:scale-95 transition-transform"
                    >
                      +$50
                    </button>
                    <button
                      onClick={() => contributeToWishlist(item.id, item.target_amount - item.current_amount)}
                      className="px-3.5 py-1.5 rounded-full bg-[#181A1D] text-white text-xs font-bold ml-auto active:scale-95 transition-transform"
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

      {/* ADD GOAL SHEET (Elevated z-[70] with bottom padding so button is 100% visible) */}
      {showAddSheet && (
        <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm flex flex-col justify-end p-4 pb-10">
          <div className="absolute inset-0" onClick={() => setShowAddSheet(false)} />

          <div className="relative bg-white rounded-[32px] p-6 max-w-md w-full mx-auto shadow-2xl space-y-4">
            <div className="w-12 h-1.5 rounded-full bg-[#EAECEF] mx-auto -mt-2 mb-2" />

            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#111315]">Add Wish / Goal</h3>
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
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Name</label>
                <input
                  type="text"
                  placeholder="e.g. Weekend Cabin Rental"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Target Budget ($)</label>
                  <input
                    type="number"
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3 py-2.5 text-xs text-[#111315] focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Cooldown</label>
                  <select
                    value={coolingHours}
                    onChange={(e) => setCoolingHours(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3 py-2.5 text-xs text-[#111315] focus:outline-none"
                  >
                    <option value="0">No Cooldown</option>
                    <option value="24">24 Hours</option>
                    <option value="48">48 Hours</option>
                    <option value="72">72 Hours</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Product Link (Optional)</label>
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
    </div>
  );
}
