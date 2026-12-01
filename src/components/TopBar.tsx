'use client';

import React, { useState } from 'react';
import { useSynk } from '@/lib/store';
import { 
  Users, 
  ChevronDown, 
  Check, 
  Flame, 
  Copy, 
  LogOut, 
  UserCheck, 
  X,
  Share2,
  Search,
  AlertCircle,
  Bell
} from 'lucide-react';
import type { MobileTab } from './BottomTabBar';

interface TopBarProps {
  activeTab?: MobileTab;
  onOpenNotifications?: () => void;
}

export function TopBar({ activeTab, onOpenNotifications }: TopBarProps = {}) {
  const { 
    spaces, 
    activeSpaceId, 
    setActiveSpaceId, 
    activeSpace, 
    streakCount, 
    currentUser, 
    updateUser, 
    updateSpace, 
    createSpace, 
    isAuthenticated, 
    signOut,
    pendingInvites,
    acceptSpaceInvite,
    declineSpaceInvite,
    leaveSpace,
    joinSpaceByCode,
    inviteUserByUsername,
    getSpacePartnerName,
    activePartnerName,
    spaceMembers,
    unreadNotificationCount
  } = useSynk();

  // Modals & Sheets
  const [showProfileSheet, setShowProfileSheet] = useState(false);
  const [showSpaceSheet, setShowSpaceSheet] = useState(false);
  const [showAddSpace, setShowAddSpace] = useState(false);
  const [showInviteSection, setShowInviteSection] = useState(false);

  // Invite & Join Code state
  const [inviteActionError, setInviteActionError] = useState<string | null>(null);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinCodeStatus, setJoinCodeStatus] = useState<{ text: string; isError?: boolean } | null>(null);
  const [leavingSpaceId, setLeavingSpaceId] = useState<string | null>(null);
  const [leaveSpaceError, setLeaveSpaceError] = useState<string | null>(null);

  // Username Invite state
  const [searchUsername, setSearchUsername] = useState('');
  const [isSearchingUser, setIsSearchingUser] = useState(false);
  const [userSearchResults, setUserSearchResults] = useState<{ id: string; username: string; full_name: string | null }[]>([]);
  const [inviteStatusMessage, setInviteStatusMessage] = useState<{ text: string; isError?: boolean } | null>(null);

  // Profile Edit fields
  const [editFullName, setEditFullName] = useState(currentUser.full_name || '');
  const [editUsername, setEditUsername] = useState(currentUser.username || '');
  const [editPartnerName, setEditPartnerName] = useState(activeSpace?.partner_name || '');
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // New Space fields
  const [newSpaceName, setNewSpaceName] = useState('');
  const [newSpaceType, setNewSpaceType] = useState<'couple' | 'circle'>('couple');
  const [newPartnerName, setNewPartnerName] = useState('');
  
  // Clipboard state
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedPairCode, setCopiedPairCode] = useState(false);

  const handleAcceptInvite = async (id: string) => {
    setInviteActionError(null);
    const res = await acceptSpaceInvite(id);
    if (!res.success) {
      setInviteActionError(res.message || 'Failed to accept invitation.');
    }
  };

  const handleDeclineInvite = async (id: string) => {
    setInviteActionError(null);
    const res = await declineSpaceInvite(id);
    if (!res.success) {
      setInviteActionError(res.message || 'Failed to decline invitation.');
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = joinCodeInput.trim().toUpperCase();
    if (!clean) return;
    setJoinCodeStatus(null);
    const res = await joinSpaceByCode(clean);
    if (res.success) {
      setJoinCodeStatus({ text: res.message || 'Joined space successfully!', isError: false });
      setJoinCodeInput('');
      setTimeout(() => setJoinCodeStatus(null), 3000);
    } else {
      setJoinCodeStatus({ text: res.message || 'Invalid or expired code.', isError: true });
    }
  };

  const handleLeaveSpace = async (spaceId: string) => {
    setLeaveSpaceError(null);
    setLeavingSpaceId(spaceId);
    const res = await leaveSpace(spaceId);
    setLeavingSpaceId(null);
    if (!res.success) {
      setLeaveSpaceError(res.message || 'Failed to leave space.');
    }
  };

  const handleSearchUsers = async (query: string) => {
    setSearchUsername(query);
    setInviteStatusMessage(null);
    const clean = query.trim().replace(/^@/, '');
    if (clean.length < 2) {
      setUserSearchResults([]);
      return;
    }
    setIsSearchingUser(true);
    try {
      const res = await fetch(`/api/users/search?q=${encodeURIComponent(clean)}`);
      const data = await res.json();
      setUserSearchResults(data.users || []);
    } catch {
      setUserSearchResults([]);
    } finally {
      setIsSearchingUser(false);
    }
  };

  const handleSendInvite = async (targetUsername: string) => {
    const spaceToInvite = activeSpaceId !== 'all' ? activeSpaceId : spaces[0]?.id;
    if (!spaceToInvite) return;

    setInviteStatusMessage(null);
    const res = await inviteUserByUsername(targetUsername, spaceToInvite);
    if (res.success) {
      setInviteStatusMessage({ text: res.message, isError: false });
      setSearchUsername('');
      setUserSearchResults([]);
    } else {
      setInviteStatusMessage({ text: res.message, isError: true });
    }
  };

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
    if (!newSpaceName.trim()) return;
    createSpace(newSpaceName.trim(), newSpaceType, newPartnerName.trim() || undefined);
    setNewSpaceName('');
    setNewPartnerName('');
    setShowAddSpace(false);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaveSuccess(false);
    const res = await updateUser({
      full_name: editFullName.trim() || null,
      username: editUsername,
    });
    if (!res.success) {
      setSaveError(res.message || 'Could not save your profile.');
      return;
    }
    if (activeSpace && activeSpace.space_type === 'couple' && editPartnerName.trim()) {
      const spaceRes = await updateSpace(activeSpace.id, { partner_name: editPartnerName.trim() });
      if (!spaceRes.success) {
        setSaveError(spaceRes.message || 'Could not update the partner name.');
        return;
      }
    }
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  const userInitial = currentUser.full_name 
    ? currentUser.full_name[0].toUpperCase() 
    : (currentUser.username ? currentUser.username[0].toUpperCase() : 'U');

  return (
    <>
      {/* PENDING INVITES BANNER */}
      {pendingInvites.length > 0 && (
        <div className="bg-[#E6F8F3] border-b border-[#00BA88]/20 px-5 py-2.5 shrink-0">
          <div className="max-w-md mx-auto space-y-2">
            {inviteActionError && (
              <div className="p-2 rounded-xl bg-[#FFF0F4] text-[#FF3B69] text-xs font-semibold">
                {inviteActionError}
              </div>
            )}
            {pendingInvites.map((invite) => (
              <div
                key={invite.id}
                className="flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-extrabold text-[#00BA88]">Invite: </span>
                  <span className="font-bold text-[#111315]">
                    {invite.partner_name || 'A friend'} invited you to join &ldquo;{invite.name}&rdquo;
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => handleAcceptInvite(invite.id)}
                    className="px-3 py-1 rounded-full bg-[#00BA88] text-white font-bold active:scale-95 shadow-sm"
                  >
                    Accept
                  </button>
                  <button
                    onClick={() => handleDeclineInvite(invite.id)}
                    className="px-2.5 py-1 rounded-full bg-white text-[#7E8695] font-bold border border-black/[0.04] active:scale-95"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <header className="sticky top-0 z-20 bg-[#F4F6F8]/80 backdrop-blur-lg pt-safe px-5 sm:px-6 pb-2 shrink-0">
        <div className="max-w-md mx-auto flex items-center justify-between">
          {/* Left: Greeting & Active Space Selector */}
          <div>
            <h1 className="text-xl font-extrabold text-[#111315] tracking-tight">
              Hello, {currentUser.full_name?.split(' ')[0] || 'Brian'}
            </h1>
            <button
              onClick={() => {
                setShowAddSpace(false);
                setShowInviteSection(false);
                setShowSpaceSheet(true);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#00BA88] hover:text-[#009b70] transition-colors mt-0.5"
              title="Switch Space"
            >
              <Users className="w-3.5 h-3.5" />
              <span>
                {activeSpaceId === 'all'
                  ? 'All Spaces'
                  : activeSpace?.name || 'My Space'}
              </span>
              <ChevronDown className="w-3 h-3 stroke-[2.5]" />
            </button>
          </div>

          {/* Right: Streak, Notifications & Profile Avatar */}
          <div className="flex items-center gap-2">
            {streakCount > 0 && (
              <span className="flex items-center gap-1 text-xs font-bold text-[#FF3B69] bg-white px-2.5 py-1 rounded-full shadow-card border border-black/[0.02]">
                <Flame className="w-3.5 h-3.5 fill-[#FF3B69]" />
                {streakCount}
              </span>
            )}

            {onOpenNotifications && (
              <button
                type="button"
                onClick={onOpenNotifications}
                className={`relative w-10 h-10 rounded-full flex items-center justify-center transition-all active:scale-95 ${
                  activeTab === 'notifications'
                    ? 'bg-[#181A1D] text-white shadow-soft ring-2 ring-white'
                    : 'bg-white text-[#111315] shadow-card border border-black/[0.03] hover:bg-[#FAFAFB]'
                }`}
                title="Notifications"
                aria-label="Notifications"
              >
                <Bell className={`w-[18px] h-[18px] ${activeTab === 'notifications' ? 'stroke-[2.4]' : 'stroke-[2]'}`} />
                {unreadNotificationCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF3B69] text-white text-[10px] font-extrabold flex items-center justify-center ring-2 ring-[#F4F6F8]">
                    {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                  </span>
                )}
              </button>
            )}

            {/* Profile Icon: Clicking this ONLY opens Profile Info & Settings */}
            <button
              onClick={() => {
                setEditFullName(currentUser.full_name || '');
                setEditUsername(currentUser.username || '');
                setEditPartnerName(activeSpace?.partner_name || '');
                setSaveSuccess(false);
                setShowProfileSheet(true);
              }}
              className="flex items-center gap-2 group active:scale-95 transition-transform"
              title="Profile & Settings"
            >
              <div className="relative">
                <div className="w-10 h-10 rounded-full bg-[#181A1D] text-white flex items-center justify-center font-bold text-sm shadow-soft ring-2 ring-white">
                  {userInitial}
                </div>
                <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full ring-2 ring-white ${isAuthenticated ? 'bg-[#00BA88]' : 'bg-[#A3AAB8]'}`} />
              </div>
            </button>
          </div>
        </div>
      </header>

      {/* ======================================================== */}
      {/* 1. DEDICATED PROFILE & SETTINGS SHEET (ONLY Profile Info) */}
      {/* ======================================================== */}
      {showProfileSheet && (
        <div className="fixed inset-0 z-[75] bg-black/50 backdrop-blur-sm flex flex-col justify-end p-3 sm:p-4 pb-4 sm:pb-12 overflow-y-auto">
          <div className="absolute inset-0" onClick={() => setShowProfileSheet(false)} />

          <div className="relative bg-white rounded-[32px] p-5 sm:p-6 max-w-md w-full mx-auto shadow-2xl space-y-5 border border-black/[0.03] max-h-[85dvh] overflow-y-auto overscroll-contain my-auto sm:my-0">
            {/* Top Drag Handle & Close */}
            <div className="flex items-center justify-between -mt-1">
              <div className="w-12 h-1.5 rounded-full bg-[#EAECEF]" />
              <button
                onClick={() => setShowProfileSheet(false)}
                className="p-1.5 rounded-full text-[#A3AAB8] hover:text-[#111315] hover:bg-[#F4F6F8] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Profile Info Card */}
            <div className="flex items-center gap-4 p-4 rounded-2xl bg-[#F9FAFB] border border-[#EAECEF]">
              <div className="w-14 h-14 rounded-2xl bg-[#181A1D] text-white flex items-center justify-center text-xl font-black shadow-soft shrink-0">
                {userInitial}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-base font-extrabold text-[#111315] truncate">
                    {currentUser.full_name || 'Synk User'}
                  </h3>
                  {isAuthenticated && (
                    <UserCheck className="w-4 h-4 text-[#00BA88] shrink-0" />
                  )}
                </div>
                <p className="text-xs text-[#7E8695] font-mono truncate">
                  @{currentUser.username || 'user'}
                </p>
                <div className="mt-1">
                  {isAuthenticated ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#00BA88] bg-[#E6F8F3] px-2 py-0.5 rounded-full">
                      Verified Session Active
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#7E8695] bg-white px-2 py-0.5 rounded-full border border-black/[0.05]">
                      Guest / Local Mode
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Share Schedule Link */}
            <div className="p-3.5 rounded-2xl bg-[#F9FAFB] border border-[#EAECEF] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-bold text-[#7E8695] uppercase">Share Your Schedule</div>
                <div className="text-xs text-[#111315] font-medium truncate mt-0.5">
                  Let friends see when you are free
                </div>
              </div>
              <button
                onClick={handleCopyBooking}
                className="px-3.5 py-1.5 rounded-full bg-white text-[#111315] text-xs font-bold shadow-sm border border-black/[0.04] flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-[#00BA88]" /> : <Share2 className="w-3.5 h-3.5 text-[#7E8695]" />}
                <span>{copiedLink ? 'Copied' : 'Share Link'}</span>
              </button>
            </div>

            {/* Profile Settings Form */}
            <form onSubmit={handleSaveProfile} className="space-y-3 pt-1 border-t border-[#F4F6F8]">
              <div className="text-xs font-bold text-[#111315] uppercase tracking-wider text-[#7E8695]">
                Profile Settings
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                  Your Full Name
                </label>
                <input
                  type="text"
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] focus:outline-none font-medium"
                  placeholder="e.g. Brian Wanjiku"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                  Username
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-3 text-xs font-mono text-[#7E8695]">@</span>
                  <input
                    type="text"
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl pl-8 pr-4 py-3 text-xs text-[#111315] focus:outline-none font-mono"
                    placeholder="brian"
                    required
                  />
                </div>
              </div>

              {activeSpace && activeSpace.space_type === 'couple' && (
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                    Partner&apos;s Name
                  </label>
                  {spaceMembers.some((m) => m.space_id === activeSpace.id && m.user_id !== currentUser.id) ? (
                    <div className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] font-medium flex items-center justify-between">
                      <span>{activePartnerName}</span>
                      <span className="text-[10px] font-bold text-[#00BA88] bg-[#E6F8F3] px-2 py-0.5 rounded-full">
                        Connected
                      </span>
                    </div>
                  ) : (
                    <>
                      <input
                        type="text"
                        value={editPartnerName}
                        onChange={(e) => setEditPartnerName(e.target.value)}
                        className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] focus:outline-none font-medium"
                        placeholder="Partner name"
                      />
                      <p className="text-[10px] text-[#A3AAB8] mt-1">
                        Fallback label until your partner joins. Once they join, their verified name is shown.
                      </p>
                    </>
                  )}
                </div>
              )}

              {saveSuccess && (
                <div className="p-2.5 rounded-xl bg-[#E6F8F3] text-[#00BA88] text-xs font-bold flex items-center justify-center gap-1.5">
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                  <span>Profile updated successfully!</span>
                </div>
              )}

              {saveError && (
                <div className="p-3 rounded-2xl bg-[#FFF0F4] text-[#FF3B69] text-xs font-semibold">
                  {saveError}
                </div>
              )}

              <button
                type="submit"
                className="w-full py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98 transition-transform shadow-lg"
              >
                Save Profile Changes
              </button>
            </form>

            {/* Account / Sign Out Section */}
            <div className="pt-2 border-t border-[#F4F6F8]">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileSheet(false);
                    signOut();
                  }}
                  className="w-full py-3 rounded-2xl bg-[#FFF0F4] text-[#FF3B69] font-bold text-xs flex items-center justify-center gap-1.5 active:scale-98 transition-transform hover:bg-[#ffe2ea]"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out of Synk</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 2. DEDICATED SPACES SHEET (Triggered by Space Selector) */}
      {/* ======================================================== */}
      {showSpaceSheet && (
        <div className="fixed inset-0 z-[70] bg-black/40 backdrop-blur-sm flex flex-col justify-end p-3 sm:p-4 pb-4 sm:pb-12 overflow-y-auto">
          <div className="absolute inset-0" onClick={() => { setShowSpaceSheet(false); setShowAddSpace(false); }} />

          <div className="relative bg-white rounded-[32px] p-5 sm:p-6 max-w-md w-full mx-auto shadow-2xl space-y-4 max-h-[85dvh] overflow-y-auto overscroll-contain my-auto sm:my-0">
            <div className="w-12 h-1.5 rounded-full bg-[#EAECEF] mx-auto -mt-2 mb-2" />

            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[#111315]">Your Spaces</h3>
                <p className="text-xs text-[#7E8695]">Switch spaces or invite people by username</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setShowInviteSection(!showInviteSection);
                    setShowAddSpace(false);
                  }}
                  className="text-xs font-bold text-[#00BA88] hover:underline"
                >
                  {showInviteSection ? 'Cancel' : '+ Add Person'}
                </button>
                <button
                  onClick={() => {
                    setShowAddSpace(!showAddSpace);
                    setShowInviteSection(false);
                  }}
                  className="text-xs font-bold text-[#111315] hover:underline"
                >
                  {showAddSpace ? 'Cancel' : '+ New Space'}
                </button>
              </div>
            </div>

            {/* Invite by Username Section */}
            {showInviteSection && (
              <div className="p-3.5 rounded-2xl bg-[#F9FAFB] border border-[#EAECEF] space-y-3">
                <div>
                  <div className="text-xs font-bold text-[#111315]">
                    Invite to &ldquo;{activeSpace?.name || 'Personal Space'}&rdquo;
                  </div>
                  <div className="text-[11px] text-[#7E8695]">
                    Enter their username or email. They can accept the request inside their app.
                  </div>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-[#7E8695] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search by username or email (e.g. maryann or mary@gmail.com)"
                    value={searchUsername}
                    onChange={(e) => handleSearchUsers(e.target.value)}
                    className="w-full bg-white rounded-xl pl-9 pr-4 py-2 text-xs text-[#111315] placeholder-[#A3AAB8] border border-[#EAECEF] focus:outline-none"
                  />
                </div>

                {isSearchingUser && (
                  <div className="text-xs text-[#7E8695] text-center py-1">Searching...</div>
                )}

                {userSearchResults.length > 0 && (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {userSearchResults.map((u) => (
                      <div
                        key={u.id}
                        className="p-2 rounded-xl bg-white border border-[#EAECEF] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#111315] truncate">
                            {u.full_name || u.username}
                          </div>
                          <div className="text-[10px] text-[#7E8695] truncate">
                            @{u.username}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSendInvite(u.username)}
                          className="px-3 py-1 rounded-full bg-[#00BA88] text-white text-[11px] font-bold active:scale-95 transition-transform shrink-0"
                        >
                          Send Invite
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {inviteStatusMessage && (
                  <div className={`p-2.5 rounded-xl text-xs font-bold ${
                    inviteStatusMessage.isError ? 'bg-[#FFF0F4] text-[#FF3B69]' : 'bg-[#E6F8F3] text-[#00BA88]'
                  }`}>
                    {inviteStatusMessage.text}
                  </div>
                )}

                {searchUsername.trim().length >= 2 && userSearchResults.length === 0 && !isSearchingUser && (
                  searchUsername.includes('@') ? (
                    <button
                      type="button"
                      onClick={() => handleSendInvite(searchUsername)}
                      className="w-full py-2.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-95 shadow-sm"
                    >
                      Send Invite to {searchUsername.trim()}
                    </button>
                  ) : (
                    <div className="p-3 rounded-2xl bg-[#FFF8E7] border border-[#FDE68A] text-left space-y-1">
                      <div className="text-xs font-bold text-[#92400E]">
                        That username does not exist.
                      </div>
                      <p className="text-[11px] text-[#78350F] leading-relaxed">
                        Try searching by their email address to connect easily. If they have an account, you can connect directly.
                      </p>
                    </div>
                  )
                )}
              </div>
            )}

            {/* Partner Pair Code (Only shown in Spaces Sheet) */}
            {activeSpace?.invite_code && (
              <div className="p-3 rounded-2xl bg-[#F9FAFB] border border-[#EAECEF] flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold text-[#7E8695] uppercase">Partner Pairing Code</div>
                  <div className="text-xs font-bold font-mono text-[#00BA88] mt-0.5">
                    {activeSpace.invite_code}
                  </div>
                </div>
                <button
                  onClick={() => handleCopyPairCode(activeSpace.invite_code!)}
                  className="px-2.5 py-1 rounded-full bg-white text-xs font-bold border border-black/[0.04] flex items-center gap-1 active:scale-95"
                >
                  {copiedPairCode ? <Check className="w-3 h-3 text-[#00BA88]" /> : <Copy className="w-3 h-3 text-[#7E8695]" />}
                  <span>{copiedPairCode ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            )}

            {/* Join Space with Code */}
            <form onSubmit={handleJoinByCode} className="p-3 rounded-2xl bg-[#F9FAFB] border border-[#EAECEF] space-y-2">
              <div className="text-xs font-bold text-[#111315]">Join with Code</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Enter 6-char code"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  className="flex-1 bg-white rounded-xl px-3 py-2 text-xs font-mono text-[#111315] uppercase tracking-wider placeholder-[#A3AAB8] border border-[#EAECEF] focus:outline-none"
                  maxLength={12}
                />
                <button
                  type="submit"
                  disabled={!joinCodeInput.trim()}
                  className="px-4 py-2 rounded-xl bg-[#181A1D] text-white text-xs font-bold active:scale-95 disabled:opacity-50 shadow-sm"
                >
                  Join
                </button>
              </div>
              {joinCodeStatus && (
                <div className={`p-2 rounded-xl text-xs font-bold ${
                  joinCodeStatus.isError ? 'bg-[#FFF0F4] text-[#FF3B69]' : 'bg-[#E6F8F3] text-[#00BA88]'
                }`}>
                  {joinCodeStatus.text}
                </div>
              )}
            </form>

            {leaveSpaceError && (
              <div className="p-2.5 rounded-xl bg-[#FFF0F4] text-[#FF3B69] text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{leaveSpaceError}</span>
              </div>
            )}

            {showAddSpace ? (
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
                    placeholder="Partner name (e.g. Sarah)"
                    value={newPartnerName}
                    onChange={(e) => setNewPartnerName(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                  />
                )}

                <button
                  type="submit"
                  className="w-full py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98 transition-transform shadow-lg"
                >
                  Create Space
                </button>
              </form>
            ) : (
              <div className="space-y-2 pt-1">
                <button
                  onClick={() => { setActiveSpaceId('all'); setShowSpaceSheet(false); }}
                  className={`w-full flex items-center justify-between p-3.5 rounded-2xl border transition-all ${
                    activeSpaceId === 'all'
                      ? 'bg-[#E6F8F3] border-[#00BA88]/40 shadow-sm'
                      : 'bg-[#F9FAFB] border-transparent hover:bg-[#F4F6F8]'
                  }`}
                >
                  <div className="text-left">
                    <div className="text-sm font-bold text-[#111315]">All Spaces (Everything)</div>
                    <div className="text-xs text-[#7E8695]">See all plans and items across every space</div>
                  </div>
                  {activeSpaceId === 'all' && <Check className="w-5 h-5 text-[#00BA88] stroke-[2.5]" />}
                </button>

                {spaces.map((s) => (
                  <div
                    key={s.id}
                    className={`w-full flex items-center justify-between p-3.5 rounded-2xl border transition-all ${
                      activeSpaceId === s.id
                        ? 'bg-[#E6F8F3] border-[#00BA88]/40 shadow-sm'
                        : 'bg-[#F9FAFB] border-transparent hover:bg-[#F4F6F8]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => { setActiveSpaceId(s.id); setShowSpaceSheet(false); }}
                      className="text-left flex-1 min-w-0"
                    >
                      <div className="text-sm font-bold text-[#111315] truncate">{s.name}</div>
                      <div className="text-xs text-[#7E8695] truncate">
                        {s.space_type === 'couple'
                          ? `Shared with ${getSpacePartnerName(s) || 'Partner'}`
                          : s.space_type === 'personal'
                          ? 'Private solo space'
                          : 'Group circle'}
                      </div>
                    </button>
                    <div className="flex items-center gap-2 shrink-0 ml-2">
                      {s.space_type !== 'personal' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleLeaveSpace(s.id);
                          }}
                          disabled={leavingSpaceId === s.id}
                          className="text-[11px] font-bold text-[#FF3B69] hover:bg-[#FFF0F4] px-2.5 py-1 rounded-full transition-colors active:scale-95"
                        >
                          {leavingSpaceId === s.id ? 'Leaving...' : 'Leave'}
                        </button>
                      )}
                      {activeSpaceId === s.id && <Check className="w-5 h-5 text-[#00BA88] stroke-[2.5]" />}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

    </>
  );
}
