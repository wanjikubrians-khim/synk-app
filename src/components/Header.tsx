'use client';

import React, { useState } from 'react';
import { useSynk } from '@/lib/store';
import { Flame, ShieldCheck, HeartHandshake, User, Users, Share2, Plus, Copy, Check, ChevronDown } from 'lucide-react';
import Link from 'next/link';

export function Header() {
  const { spaces, activeSpaceId, setActiveSpaceId, activeSpace, streakCount, currentUser, createSpace } = useSynk();
  const [showSpaceModal, setShowSpaceModal] = useState(false);
  const [newSpaceName, setNewSpaceName] = useState('');
  const [newSpaceType, setNewSpaceType] = useState<'couple' | 'circle'>('couple');
  const [newPartnerName, setNewPartnerName] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const handleCreateSpace = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSpaceName) return;
    createSpace(newSpaceName, newSpaceType, newPartnerName || undefined);
    setNewSpaceName('');
    setNewPartnerName('');
    setShowSpaceModal(false);
  };

  const handleCopyBookingLink = () => {
    const bookingUrl = `${window.location.origin}/book/${currentUser.username}`;
    navigator.clipboard.writeText(bookingUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <header className="sticky top-0 z-40 bg-zinc-950/90 backdrop-blur-md border-b border-zinc-800 text-zinc-100">
      <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
        {/* Logo & Space Selector */}
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-violet-600 to-rose-500 flex items-center justify-center font-bold text-white shadow-lg shadow-rose-500/20 group-hover:scale-105 transition-transform">
              S
            </div>
            <span className="font-extrabold text-xl tracking-tight hidden sm:inline bg-gradient-to-r from-zinc-100 via-zinc-200 to-zinc-400 bg-clip-text text-transparent">
              Synk
            </span>
          </Link>

          {/* Space Dropdown */}
          <div className="relative">
            <select
              value={activeSpaceId}
              onChange={(e) => setActiveSpaceId(e.target.value)}
              className="appearance-none bg-zinc-900 border border-zinc-700 hover:border-zinc-600 text-xs sm:text-sm font-medium py-1.5 pl-3 pr-8 rounded-lg cursor-pointer focus:outline-none focus:ring-2 focus:ring-rose-500/50"
            >
              <option value="all">Unified View (All Spaces)</option>
              {spaces.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.space_type === 'couple'
                    ? `Partner: ${s.name}`
                    : s.space_type === 'personal'
                    ? `Solo: ${s.name}`
                    : `Circle: ${s.name}`}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-zinc-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <button
            onClick={() => setShowSpaceModal(true)}
            className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 hover:text-white transition-colors"
            title="Create or join a space"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {/* Right Actions: Streak & Public Booking link */}
        <div className="flex items-center gap-2">
          {/* Commitment Streak Badge */}
          <div
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-semibold"
            title="Commitments honored without conflict"
          >
            <Flame className="w-3.5 h-3.5 text-rose-400" />
            <span>{streakCount} Locked Streak</span>
          </div>

          {/* Book Me / Busy Shield Link */}
          <button
            onClick={handleCopyBookingLink}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs font-medium transition-colors"
            title="Copy your public booking link where others see you as BUSY when committed"
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400 hidden sm:inline">Copied!</span>
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5 text-zinc-400" />
                <span className="hidden sm:inline">Booking Link</span>
              </>
            )}
          </button>

          {/* Public Profile Link */}
          <Link
            href={`/book/${currentUser.username}`}
            className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-400 hover:text-white transition-colors"
            title="View public availability page"
          >
            <ShieldCheck className="w-4 h-4 text-violet-400" />
          </Link>
        </div>
      </div>

      {/* New Space Modal */}
      {showSpaceModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-md w-full p-6 shadow-2xl text-zinc-100">
            <h3 className="text-lg font-bold mb-1">Create or Link a Space</h3>
            <p className="text-xs text-zinc-400 mb-4">
              Add a dedicated couple space for date nights, or a circle for friends and roommates.
            </p>

            <form onSubmit={handleCreateSpace} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Space Type</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewSpaceType('couple')}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                      newSpaceType === 'couple'
                        ? 'border-rose-500 bg-rose-500/10 text-rose-300'
                        : 'border-zinc-700 bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    <HeartHandshake className="w-4 h-4" />
                    Couple Space
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewSpaceType('circle')}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                      newSpaceType === 'circle'
                        ? 'border-violet-500 bg-violet-500/10 text-violet-300'
                        : 'border-zinc-700 bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    <Users className="w-4 h-4" />
                    Circle / Friends
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Space Name</label>
                <input
                  type="text"
                  placeholder={newSpaceType === 'couple' ? "e.g., Us Time" : "e.g., Weekend Crew"}
                  value={newSpaceName}
                  onChange={(e) => setNewSpaceName(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  required
                />
              </div>

              {newSpaceType === 'couple' && (
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Partner's Name</label>
                  <input
                    type="text"
                    placeholder="e.g., Sarah"
                    value={newPartnerName}
                    onChange={(e) => setNewPartnerName(e.target.value)}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowSpaceModal(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-zinc-400 hover:text-zinc-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white transition-colors"
                >
                  Create Space
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </header>
  );
}
