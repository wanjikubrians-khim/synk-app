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
  Calendar,
  AlertCircle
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
    <div className="min-h-screen bg-[#000000] text-white flex flex-col font-sans selection:bg-[#ff375f]/30">
      {/* Top Mobile Bar */}
      <TopBar />

      {/* Main Screen Viewport (Scrollable with bottom tab bar padding) */}
      <main className="flex-1 max-w-md w-full mx-auto px-4 pt-3 pb-24 space-y-4">
        {/* HERO CARD: Period-tracker / Habit-tracker inspired circular pulse */}
        <div className="bg-[#121214] border border-[#262629] rounded-3xl p-5 relative overflow-hidden">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#ff375f] flex items-center gap-1.5">
                <Lock className="w-3 h-3 stroke-[2.5]" />
                <span>Next Locked Date</span>
              </div>

              {nextLocked ? (
                <>
                  <h2 className="text-lg font-bold text-white tracking-tight">
                    {nextLocked.title}
                  </h2>
                  <div className="flex items-center gap-3 text-xs text-[#8e8e93] pt-0.5">
                    <span className="flex items-center gap-1 text-white font-semibold">
                      <Clock className="w-3.5 h-3.5 text-[#ff375f]" />
                      {getCountdownLabel(nextLocked.start_time)}
                    </span>
                    {nextLocked.location && (
                      <span className="flex items-center gap-1 truncate max-w-[140px]">
                        <MapPin className="w-3.5 h-3.5 text-[#8e8e93]" />
                        {nextLocked.location}
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <h2 className="text-base font-bold text-white tracking-tight">
                    Weekend Open
                  </h2>
                  <p className="text-xs text-[#8e8e93]">
                    No locked dates yet. Tap Lock In Plan below.
                  </p>
                </>
              )}
            </div>

            {/* Circular Pulse / Partner code */}
            {activeSpace?.invite_code && (
              <button
                onClick={() => handleCopyInviteCode(activeSpace.invite_code!)}
                className="shrink-0 flex flex-col items-center justify-center p-2 rounded-2xl bg-[#1c1c1e] border border-[#2c2c2e] text-center active:scale-95 transition-transform"
                title="Tap to copy partner pair code"
              >
                <span className="text-[9px] uppercase font-bold text-[#8e8e93]">Pair Code</span>
                <span className="text-xs font-mono font-bold text-[#ff375f]">
                  {activeSpace.invite_code}
                </span>
                {copiedCode ? (
                  <Check className="w-3 h-3 text-[#30d158] mt-0.5" />
                ) : (
                  <Copy className="w-3 h-3 text-[#8e8e93] mt-0.5" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* ACTIVE SCREEN CONTENT */}
        {activeTab === 'dates' && <CommitmentTimeline />}
        {activeTab === 'restock' && <RestockModule />}
        {activeTab === 'meals' && <MealPlannerModule />}
        {activeTab === 'wishlist' && <WishlistFinancesModule />}

        {/* AVAILABILITY / BUSY SHIELD TAB */}
        {activeTab === 'availability' && (
          <div className="space-y-4">
            <div className="bg-[#121214] border border-[#262629] rounded-3xl p-5 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#ff375f]/15 flex items-center justify-center text-[#ff375f]">
                  <ShieldCheck className="w-5 h-5 stroke-[2.5]" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white tracking-tight">
                    Privacy Availability Shield
                  </h2>
                  <p className="text-xs text-[#8e8e93]">
                    Outside parties only see when you are Busy
                  </p>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-[#aeaeb2] bg-[#1c1c1e] p-3 rounded-2xl">
                When anyone accesses your booking link, all your locked date nights, workouts, and plans appear simply as <span className="font-bold text-white">[BUSY · COMMITTED SLOT]</span>. Private notes, event titles, and partner plans remain completely confidential.
              </p>

              <div className="pt-2">
                <Link
                  href={`/book/${currentUser.username}`}
                  className="w-full py-3 rounded-2xl bg-[#1c1c1e] active:bg-[#2c2c2e] border border-[#2c2c2e] text-white text-xs font-bold flex items-center justify-center gap-2 transition-transform active:scale-98"
                >
                  <ExternalLink className="w-4 h-4 text-[#ff375f]" />
                  <span>Preview What Others See</span>
                </Link>
              </div>
            </div>

            <div className="bg-[#121214] border border-[#262629] rounded-3xl p-5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#8e8e93]">
                Your Protected Booking URL
              </h3>
              <div className="flex items-center gap-2 bg-[#1c1c1e] p-3 rounded-2xl text-xs font-mono text-[#d1d1d6] break-all border border-[#2c2c2e]">
                <span>/book/{currentUser.username}</span>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Apple iOS Native Bottom Tab Bar */}
      <BottomTabBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        restockBadgeCount={lowStockCount}
      />
    </div>
  );
}
