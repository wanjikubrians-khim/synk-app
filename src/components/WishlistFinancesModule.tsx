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
      return { cooled: true, label: 'Cooldown Complete (Safe)' };
    }
    const hoursLeft = Math.ceil(diff / (1000 * 60 * 60));
    return { cooled: false, label: `${hoursLeft}h Impulse Cooldown` };
  };

  return (
    <div className="space-y-4">
      {/* Action Row */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => setShowAddSheet(true)}
          className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-[#0a84ff] active:bg-[#0071e3] text-white text-xs font-bold shadow-sm transition-transform active:scale-98"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>New Goal or Wish</span>
        </button>
      </div>

      {/* Wishlist Feed */}
      <div className="space-y-2.5">
        {filteredItems.length === 0 ? (
          <div className="text-center py-14 px-4 rounded-3xl bg-[#121214] border border-[#262629] text-[#8e8e93]">
            <PiggyBank className="w-8 h-8 mx-auto mb-2 text-[#48484a]" />
            <p className="text-sm font-semibold text-white">No goals or wishes saved</p>
            <p className="text-xs mt-1 text-[#8e8e93]">Add a shared trip fund or personal wish.</p>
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
                className="bg-[#121214] border border-[#262629] rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-white tracking-tight truncate flex items-center gap-1.5">
                      {item.title}
                      {item.url && (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#8e8e93] hover:text-[#0a84ff]"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </h3>
                    <div className="text-xs text-[#8e8e93] mt-0.5">
                      <span className="font-bold text-white">${item.current_amount}</span> of ${item.target_amount}
                    </div>
                  </div>

                  {item.is_purchased ? (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#30d158]/15 text-[#30d158] border border-[#30d158]/30 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      Funded
                    </span>
                  ) : (
                    <span className="text-xs font-bold text-[#0a84ff] font-mono">
                      {progress}%
                    </span>
                  )}
                </div>

                {/* Progress Bar */}
                <div className="w-full h-1.5 rounded-full bg-[#2c2c2e] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      item.is_purchased ? 'bg-[#30d158]' : 'bg-[#0a84ff]'
                    }`}
                    style={{ width: `${progress}%` }}
                  />
                </div>

                {/* Cooling Status */}
                {cooling && (
                  <div
                    className={`p-2 rounded-xl text-xs flex items-center gap-2 ${
                      cooling.cooled
                        ? 'bg-[#30d158]/10 text-[#30d158]'
                        : 'bg-[#ff9500]/10 text-[#ff9500]'
                    }`}
                  >
                    {cooling.cooled ? (
                      <ShieldCheck className="w-3.5 h-3.5" />
                    ) : (
                      <Clock className="w-3.5 h-3.5" />
                    )}
                    <span className="text-[11px] font-medium">{cooling.label}</span>
                  </div>
                )}

                {/* Quick Contribute */}
                {!item.is_purchased && (
                  <div className="flex items-center gap-1.5 pt-1 border-t border-[#262629]">
                    <span className="text-[11px] text-[#8e8e93]">Add:</span>
                    <button
                      onClick={() => contributeToWishlist(item.id, 20)}
                      className="px-2.5 py-1 rounded-lg bg-[#1c1c1e] text-white text-xs font-semibold active:bg-[#2c2c2e]"
                    >
                      +$20
                    </button>
                    <button
                      onClick={() => contributeToWishlist(item.id, 50)}
                      className="px-2.5 py-1 rounded-lg bg-[#1c1c1e] text-white text-xs font-semibold active:bg-[#2c2c2e]"
                    >
                      +$50
                    </button>
                    <button
                      onClick={() => contributeToWishlist(item.id, item.target_amount - item.current_amount)}
                      className="px-2.5 py-1 rounded-lg bg-[#0a84ff]/15 text-[#0a84ff] text-xs font-semibold ml-auto active:bg-[#0a84ff]/25"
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

      {/* ADD GOAL SHEET */}
      {showAddSheet && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex flex-col justify-end">
          <div className="absolute inset-0" onClick={() => setShowAddSheet(false)} />

          <div className="relative bg-[#1c1c1e] border-t border-[#2c2c2e] rounded-t-3xl p-5 pb-safe max-w-md w-full mx-auto shadow-2xl space-y-4">
            <div className="w-10 h-1 rounded-full bg-[#3a3a3c] mx-auto -mt-1 mb-2" />

            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white tracking-tight">Add Wish / Goal</h3>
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
                <label className="block text-[11px] font-semibold text-[#8e8e93] mb-1">Name</label>
                <input
                  type="text"
                  placeholder="e.g. Weekend Cabin Rental"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-[#2c2c2e] border border-[#3a3a3c] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#8e8e93] focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#8e8e93] mb-1">Target Budget ($)</label>
                  <input
                    type="number"
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(e.target.value)}
                    className="w-full bg-[#2c2c2e] border border-[#3a3a3c] rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#8e8e93] mb-1">Cooldown</label>
                  <select
                    value={coolingHours}
                    onChange={(e) => setCoolingHours(e.target.value)}
                    className="w-full bg-[#2c2c2e] border border-[#3a3a3c] rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none"
                  >
                    <option value="0">No Cooldown</option>
                    <option value="24">24 Hours</option>
                    <option value="48">48 Hours</option>
                    <option value="72">72 Hours</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8e8e93] mb-1">Product Link (Optional)</label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  className="w-full bg-[#2c2c2e] border border-[#3a3a3c] rounded-xl px-3.5 py-2 text-xs text-white placeholder-[#8e8e93] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#0a84ff] text-white text-xs font-bold active:scale-98 transition-transform mt-2"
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
