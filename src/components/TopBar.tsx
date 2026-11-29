'use client';

import React, { useState } from 'react';
import { useSynk } from '@/lib/store';
import { Flame, ChevronDown, Plus, Users, HeartHandshake, Check, Share2, Copy } from 'lucide-react';

export function TopBar() {
  const { spaces, activeSpaceId, setActiveSpaceId, activeSpace, streakCount, currentUser, createSpace } = useSynk();
  const [showSpaceSheet, setShowSpaceSheet] = useState(false);
  const [showAddSpace, setShowAddSpace] = useState(false);
  const [newSpaceName, setNewSpaceName] = useState('');
  const [newSpaceType, setNewSpaceType] = useState<'couple' | 'circle'>('couple');
  const [newPartnerName, setNewPartnerName] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const handleCopyBooking = () => {
    const url = `${window.location.origin}/book/${currentUser.username}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCreateSpaceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSpaceName) return;
    createSpace(newSpaceName, newSpaceType, newPartnerName || undefined);
    setNewSpaceName('');
    setNewPartnerName('');
    setShowAddSpace(false);
    setShowSpaceSheet(false);
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-[#000000]/92 backdrop-blur-xl border-b border-[#262629] pt-safe px-4 pb-2.5">
        <div className="max-w-md mx-auto flex items-center justify-between">
          {/* Left: Instagram/WhatsApp Story Circle */}
          <div className="flex items-center gap-2.5">
            <div className="relative">
              <div className="w-9 h-9 rounded-full bg-[#1c1c1e] border-2 border-[#ff375f] flex items-center justify-center font-bold text-xs text-white shadow-sm">
                {activeSpace?.partner_name ? activeSpace.partner_name[0] : currentUser.username[0].toUpperCase()}
              </div>
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#30d158] ring-2 ring-black" />
            </div>

            {/* Center Space Dropdown Pill */}
            <button
              onClick={() => setShowSpaceSheet(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1c1c1e] active:bg-[#2c2c2e] border border-[#2c2c2e] text-xs font-semibold text-white transition-transform active:scale-95"
            >
              <span className="truncate max-w-[130px]">
                {activeSpaceId === 'all'
                  ? 'All Spaces'
                  : activeSpace?.name || 'My Space'}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#8e8e93]" />
            </button>
          </div>

          {/* Right: Streak & Share button */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ff375f]/15 border border-[#ff375f]/30 text-[#ff375f] text-xs font-bold">
              <Flame className="w-3.5 h-3.5 fill-[#ff375f]" />
              <span>{streakCount}</span>
            </div>

            <button
              onClick={handleCopyBooking}
              className="p-2 rounded-full bg-[#1c1c1e] active:bg-[#2c2c2e] border border-[#2c2c2e] text-white transition-transform active:scale-95"
              title="Copy your private availability link"
            >
              {copiedLink ? (
                <Check className="w-4 h-4 text-[#30d158]" />
              ) : (
                <Share2 className="w-4 h-4 text-[#d1d1d6]" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* iOS-STYLE BOTTOM SHEET: SPACE SELECTOR */}
      {showSpaceSheet && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex flex-col justify-end">
          <div
            className="absolute inset-0"
            onClick={() => {
              setShowSpaceSheet(false);
              setShowAddSpace(false);
            }}
          />

          <div className="relative bg-[#1c1c1e] border-t border-[#2c2c2e] rounded-t-3xl p-5 pb-safe max-w-md w-full mx-auto shadow-2xl space-y-4">
            {/* Grab Handle */}
            <div className="w-10 h-1 rounded-full bg-[#3a3a3c] mx-auto -mt-1 mb-2" />

            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white tracking-tight">Spaces & Circles</h3>
              <button
                onClick={() => setShowAddSpace(!showAddSpace)}
                className="text-xs font-semibold text-[#ff375f] hover:underline"
              >
                {showAddSpace ? 'Cancel' : '+ New Space'}
              </button>
            </div>

            {/* Create Space Inline Form */}
            {showAddSpace ? (
              <form onSubmit={handleCreateSpaceSubmit} className="space-y-3 pt-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewSpaceType('couple')}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold ${
                      newSpaceType === 'couple'
                        ? 'border-[#ff375f] bg-[#ff375f]/15 text-[#ff375f]'
                        : 'border-[#2c2c2e] bg-[#2c2c2e] text-[#8e8e93]'
                    }`}
                  >
                    Couple Space
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewSpaceType('circle')}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold ${
                      newSpaceType === 'circle'
                        ? 'border-[#0a84ff] bg-[#0a84ff]/15 text-[#0a84ff]'
                        : 'border-[#2c2c2e] bg-[#2c2c2e] text-[#8e8e93]'
                    }`}
                  >
                    Friend Circle
                  </button>
                </div>

                <input
                  type="text"
                  placeholder={newSpaceType === 'couple' ? "e.g. Us Time" : "e.g. Weekend Crew"}
                  value={newSpaceName}
                  onChange={(e) => setNewSpaceName(e.target.value)}
                  className="w-full bg-[#2c2c2e] border border-[#3a3a3c] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#8e8e93] focus:outline-none"
                  required
                />

                {newSpaceType === 'couple' && (
                  <input
                    type="text"
                    placeholder="Partner's name (e.g. Sarah)"
                    value={newPartnerName}
                    onChange={(e) => setNewPartnerName(e.target.value)}
                    className="w-full bg-[#2c2c2e] border border-[#3a3a3c] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#8e8e93] focus:outline-none"
                  />
                )}

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-[#ff375f] text-white text-xs font-bold active:scale-98 transition-transform"
                >
                  Create & Activate
                </button>
              </form>
            ) : (
              /* Spaces List */
              <div className="space-y-2">
                <button
                  onClick={() => {
                    setActiveSpaceId('all');
                    setShowSpaceSheet(false);
                  }}
                  className={`w-full flex items-center justify-between p-3.5 rounded-2xl border text-left transition-all ${
                    activeSpaceId === 'all'
                      ? 'bg-[#2c2c2e] border-[#ff375f]/50'
                      : 'bg-[#121214] border-[#262629]'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold text-white">Unified Life Radar</div>
                    <div className="text-[11px] text-[#8e8e93]">See all commitments across every space</div>
                  </div>
                  {activeSpaceId === 'all' && <Check className="w-4 h-4 text-[#ff375f]" />}
                </button>

                {spaces.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => {
                      setActiveSpaceId(s.id);
                      setShowSpaceSheet(false);
                    }}
                    className={`w-full flex items-center justify-between p-3.5 rounded-2xl border text-left transition-all ${
                      activeSpaceId === s.id
                        ? 'bg-[#2c2c2e] border-[#ff375f]/50'
                        : 'bg-[#121214] border-[#262629]'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-semibold text-white">{s.name}</div>
                      <div className="text-[11px] text-[#8e8e93]">
                        {s.space_type === 'couple'
                          ? `Shared with ${s.partner_name || 'Partner'}`
                          : s.space_type === 'personal'
                          ? 'Private solo focus'
                          : 'Group circle'}
                      </div>
                    </div>
                    {activeSpaceId === s.id && <Check className="w-4 h-4 text-[#ff375f]" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
