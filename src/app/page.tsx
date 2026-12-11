'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { InstallAppBanner } from '@/components/PwaRegistrar';
import { AppUpdateBanner } from '@/components/AppUpdatePrompt';
import { AppGuideModal } from '@/components/AppGuideModal';
import {
  getAppGuideStorageKey,
  hasSeenAppGuide,
  markAppGuideSeen,
} from '@/lib/app-guide';
import { Commitment } from '@/types';
import { getHiddenPagesForSpace, isTabVisible } from '@/lib/space-pages';
import { Calendar, AlertCircle, Bell, MessageCircle, X } from 'lucide-react';

function isTextEntryElement(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  if (el.tagName === 'TEXTAREA') return true;
  if (el.tagName === 'INPUT') {
    const type = (el as HTMLInputElement).type.toLowerCase();
    return !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color', 'hidden'].includes(type);
  }
  return false;
}

export default function Home() {
  const {
    currentUser,
    restockItems,
    spaces,
    activeSpaceId,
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
  const [focusedBudgetId, setFocusedBudgetId] = useState<string | null>(null);
  const [focusedQuickListName, setFocusedQuickListName] = useState<string | null>(null);
  const clearFocusedQuickList = useCallback(() => setFocusedQuickListName(null), []);
  const [chatTaggedCommitmentId, setChatTaggedCommitmentId] = useState<string | null>(null);
  const [pendingChatSpaceId, setPendingChatSpaceId] = useState<string | null>(null);
  const [isChatThreadOpen, setIsChatThreadOpen] = useState(false);
  const [managingSpaceId, setManagingSpaceId] = useState<string | null>(null);
  const [isTyping, setIsTyping] = useState(false);
  const [chatViewport, setChatViewport] = useState<{ height: number; top: number } | null>(null);
  const [manualGuideOpen, setManualGuideOpen] = useState(false);
  const [dismissedGuideKey, setDismissedGuideKey] = useState<string | null>(null);
  const preGuideTabRef = useRef<MobileTab>('dates');

  const guideUserKey = getAppGuideStorageKey(currentUser.id, isDemoMode);
  const autoOpenGuide =
    isAuthReady &&
    isAuthenticated &&
    !needsOnboarding &&
    dismissedGuideKey !== guideUserKey &&
    !hasSeenAppGuide(currentUser.id, isDemoMode);
  const isGuideOpen = manualGuideOpen || autoOpenGuide;

  const handlePreviewGuideTab = useCallback((tab: MobileTab) => {
    setActiveTab(tab);
  }, []);

  const handleOpenAppGuideFromSettings = useCallback(() => {
    preGuideTabRef.current = activeTab;
    setManualGuideOpen(true);
  }, [activeTab]);

  const handleCompleteAppGuide = useCallback(() => {
    markAppGuideSeen(currentUser.id, isDemoMode);
    setDismissedGuideKey(guideUserKey);
    setManualGuideOpen(false);
    setActiveTab(preGuideTabRef.current || 'dates');
  }, [currentUser.id, isDemoMode, guideUserKey]);

  const navigateToTab = useCallback((nextTab: MobileTab) => {
    setActiveTab(nextTab);
    if (typeof window === 'undefined') return;
    const baseUrl = `${window.location.pathname}${window.location.search}`;
    const currentState = (window.history.state || {}) as Record<string, unknown>;

    if (nextTab === 'dates') {
      if (currentState.synkLayer === 'tab') {
        window.history.back();
      } else if (window.location.hash) {
        const cleanState = { ...currentState };
        delete cleanState.synkLayer;
        delete cleanState.tab;
        delete cleanState.spaceId;
        window.history.replaceState(cleanState, '', baseUrl);
      }
      return;
    }

    const nextState: Record<string, unknown> = {
      ...currentState,
      synkLayer: 'tab',
      tab: nextTab,
    };
    delete nextState.spaceId;

    if (currentState.synkLayer === 'tab' || currentState.synkLayer === 'chat-thread') {
      window.history.replaceState(nextState, '', `${baseUrl}#${nextTab}`);
    } else {
      window.history.pushState(nextState, '', `${baseUrl}#${nextTab}`);
    }
  }, []);

  // Keep activeTab in sync with phone/browser Back navigation
  useEffect(() => {
    const validTabs: MobileTab[] = [
      'dates',
      'restock',
      'meals',
      'wishlist',
      'chat',
      'notes',
      'notifications',
    ];
    const handlePopState = (event: PopStateEvent) => {
      const state = event.state as { synkLayer?: string; tab?: MobileTab } | null;
      if (state?.synkLayer === 'chat-thread') {
        setActiveTab('chat');
        return;
      }
      if (state?.synkLayer === 'tab' && state.tab && validTabs.includes(state.tab)) {
        setActiveTab(state.tab);
        return;
      }
      setActiveTab('dates');
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Detect focused text inputs & mobile soft keyboard to hide bottom navbar and pin chat cleanly on iOS/Android
  useEffect(() => {
    let blurTimer: ReturnType<typeof setTimeout> | null = null;

    const syncVisualViewport = () => {
      const vv = window.visualViewport;
      if (!vv) return;
      const nextHeight = Math.round(vv.height);
      const nextTop = Math.max(0, Math.round(vv.offsetTop));
      setChatViewport((prev) =>
        prev && prev.height === nextHeight && prev.top === nextTop
          ? prev
          : { height: nextHeight, top: nextTop }
      );
      if (vv.height < window.innerHeight * 0.78) {
        setIsTyping(true);
      } else if (!isTextEntryElement(document.activeElement)) {
        setIsTyping(false);
      }
    };

    const handleFocusIn = (e: FocusEvent) => {
      if (isTextEntryElement(e.target)) {
        if (blurTimer) {
          clearTimeout(blurTimer);
          blurTimer = null;
        }
        setIsTyping(true);
        syncVisualViewport();
      }
    };

    const handleFocusOut = () => {
      if (blurTimer) clearTimeout(blurTimer);
      blurTimer = setTimeout(() => {
        setIsTyping(isTextEntryElement(document.activeElement));
        syncVisualViewport();
      }, 120);
    };

    syncVisualViewport();
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    window.visualViewport?.addEventListener('resize', syncVisualViewport);
    window.visualViewport?.addEventListener('scroll', syncVisualViewport);

    return () => {
      if (blurTimer) clearTimeout(blurTimer);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      window.visualViewport?.removeEventListener('resize', syncVisualViewport);
      window.visualViewport?.removeEventListener('scroll', syncVisualViewport);
    };
  }, []);

  const isFullScreenChat = activeTab === 'chat' && isChatThreadOpen;

  // Lock outer document scroll when a full-screen chat thread is open so iOS Safari keeps header and composer pinned
  useEffect(() => {
    if (!isFullScreenChat) return;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    const prevBodyPosition = document.body.style.position;
    const prevBodyWidth = document.body.style.width;
    const prevBodyTop = document.body.style.top;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    document.body.style.position = 'fixed';
    document.body.style.width = '100%';
    document.body.style.top = '0px';
    window.scrollTo(0, 0);
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      document.body.style.position = prevBodyPosition;
      document.body.style.width = prevBodyWidth;
      document.body.style.top = prevBodyTop;
    };
  }, [isFullScreenChat]);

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
  if (!isAuthenticated || needsOnboarding) {
    return (
      <AuthScreen
        initialMode={hasHadAccount ? 'signin' : 'signup'}
        startAtOnboarding={isAuthenticated && needsOnboarding}
      />
    );
  }

  const lowStockCount = restockItems.filter((i) => i.is_low && !i.is_completed).length;

  // Pages the space owner turned off for the selected space
  const hiddenPages = getHiddenPagesForSpace(spaces, activeSpaceId);
  const hiddenTabs = (['restock', 'meals', 'wishlist'] as MobileTab[]).filter(
    (tab) => !isTabVisible(hiddenPages, tab)
  );
  // If the current tab was hidden (e.g. after switching space), fall back to Plans
  const visibleTab: MobileTab = hiddenTabs.includes(activeTab) ? 'dates' : activeTab;

  const handleNotificationNavigate = (tab: MobileTab, spaceId?: string) => {
    if (tab === 'chat') {
      // Open the chat thread directly without changing the app's global active space
      if (spaceId && spaces.some((s) => s.id === spaceId)) {
        setPendingChatSpaceId(spaceId);
      }
      navigateToTab('chat');
      return;
    }
    if (spaceId && spaces.some((s) => s.id === spaceId)) {
      setActiveSpaceId(spaceId);
    }
    navigateToTab(tab);
  };

  const handleOpenCommitmentFromChat = (commitment: Commitment) => {
    if (spaces.some((s) => s.id === commitment.space_id)) {
      setActiveSpaceId(commitment.space_id);
    }
    setFocusedCommitmentId(commitment.id);
    navigateToTab('dates');
  };

  const handleDiscussCommitmentInChat = (commitment: Commitment) => {
    // Open that space's chat thread directly without changing global activeSpaceId
    if (spaces.some((s) => s.id === commitment.space_id)) {
      setPendingChatSpaceId(commitment.space_id);
    }
    setChatTaggedCommitmentId(commitment.id);
    navigateToTab('chat');
  };

  const handleOpenBudgetFromPlan = (budgetId: string, spaceId?: string) => {
    if (spaceId && spaces.some((s) => s.id === spaceId)) {
      setActiveSpaceId(spaceId);
    }
    setFocusedBudgetId(budgetId);
    navigateToTab('wishlist');
  };

  const handleOpenQuickListFromPlan = (listName: string, spaceId: string) => {
    if (spaces.some((s) => s.id === spaceId)) {
      setActiveSpaceId(spaceId);
    }
    setFocusedQuickListName(listName);
    navigateToTab('restock');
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

  return (
    <div
      style={
        isFullScreenChat && chatViewport
          ? { height: `${chatViewport.height}px`, top: `${chatViewport.top}px` }
          : undefined
      }
      className={`${
        isFullScreenChat ? 'fixed left-0 right-0 top-0 h-[100dvh] overflow-hidden' : 'min-h-screen'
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

      {/* Top Header (kept mounted so Space Manager modal works inside open chats) */}
      <TopBar
        activeTab={visibleTab}
        onOpenNotifications={() => navigateToTab('notifications')}
        onOpenAppGuide={handleOpenAppGuideFromSettings}
        externalManageSpaceId={managingSpaceId}
        onCloseExternalManageSpace={() => setManagingSpaceId(null)}
        hideBar={isFullScreenChat}
      />

      {!isFullScreenChat && <AppUpdateBanner />}
      {!isFullScreenChat && <InstallAppBanner />}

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
          isFullScreenChat
            ? 'flex-1 min-h-0 max-w-md w-full mx-auto sm:px-4 sm:py-3 flex flex-col overflow-hidden'
            : `flex-1 max-w-md w-full mx-auto px-5 pt-2 ${isTyping ? 'pb-6' : 'pb-28'}`
        }
      >
        {visibleTab === 'dates' && (
          <CommitmentTimeline
            focusedCommitmentId={focusedCommitmentId}
            onClearFocusedCommitment={() => setFocusedCommitmentId(null)}
            onDiscussInChat={handleDiscussCommitmentInChat}
            onOpenBudget={handleOpenBudgetFromPlan}
            onOpenQuickList={handleOpenQuickListFromPlan}
          />
        )}
        {visibleTab === 'restock' && (
          <RestockModule
            onOpenBudget={handleOpenBudgetFromPlan}
            initialQuickListName={focusedQuickListName}
            onClearInitialQuickList={clearFocusedQuickList}
          />
        )}
        {visibleTab === 'meals' && <MealPlannerModule />}
        {visibleTab === 'wishlist' && (
          <WishlistFinancesModule
            initialBudgetId={focusedBudgetId}
            onClearInitialBudget={() => setFocusedBudgetId(null)}
            onOpenCommitment={handleOpenCommitmentFromChat}
          />
        )}
        {visibleTab === 'chat' && (
          <MessagesModule
            initialChatSpaceId={pendingChatSpaceId}
            onClearInitialChatSpace={() => setPendingChatSpaceId(null)}
            initialTaggedCommitmentId={chatTaggedCommitmentId}
            onClearInitialTagged={() => setChatTaggedCommitmentId(null)}
            onOpenCommitment={handleOpenCommitmentFromChat}
            onManageSpace={(spaceId) => setManagingSpaceId(spaceId)}
            onThreadOpenChange={setIsChatThreadOpen}
          />
        )}
        {visibleTab === 'notes' && <NotepadModule />}
        {visibleTab === 'notifications' && (
          <NotificationsModule onNavigate={handleNotificationNavigate} />
        )}
      </main>

      {/* Floating Dark Island Dock Navigation (hidden while typing or inside an open chat conversation) */}
      <BottomTabBar
        activeTab={visibleTab}
        onTabChange={navigateToTab}
        hiddenTabs={hiddenTabs}
        restockBadgeCount={lowStockCount}
        chatBadgeCount={unreadMessageCount}
        hidden={isTyping || isFullScreenChat}
      />

      {/* First-Time Interactive App Walkthrough (also replayable from Profile & Settings) */}
      {isGuideOpen && (
        <AppGuideModal
          isFirstTime={autoOpenGuide && !manualGuideOpen}
          onPreviewTab={handlePreviewGuideTab}
          onComplete={handleCompleteAppGuide}
        />
      )}
    </div>
  );
}
