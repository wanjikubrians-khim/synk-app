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
    { key: 'availability', label: 'Shield', icon: ShieldCheck },
  ];

  return (
    <nav className="fixed bottom-0 inset-x-0 z-50 bg-[#121214]/92 backdrop-blur-xl border-t border-[#262629] pb-safe pt-2">
      <div className="max-w-md mx-auto px-4 flex items-center justify-around">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;

          return (
            <button
              key={tab.key}
              onClick={() => onTabChange(tab.key)}
              className={`relative flex flex-col items-center justify-center py-1 px-3 rounded-xl transition-all active:scale-90 ${
                isActive ? 'text-white' : 'text-[#8e8e93] hover:text-[#d1d1d6]'
              }`}
            >
              <div className="relative">
                <Icon
                  className={`w-6 h-6 transition-transform ${
                    isActive ? 'scale-105 stroke-[2.25]' : 'stroke-[1.75]'
                  }`}
                />
                {tab.badge && tab.badge > 0 ? (
                  <span className="absolute -top-1 -right-2 min-w-4 h-4 px-1 rounded-full bg-[#ff375f] text-white text-[10px] font-bold flex items-center justify-center leading-none">
                    {tab.badge}
                  </span>
                ) : null}
              </div>
              <span
                className={`text-[10px] font-medium tracking-tight mt-1 ${
                  isActive ? 'text-white font-semibold' : 'text-[#8e8e93]'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
