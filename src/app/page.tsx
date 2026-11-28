'use client';

import React, { useState, useEffect } from 'react';
import { useSynk } from '@/lib/store';
import { Header } from '@/components/Header';
import { CommitmentTimeline } from '@/components/CommitmentTimeline';
import { RestockModule } from '@/components/RestockModule';
import { MealPlannerModule } from '@/components/MealPlannerModule';
import { WishlistFinancesModule } from '@/components/WishlistFinancesModule';
import { 
  Lock, 
  ShoppingBag, 
  Utensils, 
  PiggyBank, 
  HeartHandshake, 
  Sparkles, 
  Copy, 
  Check, 
  Clock, 
  MapPin, 
  Flame,
  ShieldCheck,
  Calendar
} from 'lucide-react';

type TabKey = 'commitments' | 'restock' | 'meals' | 'wishlist';

export default function Home() {
  const { activeSpace, activeSpaceId, commitments, restockItems, streakCount } = useSynk();
  const [activeTab, setActiveTab] = useState<TabKey>('commitments');
  const [copiedCode, setCopiedCode] = useState(false);

  const [now, setNow] = useState<number>(0);

  useEffect(() => {
    setNow(Date.now());
  }, []);

  // Find next locked commitment
  const nextLocked = [...commitments]
    .filter((c) => c.status === 'locked' && (now === 0 || new Date(c.start_time).getTime() > now))
    .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime())[0];

  const getCountdownLabel = (isoDate: string) => {
    const diffMs = new Date(isoDate).getTime() - now;
    const hours = Math.floor(diffMs / (1000 * 60 * 60));
    if (hours < 24) {
      return `in ${Math.max(hours, 1)} hour${hours > 1 ? 's' : ''}`;
    }
    const days = Math.floor(hours / 24);
    return `in ${days} day${days > 1 ? 's' : ''}`;
  };

  const handleCopyInviteCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const lowStockCount = restockItems.filter((i) => i.is_low && !i.is_completed).length;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <Header />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-6 space-y-6">
        {/* HERO PULSE BANNER */}
        <div className="relative rounded-3xl bg-gradient-to-br from-zinc-900 via-zinc-900/90 to-zinc-950 border border-zinc-800 p-6 overflow-hidden shadow-2xl">
          <div className="absolute -top-12 -right-12 w-48 h-48 bg-rose-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-12 -left-12 w-48 h-48 bg-violet-500/10 rounded-full blur-3xl pointer-events-none" />

          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 relative z-10">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-rose-500/10 text-rose-300 border border-rose-500/30 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Anti-Double Booking Shield
                </span>

                {activeSpace?.invite_code && (
                  <button
                    onClick={() => handleCopyInviteCode(activeSpace.invite_code!)}
                    className="text-xs px-2.5 py-0.5 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 flex items-center gap-1.5 transition-colors font-mono"
                    title="Click to copy invite code for your partner"
                  >
                    <span>Pair Code: {activeSpace.invite_code}</span>
                    {copiedCode ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3 text-zinc-400" />
                    )}
                  </button>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                {activeSpace
                  ? activeSpace.space_type === 'couple'
                    ? `Our Space · ${activeSpace.partner_name ? `With ${activeSpace.partner_name}` : activeSpace.name}`
                    : activeSpace.name
                  : 'Unified Life Radar'}
              </h1>

              <p className="text-xs sm:text-sm text-zinc-400 max-w-xl">
                {activeSpace?.space_type === 'couple'
                  ? 'Your shared commitments are locked. Accidental conflicts with outside plans will be intercepted immediately.'
                  : activeSpace?.space_type === 'personal'
                  ? 'Your personal focus, health, and solo priorities.'
                  : 'Collaborative group space with full clash prevention.'}
              </p>
            </div>

            {/* Next Date Spotlight */}
            {nextLocked ? (
              <div className="w-full md:w-auto bg-zinc-950/80 border border-zinc-800 rounded-2xl p-4 shadow-lg shrink-0">
                <div className="text-[11px] font-semibold text-rose-400 uppercase tracking-wider flex items-center gap-1.5 mb-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  Next Locked Commitment
                </div>
                <div className="text-sm font-bold text-zinc-100">{nextLocked.title}</div>
                <div className="flex items-center gap-3 mt-1.5 text-xs text-zinc-400">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-zinc-500" />
                    {getCountdownLabel(nextLocked.start_time)}
                  </span>
                  {nextLocked.location && (
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-zinc-500" />
                      {nextLocked.location}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="w-full md:w-auto bg-zinc-950/50 border border-dashed border-zinc-800 rounded-2xl p-4 text-xs text-zinc-500">
                <Calendar className="w-4 h-4 mb-1 text-zinc-600" />
                No upcoming locked commitments.
              </div>
            )}
          </div>
        </div>

        {/* NAVIGATION TABS (Strictly No Emojis, Sleek SVG Icons) */}
        <div className="flex items-center gap-2 border-b border-zinc-800 pb-2 overflow-x-auto scrollbar-none">
          <button
            onClick={() => setActiveTab('commitments')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
              activeTab === 'commitments'
                ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/25'
                : 'bg-zinc-900/60 text-zinc-400 hover:text-zinc-200 border border-zinc-800'
            }`}
          >
            <Lock className="w-4 h-4" />
            <span>Commitments & Dates</span>
          </button>

          <button
            onClick={() => setActiveTab('restock')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
              activeTab === 'restock'
                ? 'bg-emerald-500 text-zinc-950 shadow-lg shadow-emerald-500/25'
                : 'bg-zinc-900/60 text-zinc-400 hover:text-zinc-200 border border-zinc-800'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Restock & Pantry</span>
            {lowStockCount > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold ${
                activeTab === 'restock' ? 'bg-zinc-950 text-emerald-400' : 'bg-amber-500/20 text-amber-300'
              }`}>
                {lowStockCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('meals')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
              activeTab === 'meals'
                ? 'bg-amber-500 text-zinc-950 shadow-lg shadow-amber-500/25'
                : 'bg-zinc-900/60 text-zinc-400 hover:text-zinc-200 border border-zinc-800'
            }`}
          >
            <Utensils className="w-4 h-4" />
            <span>Meal Prep Board</span>
          </button>

          <button
            onClick={() => setActiveTab('wishlist')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
              activeTab === 'wishlist'
                ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/25'
                : 'bg-zinc-900/60 text-zinc-400 hover:text-zinc-200 border border-zinc-800'
            }`}
          >
            <PiggyBank className="w-4 h-4" />
            <span>Wishlist & Goals</span>
          </button>
        </div>

        {/* TAB CONTENTS */}
        <div className="pt-2">
          {activeTab === 'commitments' && <CommitmentTimeline />}
          {activeTab === 'restock' && <RestockModule />}
          {activeTab === 'meals' && <MealPlannerModule />}
          {activeTab === 'wishlist' && <WishlistFinancesModule />}
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-900 py-6 mt-12 text-center text-xs text-zinc-600">
        <p>Synk · Life operating system & anti-double-booking shield.</p>
        <p className="mt-1">PWA ready for iOS Safari and Android Chrome home screen.</p>
      </footer>
    </div>
  );
}
