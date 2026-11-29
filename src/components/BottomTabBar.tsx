'use client';

import React from 'react';
import { Calendar, ShoppingBag, Utensils, PiggyBank, ShieldCheck } from 'lucide-react';

export type MobileTab = 'dates' | 'restock' | 'meals' | 'wishlist' | 'availability';

interface BottomTabBarProps {
  activeTab: MobileTab;
  onTabChange: (tab: MobileTab) => void;
  restockBadgeCount?: number;
}

export function BottomTabBar({ activeTab, onTabChange, restockBadgeCount = 0 }: BottomTabBarProps) {
  const tabs: { key: MobileTab; label: string; icon: React.ElementType; badge?: number }[] = [
    { key: 'dates', label: 'Dates', icon: Calendar },
    { key: 'restock', label: 'Restock', icon: ShoppingBag, badge: restockBadgeCount },
    { key: 'meals', label: 'Meals', icon: Utensils },
    { key: 'wishlist', label: 'Wishlist', icon: PiggyBank },
    { key: 'availability', label: 'Free Time', icon: ShieldCheck },
  ];

  return (
    <div className="fixed bottom-4 inset-x-0 z-30 pointer-events-none flex justify-center px-4">
      <nav className="pointer-events-auto bg-[#181A1D] text-white rounded-full p-1.5 shadow-dock flex items-center gap-1 border border-white/5 backdrop-blur-xl">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;

          return (
            <button
              key={tab.key}
              onClick={() => onTabChange(tab.key)}
              className={`relative flex items-center justify-center transition-all duration-200 active:scale-95 ${
                isActive
                  ? 'bg-white text-[#181A1D] px-4 py-2 rounded-full font-bold shadow-sm'
                  : 'text-[#8E95A0] hover:text-white p-2.5 rounded-full'
              }`}
            >
              <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.5]' : 'stroke-[1.8]'}`} />

              {isActive && (
                <span className="text-xs tracking-tight ml-1.5 font-bold">
                  {tab.label}
                </span>
              )}

              {/* Notification Badge */}
              {!isActive && tab.badge && tab.badge > 0 ? (
                <span className="absolute 1 top-1 right-1 w-2 h-2 rounded-full bg-[#00BA88] ring-2 ring-[#181A1D]" />
              ) : null}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
