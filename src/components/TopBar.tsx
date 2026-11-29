'use client';

import React, { useState } from 'react';
import { useSynk } from '@/lib/store';
import { MapPin, ChevronDown, Check, Share2, Flame, Bell, Plus, Users, HeartHandshake } from 'lucide-react';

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
      <header className="sticky top-0 z-40 bg-[#F4F6F8]/90 backdrop-blur-md pt-safe px-5 pb-3">
        <div className="max-w-md mx-auto flex items-center justify-between">
          {/* Left Greeting & Location/Space selector from reference image */}
          <div>
            <h1 className="text-xl font-extrabold text-[#111315] tracking-tight">
              Hello, {currentUser.full_name?.split(' ')[0] || 'Brian'}
            </h1>
            <button
              onClick={() => setShowSpaceSheet(true)}
              className="flex items-center gap-1 text-xs font-semibold text-[#00BA88] hover:text-[#009b70] transition-colors mt-0.5"
            >
              <MapPin className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>
                {activeSpaceId === 'all'
                  ? 'All Spaces'
                  : activeSpace?.name || 'My Space'}
              </span>
              <ChevronDown className="w-3 h-3 text-[#00BA88] stroke-[2.5]" />
            </button>
          </div>

          {/* Right: Notification Bell & Partner Avatar Circle */}
          <div className="flex items-center gap-2.5">
            {/* Commitment Streak Pill */}
            <div className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-white shadow-soft text-xs font-bold text-[#FF3B69] border border-black/[0.03]">
              <Flame className="w-3.5 h-3.5 fill-[#FF3B69]" />
              <span>{streakCount}</span>
            </div>

            {/* Share Availability Button */}
            <button
              onClick={handleCopyBooking}
              className="w-10 h-10 rounded-full bg-white shadow-soft flex items-center justify-center text-[#7E8695] hover:text-[#111315] active:scale-95 transition-all border border-black/[0.03]"
              title="Copy your private availability link"
            >
              {copiedLink ? (
                <Check className="w-4 h-4 text-[#00BA88]" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
            </button>

            {/* Partner Avatar Circle with Green Status Dot */}
            <div className="relative">
              <div className="w-10 h-10 rounded-full bg-[#181A1D] text-white flex items-center justify-center font-bold text-sm shadow-soft">
                {activeSpace?.partner_name ? activeSpace.partner_name[0] : currentUser.username[0].toUpperCase()}
              </div>
              <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[#00BA88] ring-2 ring-[#F4F6F8]" />
            </div>
          </div>
        </div>
      </header>

      {/* SPACE SELECTOR SHEET (Soft Porcelain Aesthetic) */}
      {showSpaceSheet && (
        <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm flex flex-col justify-end p-4 pb-10">
          <div className="absolute inset-0" onClick={() => { setShowSpaceSheet(false); setShowAddSpace(false); }} />

          <div className="relative bg-white rounded-[32px] p-6 shadow-2xl max-w-md w-full mx-auto space-y-4">
            <div className="w-12 h-1.5 rounded-full bg-[#EAECEF] mx-auto -mt-2 mb-2" />

            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#111315] tracking-tight">Switch Context</h3>
              <button
                onClick={() => setShowAddSpace(!showAddSpace)}
                className="text-xs font-bold text-[#00BA88] hover:underline"
              >
                {showAddSpace ? 'Cancel' : '+ New Space'}
              </button>
            </div>

            {showAddSpace ? (
              <form onSubmit={handleCreateSpaceSubmit} className="space-y-3 pt-1">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewSpaceType('couple')}
                    className={`py-2.5 px-3 rounded-2xl border text-xs font-bold transition-all ${
                      newSpaceType === 'couple'
                        ? 'border-[#00BA88] bg-[#00BA88]/10 text-[#00BA88]'
                        : 'border-[#EAECEF] bg-[#F9FAFB] text-[#7E8695]'
                    }`}
                  >
                    Couple Space
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewSpaceType('circle')}
                    className={`py-2.5 px-3 rounded-2xl border text-xs font-bold transition-all ${
                      newSpaceType === 'circle'
                        ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB]'
                        : 'border-[#EAECEF] bg-[#F9FAFB] text-[#7E8695]'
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
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none focus:ring-2 focus:ring-[#00BA88]/20"
                  required
                />

                {newSpaceType === 'couple' && (
                  <input
                    type="text"
                    placeholder="Partner's name (e.g. Sarah)"
                    value={newPartnerName}
                    onChange={(e) => setNewPartnerName(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none focus:ring-2 focus:ring-[#00BA88]/20"
                  />
                )}

                <button
                  type="submit"
                  className="w-full py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98 transition-transform shadow-lg"
                >
                  Create & Activate
                </button>
              </form>
            ) : (
              <div className="space-y-2">
                <button
                  onClick={() => { setActiveSpaceId('all'); setShowSpaceSheet(false); }}
                  className={`w-full flex items-center justify-between p-4 rounded-2xl border transition-all ${
                    activeSpaceId === 'all'
                      ? 'bg-[#E6F8F3] border-[#00BA88]/40 shadow-sm'
                      : 'bg-[#F9FAFB] border-transparent hover:bg-[#F4F6F8]'
                  }`}
                >
                  <div>
                    <div className="text-sm font-bold text-[#111315]">Unified Life Radar</div>
                    <div className="text-xs text-[#7E8695]">See all commitments across every space</div>
                  </div>
                  {activeSpaceId === 'all' && <Check className="w-5 h-5 text-[#00BA88] stroke-[2.5]" />}
                </button>

                {spaces.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => { setActiveSpaceId(s.id); setShowSpaceSheet(false); }}
                    className={`w-full flex items-center justify-between p-4 rounded-2xl border transition-all ${
                      activeSpaceId === s.id
                        ? 'bg-[#E6F8F3] border-[#00BA88]/40 shadow-sm'
                        : 'bg-[#F9FAFB] border-transparent hover:bg-[#F4F6F8]'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-bold text-[#111315]">{s.name}</div>
                      <div className="text-xs text-[#7E8695]">
                        {s.space_type === 'couple'
                          ? `Shared with ${s.partner_name || 'Partner'}`
                          : s.space_type === 'personal'
                          ? 'Private solo space'
                          : 'Group circle'}
                      </div>
                    </div>
                    {activeSpaceId === s.id && <Check className="w-5 h-5 text-[#00BA88] stroke-[2.5]" />}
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
