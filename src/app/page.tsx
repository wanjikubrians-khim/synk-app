'use client';

import React, { useState, useEffect } from 'react';
import { useSynk } from '@/lib/store';
import { TopBar } from '@/components/TopBar';
import { BottomTabBar, MobileTab } from '@/components/BottomTabBar';
import { CommitmentTimeline } from '@/components/CommitmentTimeline';
import { RestockModule } from '@/components/RestockModule';
import { MealPlannerModule } from '@/components/MealPlannerModule';
import { WishlistFinancesModule } from '@/components/WishlistFinancesModule';
import { 
  Lock, 
  Clock, 
  MapPin, 
  ShieldCheck, 
  Copy, 
  Check, 
  ExternalLink,
  Search,
  Calendar,
  ShoppingBag,
  Utensils,
  PiggyBank,
  Sparkles
} from 'lucide-react';
import Link from 'next/link';

export default function Home() {
  const { activeSpace, commitments, restockItems, currentUser } = useSynk();
  const [activeTab, setActiveTab] = useState<MobileTab>('dates');
  const [copiedCode, setCopiedCode] = useState(false);
  const [now, setNow] = useState<number>(0);

  useEffect(() => {
    setNow(Date.now());
  }, []);

  const nextLocked = [...commitments]
    .filter((c) => c.status === 'locked' && (now === 0 || new Date(c.start_time).getTime() > now))
    .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime())[0];

  const getCountdownLabel = (isoDate: string) => {
    if (!now) return 'upcoming';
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
    <div className="min-h-screen bg-[#F4F6F8] text-[#111315] flex flex-col font-sans selection:bg-[#00BA88]/20">
      {/* Top Greeting Bar from Reference Photo */}
      <TopBar />

      {/* Main Container */}
      <main className="flex-1 max-w-md w-full mx-auto px-5 pt-1 pb-28 space-y-4">
        {/* Soft Search Pill from reference image */}
        <div className="relative">
          <input
            type="text"
            placeholder="Search commitments, groceries, meals..."
            className="w-full bg-white rounded-full py-3 pl-11 pr-4 text-xs text-[#111315] placeholder-[#A3AAB8] shadow-card border border-black/[0.03] focus:outline-none"
          />
          <Search className="w-4 h-4 text-[#A3AAB8] absolute left-4 top-1/2 -translate-y-1/2" />
        </div>

        {/* 6 Category Squircles (Reference image 3x2 grid) */}
        <div className="grid grid-cols-3 gap-2.5">
          <button
            onClick={() => setActiveTab('dates')}
            className={`p-3 rounded-[24px] bg-white border border-black/[0.03] shadow-card flex flex-col items-center justify-center text-center transition-all active:scale-95 ${
              activeTab === 'dates' ? 'ring-2 ring-[#00BA88]' : ''
            }`}
          >
            <div className="w-10 h-10 rounded-2xl bg-[#FFF0F4] text-[#FF3B69] flex items-center justify-center mb-1.5 shadow-sm">
              <Calendar className="w-5 h-5 stroke-[2.2]" />
            </div>
            <span className="text-[11px] font-bold text-[#111315]">Dates</span>
          </button>

          <button
            onClick={() => setActiveTab('restock')}
            className={`relative p-3 rounded-[24px] bg-white border border-black/[0.03] shadow-card flex flex-col items-center justify-center text-center transition-all active:scale-95 ${
              activeTab === 'restock' ? 'ring-2 ring-[#00BA88]' : ''
            }`}
          >
            <div className="w-10 h-10 rounded-2xl bg-[#E6F8F3] text-[#00BA88] flex items-center justify-center mb-1.5 shadow-sm">
              <ShoppingBag className="w-5 h-5 stroke-[2.2]" />
            </div>
            <span className="text-[11px] font-bold text-[#111315]">Restock</span>
            {lowStockCount > 0 && (
              <span className="absolute top-2 right-2 w-4 h-4 rounded-full bg-[#FF3B69] text-white text-[9px] font-bold flex items-center justify-center">
                {lowStockCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('meals')}
            className={`p-3 rounded-[24px] bg-white border border-black/[0.03] shadow-card flex flex-col items-center justify-center text-center transition-all active:scale-95 ${
              activeTab === 'meals' ? 'ring-2 ring-[#00BA88]' : ''
            }`}
          >
            <div className="w-10 h-10 rounded-2xl bg-[#FEF3C7] text-[#D97706] flex items-center justify-center mb-1.5 shadow-sm">
              <Utensils className="w-5 h-5 stroke-[2.2]" />
            </div>
            <span className="text-[11px] font-bold text-[#111315]">Meals</span>
          </button>

          <button
            onClick={() => setActiveTab('wishlist')}
            className={`p-3 rounded-[24px] bg-white border border-black/[0.03] shadow-card flex flex-col items-center justify-center text-center transition-all active:scale-95 ${
              activeTab === 'wishlist' ? 'ring-2 ring-[#00BA88]' : ''
            }`}
          >
            <div className="w-10 h-10 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mb-1.5 shadow-sm">
              <PiggyBank className="w-5 h-5 stroke-[2.2]" />
            </div>
            <span className="text-[11px] font-bold text-[#111315]">Wishlist</span>
          </button>

          <button
            onClick={() => setActiveTab('availability')}
            className={`p-3 rounded-[24px] bg-white border border-black/[0.03] shadow-card flex flex-col items-center justify-center text-center transition-all active:scale-95 ${
              activeTab === 'availability' ? 'ring-2 ring-[#00BA88]' : ''
            }`}
          >
            <div className="w-10 h-10 rounded-2xl bg-[#F5F3FF] text-[#7C3AED] flex items-center justify-center mb-1.5 shadow-sm">
              <ShieldCheck className="w-5 h-5 stroke-[2.2]" />
            </div>
            <span className="text-[11px] font-bold text-[#111315]">Shield</span>
          </button>

          {/* Quick Partner Pair Code Squircle */}
          <div
            onClick={() => activeSpace?.invite_code && handleCopyInviteCode(activeSpace.invite_code)}
            className="p-3 rounded-[24px] bg-white border border-black/[0.03] shadow-card flex flex-col items-center justify-center text-center cursor-pointer active:scale-95 transition-all"
          >
            <div className="w-10 h-10 rounded-2xl bg-[#F4F6F8] text-[#111315] flex items-center justify-center mb-1.5 shadow-sm font-mono text-xs font-bold">
              {copiedCode ? <Check className="w-4 h-4 text-[#00BA88]" /> : <Copy className="w-4 h-4 text-[#7E8695]" />}
            </div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#7E8695]">
              {copiedCode ? 'Copied!' : activeSpace?.invite_code || 'Pair'}
            </span>
          </div>
        </div>

        {/* HERO DATE SPOTLIGHT (If Next Locked Date Exists) */}
        {nextLocked && (
          <div className="bg-white rounded-[28px] p-4 shadow-card border border-black/[0.03] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#E6F8F3] text-[#00BA88] flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#00BA88] block">
                  Next Locked Date
                </span>
                <h3 className="text-sm font-extrabold text-[#111315] truncate max-w-[180px]">
                  {nextLocked.title}
                </h3>
              </div>
            </div>

            <div className="text-right shrink-0">
              <span className="text-xs font-extrabold text-[#111315] block">
                {getCountdownLabel(nextLocked.start_time)}
              </span>
              <span className="text-[10px] text-[#7E8695]">
                {nextLocked.location || 'Confirmed'}
              </span>
            </div>
          </div>
        )}

        {/* ACTIVE SCREEN CONTENT */}
        {activeTab === 'dates' && <CommitmentTimeline />}
        {activeTab === 'restock' && <RestockModule />}
        {activeTab === 'meals' && <MealPlannerModule />}
        {activeTab === 'wishlist' && <WishlistFinancesModule />}

        {/* AVAILABILITY / PRIVACY SHIELD TAB */}
        {activeTab === 'availability' && (
          <div className="space-y-4">
            <div className="bg-white rounded-[28px] p-6 shadow-card border border-black/[0.03] space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#E6F8F3] flex items-center justify-center text-[#00BA88]">
                  <ShieldCheck className="w-6 h-6 stroke-[2.5]" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-[#111315] tracking-tight">
                    Privacy Availability Shield
                  </h2>
                  <p className="text-xs text-[#7E8695]">
                    Outside parties only see when you are Busy
                  </p>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-[#7E8695] bg-[#F9FAFB] p-3.5 rounded-2xl">
                When anyone accesses your booking link, all your locked date nights, workouts, and plans appear simply as <span className="font-bold text-[#111315]">[BUSY · COMMITTED SLOT]</span>. Private notes, event titles, and partner plans remain completely confidential.
              </p>

              <div className="pt-1">
                <Link
                  href={`/book/${currentUser.username}`}
                  className="w-full py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg active:scale-98 transition-transform"
                >
                  <ExternalLink className="w-4 h-4 text-[#00BA88]" />
                  <span>Preview What Others See</span>
                </Link>
              </div>
            </div>

            <div className="bg-white rounded-[28px] p-5 shadow-card border border-black/[0.03] space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#7E8695]">
                Your Protected Booking URL
              </h3>
              <div className="flex items-center gap-2 bg-[#F4F6F8] p-3 rounded-2xl text-xs font-mono text-[#111315] break-all">
                <span>/book/{currentUser.username}</span>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Floating Dark Island Dock Navigation */}
      <BottomTabBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        restockBadgeCount={lowStockCount}
      />
    </div>
  );
}
