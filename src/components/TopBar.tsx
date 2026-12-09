'use client';

import React, { useState } from 'react';
import { useSynk } from '@/lib/store';
import { 
  Users, 
  ChevronDown, 
  Check, 
  LogOut, 
  UserCheck, 
  X,
  Share2,
  Bell,
  Compass
} from 'lucide-react';
import type { MobileTab } from './BottomTabBar';
import { SpacesManagerModal } from './SpacesManagerModal';
import { InstallAppCard, InstallAppHeaderButton } from './PwaRegistrar';
import { AppUpdateHeaderButton, AppVersionCard } from './AppUpdatePrompt';

interface TopBarProps {
  activeTab?: MobileTab;
  onOpenNotifications?: () => void;
  onOpenAppGuide?: () => void;
  externalManageSpaceId?: string | null;
  onCloseExternalManageSpace?: () => void;
  hideBar?: boolean;
}

export function TopBar({
  activeTab,
  onOpenNotifications,
  onOpenAppGuide,
  externalManageSpaceId = null,
  onCloseExternalManageSpace,
  hideBar = false,
}: TopBarProps = {}) {
  const { 
    activeSpaceId, 
    activeSpace, 
    currentUser, 
    updateUser, 
    updateSpace, 
    isAuthenticated, 
    signOut,
    pendingInvites,
    acceptSpaceInvite,
    declineSpaceInvite,
    activePartnerName,
    spaceMembers,
    unreadNotificationCount
  } = useSynk();

  // Modals & Sheets
  const [showProfileSheet, setShowProfileSheet] = useState(false);
  const [showSpaceModal, setShowSpaceModal] = useState(false);

  // Pending invite banner error
  const [inviteActionError, setInviteActionError] = useState<string | null>(null);

  // Profile Edit fields
  const [editFullName, setEditFullName] = useState(currentUser.full_name || '');
  const [editUsername, setEditUsername] = useState(currentUser.username || '');
  const [editPartnerName, setEditPartnerName] = useState(activeSpace?.partner_name || '');
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Clipboard state
  const [copiedLink, setCopiedLink] = useState(false);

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

  const handleCopyBooking = () => {
    const url = `${window.location.origin}/book/${currentUser.username}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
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
      {!hideBar && pendingInvites.length > 0 && (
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

      {!hideBar && <header className="sticky top-0 z-20 bg-[#F4F6F8]/80 backdrop-blur-lg pt-safe px-5 sm:px-6 pb-2 shrink-0">
        <div className="max-w-md mx-auto flex items-center justify-between">
          {/* Left: Greeting & Active Space Selector */}
          <div>
            <h1 className="text-xl font-extrabold text-[#111315] tracking-tight">
              Hello, {currentUser.full_name?.split(' ')[0] || 'Brian'}
            </h1>
            <button
              onClick={() => setShowSpaceModal(true)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#00BA88] hover:text-[#009b70] transition-colors mt-0.5"
              title="Switch or Manage Space"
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

          {/* Right: App Update / Web Install / Notifications / Profile Avatar */}
          <div className="flex items-center gap-2">
            <AppUpdateHeaderButton />
            <InstallAppHeaderButton />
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
      </header>}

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

            {/* App Install (Web) or Android Update Status (Installed APK) */}
            <AppVersionCard />
            <InstallAppCard />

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

            {onOpenAppGuide && (
              <div className="p-3.5 rounded-2xl bg-[#F9FAFB] border border-[#EAECEF] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold text-[#7E8695] uppercase">App Guide</div>
                  <div className="text-xs text-[#111315] font-medium truncate mt-0.5">
                    Quick tour of spaces, plans, lists, and chat
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileSheet(false);
                    onOpenAppGuide();
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-white text-[#111315] text-xs font-bold shadow-sm border border-black/[0.04] flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform"
                >
                  <Compass className="w-3.5 h-3.5 text-[#00BA88]" />
                  <span>Open Guide</span>
                </button>
              </div>
            )}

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
      {/* 2. DEDICATED SPACES MANAGER & SWITCHER MODAL             */}
      {/* ======================================================== */}
      <SpacesManagerModal
        isOpen={showSpaceModal || Boolean(externalManageSpaceId)}
        initialMode={externalManageSpaceId ? 'manage' : 'switch'}
        initialManageSpaceId={externalManageSpaceId || null}
        onClose={() => {
          setShowSpaceModal(false);
          onCloseExternalManageSpace?.();
        }}
      />
    </>
  );
}
