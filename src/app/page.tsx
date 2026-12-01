'use client';

import React, { useState } from 'react';
import { useSynk } from '@/lib/store';
import { TopBar } from '@/components/TopBar';
import { BottomTabBar, MobileTab } from '@/components/BottomTabBar';
import { CommitmentTimeline } from '@/components/CommitmentTimeline';
import { RestockModule } from '@/components/RestockModule';
import { MealPlannerModule } from '@/components/MealPlannerModule';
import { WishlistFinancesModule } from '@/components/WishlistFinancesModule';
import { MessagesModule } from '@/components/MessagesModule';
import { NotepadModule } from '@/components/NotepadModule';
import { NotificationsModule } from '@/components/NotificationsModule';
import { AuthScreen } from '@/components/AuthScreen';
import { Commitment } from '@/types';
import { Calendar, AlertCircle, Bell, MessageCircle, X } from 'lucide-react';

export default function Home() {
  const {
    restockItems,
    spaces,
    setActiveSpaceId,
    unreadMessageCount,
    incomingPopup,
    dismissIncomingPopup,
    isAuthenticated,
    isAuthReady,
    needsOnboarding,
    hasHadAccount,
    isDemoMode,
    lastSyncError,
    clearLastSyncError,
  } = useSynk();
  const [activeTab, setActiveTab] = useState<MobileTab>('dates');
  const [focusedCommitmentId, setFocusedCommitmentId] = useState<string | null>(null);
  const [chatTaggedCommitmentId, setChatTaggedCommitmentId] = useState<string | null>(null);
  const [managingSpaceId, setManagingSpaceId] = useState<string | null>(null);

  // Loading / hydration screen
  if (!isAuthReady) {
    return (
      <div className="min-h-screen bg-[#F4F6F8] flex items-center justify-center font-sans">
        <div className="w-14 h-14 rounded-3xl bg-[#181A1D] flex items-center justify-center text-[#00BA88] shadow-card ring-4 ring-white animate-pulse">
          <Calendar className="w-7 h-7 stroke-[2.2]" />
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

  const handleNotificationNavigate = (tab: MobileTab, spaceId?: string) => {
    if (spaceId && spaces.some((s) => s.id === spaceId)) {
      setActiveSpaceId(spaceId);
    }
    setActiveTab(tab);
  };

  const handleOpenCommitmentFromChat = (commitment: Commitment) => {
    if (spaces.some((s) => s.id === commitment.space_id)) {
      setActiveSpaceId(commitment.space_id);
    }
    setFocusedCommitmentId(commitment.id);
    setActiveTab('dates');
  };

  const handleDiscussCommitmentInChat = (commitment: Commitment) => {
    if (spaces.some((s) => s.id === commitment.space_id)) {
      setActiveSpaceId(commitment.space_id);
    }
    setChatTaggedCommitmentId(commitment.id);
    setActiveTab('chat');
  };

  const handlePopupClick = () => {
    if (!incomingPopup) return;
    const popup = incomingPopup;
    dismissIncomingPopup();
    if (popup.kind === 'message') {
      handleNotificationNavigate('chat', popup.space_id || undefined);
    } else if (popup.notification_type === 'plan' || popup.notification_type === 'booking') {
      handleNotificationNavigate('dates', popup.space_id || undefined);
    } else {
      handleNotificationNavigate('notifications', popup.space_id || undefined);
    }
  };

  const isChatView = activeTab === 'chat';

  return (
    <div
      className={`${
        isChatView ? 'h-[100dvh] overflow-hidden' : 'min-h-screen'
      } bg-[#F4F6F8] text-[#111315] flex flex-col font-sans selection:bg-[#00BA88]/20`}
    >
      {/* Floating Incoming Message / App Notification Popup Banner */}
      {incomingPopup && (
        <div className="fixed top-3 inset-x-0 z-[90] px-4 pointer-events-none flex justify-center">
          <div
            onClick={handlePopupClick}
            className="pointer-events-auto max-w-md w-full bg-[#181A1D] text-white rounded-[24px] px-4 py-3 shadow-2xl border border-white/10 flex items-center gap-3 cursor-pointer active:scale-[0.98] transition-transform"
          >
            <div className="w-9 h-9 rounded-2xl bg-[#00BA88] text-white flex items-center justify-center shrink-0">
              {incomingPopup.kind === 'message' ? (
                <MessageCircle className="w-4 h-4 stroke-[2.4]" />
              ) : (
                <Bell className="w-4 h-4 stroke-[2.4]" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-extrabold truncate">{incomingPopup.title}</p>
              <p className="text-[11px] text-white/80 line-clamp-2 leading-snug mt-0.5">
                {incomingPopup.body}
              </p>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                dismissIncomingPopup();
              }}
              className="p-1.5 rounded-full text-white/60 hover:text-white hover:bg-white/10 shrink-0"
              aria-label="Dismiss notification popup"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {isDemoMode && (
        <div className="bg-[#FFF7E6] text-[#B26A00] text-[11px] font-bold text-center py-1.5 px-4 shrink-0">
          Demo mode: Supabase is not configured, data stays on this device only.
        </div>
      )}

      {/* Top Header */}
      <TopBar
        activeTab={activeTab}
        onOpenNotifications={() => setActiveTab('notifications')}
        externalManageSpaceId={managingSpaceId}
        onCloseExternalManageSpace={() => setManagingSpaceId(null)}
      />

      {lastSyncError && (
        <div className="max-w-md w-full mx-auto px-5 pt-2 shrink-0">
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
      <main
        className={
          isChatView
            ? 'flex-1 min-h-0 max-w-md w-full mx-auto px-4 pt-1 pb-24 flex flex-col overflow-hidden'
            : 'flex-1 max-w-md w-full mx-auto px-5 pt-2 pb-28'
        }
      >
        {activeTab === 'dates' && (
          <CommitmentTimeline
            focusedCommitmentId={focusedCommitmentId}
            onClearFocusedCommitment={() => setFocusedCommitmentId(null)}
            onDiscussInChat={handleDiscussCommitmentInChat}
          />
        )}
        {activeTab === 'restock' && <RestockModule />}
        {activeTab === 'meals' && <MealPlannerModule />}
        {activeTab === 'wishlist' && <WishlistFinancesModule />}
        {activeTab === 'chat' && (
          <MessagesModule
            initialTaggedCommitmentId={chatTaggedCommitmentId}
            onClearInitialTagged={() => setChatTaggedCommitmentId(null)}
            onOpenCommitment={handleOpenCommitmentFromChat}
            onManageSpace={(spaceId) => setManagingSpaceId(spaceId)}
          />
        )}
        {activeTab === 'notes' && <NotepadModule />}
        {activeTab === 'notifications' && (
          <NotificationsModule onNavigate={handleNotificationNavigate} />
        )}
      </main>

      {/* Floating Dark Island Dock Navigation */}
      <BottomTabBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        restockBadgeCount={lowStockCount}
        chatBadgeCount={unreadMessageCount}
      />
    </div>
  );
}
