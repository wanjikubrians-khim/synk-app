'use client';

import React from 'react';
import { Calendar, ShoppingBag, Utensils, PiggyBank, MessageCircle, NotebookPen } from 'lucide-react';

export type MobileTab = 'dates' | 'restock' | 'meals' | 'wishlist' | 'chat' | 'notes' | 'notifications';

interface BottomTabBarProps {
  activeTab: MobileTab;
  onTabChange: (tab: MobileTab) => void;
  restockBadgeCount?: number;
  chatBadgeCount?: number;
  hidden?: boolean;
  /** Tabs turned off for the current space */
  hiddenTabs?: MobileTab[];
}

export function BottomTabBar({
  activeTab,
  onTabChange,
  restockBadgeCount = 0,
  chatBadgeCount = 0,
  hidden = false,
  hiddenTabs = [],
}: BottomTabBarProps) {
  if (hidden) return null;

  type TabDef = { key: MobileTab; label: string; icon: React.ElementType; badge?: number };
  const allTabs: TabDef[] = [
    { key: 'dates', label: 'Dates', icon: Calendar },
    { key: 'restock', label: 'Restock', icon: ShoppingBag, badge: restockBadgeCount },
    { key: 'meals', label: 'Meals', icon: Utensils },
    { key: 'wishlist', label: 'Goals', icon: PiggyBank },
    { key: 'chat', label: 'Chat', icon: MessageCircle, badge: chatBadgeCount },
    { key: 'notes', label: 'Notes', icon: NotebookPen },
  ];
  const tabs = allTabs.filter((tab) => !hiddenTabs.includes(tab.key));

  return (
    <div className="fixed bottom-4 inset-x-0 z-30 pointer-events-none flex justify-center px-3">
      <nav className="pointer-events-auto bg-[#181A1D] text-white rounded-full p-1.5 shadow-dock flex items-center gap-0.5 border border-white/5 backdrop-blur-xl">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;

          return (
            <button
              key={tab.key}
              onClick={() => onTabChange(tab.key)}
              aria-label={tab.label}
              title={tab.label}
              className={`relative flex items-center justify-center transition-all duration-200 active:scale-95 ${
                isActive
                  ? 'bg-white text-[#181A1D] px-3 py-2 rounded-full font-bold shadow-sm'
                  : 'text-[#8E95A0] hover:text-white p-2.5 rounded-full'
              }`}
            >
              <Icon className={`w-[18px] h-[18px] ${isActive ? 'stroke-[2.5]' : 'stroke-[1.8]'}`} />

              {isActive && (
                <span className="text-[11px] tracking-tight ml-1.5 font-bold whitespace-nowrap">
                  {tab.label}
                </span>
              )}

              {/* Notification Badge */}
              {!isActive && tab.badge && tab.badge > 0 ? (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#00BA88] ring-2 ring-[#181A1D]" />
              ) : null}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
