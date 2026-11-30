'use client';

import React, { useState } from 'react';
import { useSynk } from '@/lib/store';
import { TopBar } from '@/components/TopBar';
import { BottomTabBar, MobileTab } from '@/components/BottomTabBar';
import { CommitmentTimeline } from '@/components/CommitmentTimeline';
import { RestockModule } from '@/components/RestockModule';
import { MealPlannerModule } from '@/components/MealPlannerModule';
import { WishlistFinancesModule } from '@/components/WishlistFinancesModule';
import { AuthScreen } from '@/components/AuthScreen';
import { ShieldCheck, ExternalLink, Shield, AlertCircle, X } from 'lucide-react';
import Link from 'next/link';

export default function Home() {
  const {
    restockItems,
    currentUser,
    isAuthenticated,
    isAuthReady,
    needsOnboarding,
    hasHadAccount,
    isDemoMode,
    lastSyncError,
    clearLastSyncError,
  } = useSynk();
  const [activeTab, setActiveTab] = useState<MobileTab>('dates');

  // Loading / hydration screen
  if (!isAuthReady) {
    return (
      <div className="min-h-screen bg-[#F4F6F8] flex items-center justify-center font-sans">
        <div className="w-14 h-14 rounded-3xl bg-[#181A1D] flex items-center justify-center text-[#00BA88] shadow-card ring-4 ring-white animate-pulse">
          <Shield className="w-7 h-7 stroke-[2.2]" />
        </div>
      </div>
    );
  }

  // Not signed in: gate with AuthScreen
  // If first time visiting -> Sign Up
  // If returning user who signed out or was inactive -> Sign In
  // Signed out, or signed in but profile not set up yet
  if (!isAuthenticated || needsOnboarding) {
    return (
      <AuthScreen
        initialMode={hasHadAccount ? 'signin' : 'signup'}
        startAtOnboarding={isAuthenticated && needsOnboarding}
      />
    );
  }

  const lowStockCount = restockItems.filter((i) => i.is_low && !i.is_completed).length;

  return (
    <div className="min-h-screen bg-[#F4F6F8] text-[#111315] flex flex-col font-sans selection:bg-[#00BA88]/20">
      {isDemoMode && (
        <div className="bg-[#FFF7E6] text-[#B26A00] text-[11px] font-bold text-center py-1.5 px-4">
          Demo mode: Supabase is not configured, data stays on this device only.
        </div>
      )}

      {/* Top Header */}
      <TopBar />

      {lastSyncError && (
        <div className="max-w-md w-full mx-auto px-5 pt-2">
          <div className="bg-[#FFF0F0] border border-[#FFD0D0] text-[#D32F2F] px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-xs shadow-sm">
            <div className="flex items-center gap-2 min-w-0 pr-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-[#D32F2F]" />
              <span className="truncate">{lastSyncError}</span>
            </div>
            <button
              onClick={clearLastSyncError}
              className="text-[#D32F2F] hover:opacity-70 p-1 shrink-0 rounded-full"
              aria-label="Dismiss error"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Single-Tab Viewport */}
      <main className="flex-1 max-w-md w-full mx-auto px-5 pt-2 pb-28">
        {activeTab === 'dates' && <CommitmentTimeline />}
        {activeTab === 'restock' && <RestockModule />}
        {activeTab === 'meals' && <MealPlannerModule />}
        {activeTab === 'wishlist' && <WishlistFinancesModule />}

        {/* FREE TIME / PUBLIC BOOKING TAB */}
        {activeTab === 'availability' && (
          <div className="space-y-4">
            <div className="bg-white rounded-[32px] p-6 shadow-card border border-black/[0.03] space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#E6F8F3] flex items-center justify-center text-[#00BA88]">
                  <ShieldCheck className="w-6 h-6 stroke-[2.5]" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-[#111315] tracking-tight">
                    When I&apos;m Free
                  </h2>
                  <p className="text-xs text-[#7E8695]">
                    Share your open hours without exposing private plans
                  </p>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-[#7E8695] bg-[#F9FAFB] p-4 rounded-2xl">
                Anyone opening your schedule link sees when you&apos;re free. Any date nights, workouts, or personal plans simply show as <span className="font-bold text-[#111315]">[BUSY]</span>. Your personal notes, event names, and partner details stay completely private.
              </p>

              <div className="pt-1">
                <Link
                  href={`/book/${currentUser.username}`}
                  className="w-full py-4 rounded-full bg-[#181A1D] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg active:scale-98 transition-transform"
                >
                  <ExternalLink className="w-4 h-4 text-[#00BA88]" />
                  <span>See What Friends See</span>
                </Link>
              </div>
            </div>

            <div className="bg-white rounded-[28px] p-5 shadow-card border border-black/[0.03] space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#7E8695]">
                Your Personal Schedule Link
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
