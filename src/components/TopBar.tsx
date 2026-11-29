'use client';

import React, { useState } from 'react';
import { useSynk } from '@/lib/store';
import { MapPin, ChevronDown, Check, Share2, Flame, Copy, Plus, HeartHandshake, Users, LogOut, UserCheck, Smartphone } from 'lucide-react';
import { AuthModal } from './AuthModal';

export function TopBar() {
  const { spaces, activeSpaceId, setActiveSpaceId, activeSpace, streakCount, currentUser, updateUser, updateSpace, createSpace, isAuthenticated, signOut } = useSynk();
  const [showSpaceSheet, setShowSpaceSheet] = useState(false);
  const [showAddSpace, setShowAddSpace] = useState(false);
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<'signup' | 'signin'>('signup');
  const [editFullName, setEditFullName] = useState(currentUser.full_name || '');
  const [editUsername, setEditUsername] = useState(currentUser.username || '');
  const [editPartnerName, setEditPartnerName] = useState(activeSpace?.partner_name || '');
  const [newSpaceName, setNewSpaceName] = useState('');
  const [newSpaceType, setNewSpaceType] = useState<'couple' | 'circle'>('couple');
  const [newPartnerName, setNewPartnerName] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedPairCode, setCopiedPairCode] = useState(false);

  const handleCopyBooking = () => {
    const url = `${window.location.origin}/book/${currentUser.username}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyPairCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedPairCode(true);
    setTimeout(() => setCopiedPairCode(false), 2000);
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

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateUser({
      full_name: editFullName.trim() || 'You',
      username: editUsername.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'user',
    });
    if (activeSpace && activeSpace.space_type === 'couple' && editPartnerName.trim()) {
      updateSpace(activeSpace.id, { partner_name: editPartnerName.trim() });
    }
    setShowEditProfile(false);
  };

  return (
    <>
      <header className="sticky top-0 z-20 bg-[#F4F6F8]/80 backdrop-blur-lg pt-safe px-6 pb-2">
        <div className="max-w-md mx-auto flex items-center justify-between">
          {/* Calm, refined greeting */}
          <div>
            <h1 className="text-xl font-extrabold text-[#111315] tracking-tight">
              Hello, {currentUser.full_name?.split(' ')[0] || 'Brian'}
            </h1>
            <button
              onClick={() => setShowSpaceSheet(true)}
              className="flex items-center gap-1 text-xs font-semibold text-[#00BA88] hover:text-[#009b70] transition-colors"
            >
              <MapPin className="w-3 h-3 stroke-[2.5]" />
              <span>
                {activeSpaceId === 'all'
                  ? 'Unified Radar'
                  : activeSpace?.name || 'My Space'}
              </span>
              <ChevronDown className="w-3 h-3 stroke-[2.5]" />
            </button>
          </div>

          {/* Right: Actions & Partner Story Avatar */}
          <div className="flex items-center gap-2">
            {!isAuthenticated && (
              <button
                onClick={() => {
                  setAuthMode('signup');
                  setShowAuthModal(true);
                }}
                className="px-3.5 py-1.5 rounded-full bg-[#181A1D] text-white text-[11px] font-bold shadow-soft active:scale-95 transition-transform"
              >
                Sign In
              </button>
            )}

            <button
              onClick={() => setShowSpaceSheet(true)}
              className="flex items-center gap-2 group active:scale-95 transition-transform"
            >
              {streakCount > 0 && (
                <span className="flex items-center gap-1 text-xs font-bold text-[#FF3B69] bg-white px-2.5 py-1 rounded-full shadow-card border border-black/[0.02]">
                  <Flame className="w-3.5 h-3.5 fill-[#FF3B69]" />
                  {streakCount}
                </span>
              )}

              <div className="relative">
                <div className="w-10 h-10 rounded-full bg-[#181A1D] text-white flex items-center justify-center font-bold text-sm shadow-soft ring-2 ring-white">
                  {activeSpace?.partner_name ? activeSpace.partner_name[0] : currentUser.username[0].toUpperCase()}
                </div>
                <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full ring-2 ring-white ${isAuthenticated ? 'bg-[#00BA88]' : 'bg-[#A3AAB8]'}`} />
              </div>
            </button>
          </div>
        </div>
      </header>

      {/* SPACE & ACCOUNT SHEET */}
      {showSpaceSheet && (
        <div className="fixed inset-0 z-[70] bg-black/40 backdrop-blur-sm flex flex-col justify-end p-4 pb-12">
          <div className="absolute inset-0" onClick={() => { setShowSpaceSheet(false); setShowAddSpace(false); }} />

          <div className="relative bg-white rounded-[32px] p-6 max-w-md w-full mx-auto shadow-2xl space-y-4">
            <div className="w-12 h-1.5 rounded-full bg-[#EAECEF] mx-auto -mt-2 mb-2" />

            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[#111315]">Spaces & Settings</h3>
                <p className="text-xs text-[#7E8695]">Manage your shared and personal spaces</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => { setShowEditProfile(!showEditProfile); setShowAddSpace(false); }}
                  className="text-xs font-bold text-[#7E8695] hover:text-[#111315]"
                >
                  {showEditProfile ? 'Close' : 'Profile'}
                </button>
                <button
                  onClick={() => { setShowAddSpace(!showAddSpace); setShowEditProfile(false); }}
                  className="text-xs font-bold text-[#00BA88] hover:underline"
                >
                  {showAddSpace ? 'Cancel' : '+ Space'}
                </button>
              </div>
            </div>

            {/* Quick Share Link & Pair Code Section */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={handleCopyBooking}
                className="p-3 rounded-2xl bg-[#F9FAFB] border border-[#EAECEF] text-left hover:bg-[#F4F6F8] transition-all"
              >
                <div className="text-[10px] font-bold text-[#7E8695] uppercase">Booking Link</div>
                <div className="text-xs font-bold text-[#111315] mt-0.5 flex items-center gap-1">
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-[#00BA88]" /> : <Share2 className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? 'Copied!' : 'Share Shield'}</span>
                </div>
              </button>

              {activeSpace?.invite_code && (
                <button
                  onClick={() => handleCopyPairCode(activeSpace.invite_code!)}
                  className="p-3 rounded-2xl bg-[#F9FAFB] border border-[#EAECEF] text-left hover:bg-[#F4F6F8] transition-all"
                >
                  <div className="text-[10px] font-bold text-[#7E8695] uppercase">Partner Code</div>
                  <div className="text-xs font-bold font-mono text-[#00BA88] mt-0.5 flex items-center gap-1">
                    {copiedPairCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5 text-[#7E8695]" />}
                    <span>{copiedPairCode ? 'Copied' : activeSpace.invite_code}</span>
                  </div>
                </button>
              )}
            </div>

            {showEditProfile ? (
              <form onSubmit={handleSaveProfile} className="space-y-3 pt-2 border-t border-[#F4F6F8]">
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Your Name</label>
                  <input
                    type="text"
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2.5 text-xs text-[#111315] focus:outline-none"
                    placeholder="Your name"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Booking Handle</label>
                  <input
                    type="text"
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2.5 text-xs text-[#111315] focus:outline-none font-mono"
                    placeholder="username"
                    required
                  />
                </div>
                {activeSpace?.space_type === 'couple' && (
                  <div>
                    <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Partner's Name</label>
                    <input
                      type="text"
                      value={editPartnerName}
                      onChange={(e) => setEditPartnerName(e.target.value)}
                      className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2.5 text-xs text-[#111315] focus:outline-none"
                      placeholder="Partner name"
                    />
                  </div>
                )}
                <button
                  type="submit"
                  className="w-full py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98 transition-transform shadow-lg"
                >
                  Save Profile
                </button>
              </form>
            ) : showAddSpace ? (
              <form onSubmit={handleCreateSpaceSubmit} className="space-y-3 pt-2 border-t border-[#F4F6F8]">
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
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                  required
                />

                {newSpaceType === 'couple' && (
                  <input
                    type="text"
                    placeholder="Partner's name (e.g. Sarah)"
                    value={newPartnerName}
                    onChange={(e) => setNewPartnerName(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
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
              <div className="space-y-2 pt-2 border-t border-[#F4F6F8]">
                <button
                  onClick={() => { setActiveSpaceId('all'); setShowSpaceSheet(false); }}
                  className={`w-full flex items-center justify-between p-3.5 rounded-2xl border transition-all ${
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
                    className={`w-full flex items-center justify-between p-3.5 rounded-2xl border transition-all ${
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

            {/* Account & Sync Status Banner */}
            {!isAuthenticated ? (
              <div className="p-4 rounded-2xl bg-[#E6F8F3] border border-[#00BA88]/20 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-[#111315]">Sync Across Devices</div>
                  <div className="text-[11px] text-[#7E8695] mt-0.5">Sign up with Email or WhatsApp</div>
                </div>
                <button
                  onClick={() => {
                    setShowSpaceSheet(false);
                    setAuthMode('signup');
                    setShowAuthModal(true);
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-[#181A1D] text-white text-xs font-bold shrink-0 active:scale-95 transition-transform"
                >
                  Join / Sign In
                </button>
              </div>
            ) : (
              <div className="p-3.5 rounded-2xl bg-[#F9FAFB] border border-[#EAECEF] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-[#00BA88]" />
                  <div>
                    <div className="text-xs font-bold text-[#111315]">Verified Account</div>
                    <div className="text-[10px] text-[#7E8695]">{currentUser.full_name} (@{currentUser.username})</div>
                  </div>
                </div>
                <button
                  onClick={() => signOut()}
                  className="px-3 py-1 rounded-full bg-[#FFF0F4] text-[#FF3B69] text-xs font-bold hover:bg-[#ffe3eb] active:scale-95 transition-all flex items-center gap-1"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* AUTH MODAL (Email & WhatsApp Verification) */}
      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        initialMode={authMode}
      />
    </>
  );
}
