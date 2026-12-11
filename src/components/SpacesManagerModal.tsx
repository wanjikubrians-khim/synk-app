'use client';

import React, { useEffect, useState } from 'react';
import { useSynk } from '@/lib/store';
import { Space } from '@/types';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  Copy,
  Edit3,
  Home,
  KeyRound,
  LayoutGrid,
  LogOut,
  Plus,
  Search,
  Settings,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { createWhatsAppShareUrl } from '@/lib/whatsapp';
import { WhatsAppIcon } from './icons/WhatsAppIcon';
import { SPACE_PAGE_OPTIONS, normalizeHiddenPages, toggleHiddenPage } from '@/lib/space-pages';
import type { SpacePage } from '@/types';

export type SpacesModalMode = 'switch' | 'create' | 'join' | 'manage';

interface SpacesManagerModalProps {
  isOpen: boolean;
  initialMode?: SpacesModalMode;
  initialManageSpaceId?: string | null;
  onClose: () => void;
}

export function SpacesManagerModal({
  isOpen,
  initialMode = 'switch',
  initialManageSpaceId = null,
  onClose,
}: SpacesManagerModalProps) {
  const {
    spaces,
    spaceMembers,
    activeSpaceId,
    setActiveSpaceId,
    defaultSpaceId,
    setDefaultSpaceId,
    currentUser,
    getSpacePartnerName,
    createSpace,
    updateSpace,
    deleteSpace,
    leaveSpace,
    removeSpaceMember,
    joinSpaceByCode,
    inviteUserByUsername,
    refreshSpaces,
  } = useSynk();

  const [mode, setMode] = useState<SpacesModalMode>(initialMode);
  const [managingSpaceId, setManagingSpaceId] = useState<string | null>(initialManageSpaceId);
  const [openedDirectlyToManage, setOpenedDirectlyToManage] = useState<boolean>(
    initialMode === 'manage'
  );

  // Sync mode when modal opens or external target changes
  const [prevOpenKey, setPrevOpenKey] = useState<string>('');
  const openKey = isOpen ? `${initialMode}:${initialManageSpaceId || ''}` : '';
  if (openKey !== prevOpenKey) {
    setPrevOpenKey(openKey);
    if (isOpen) {
      setMode(initialMode);
      setManagingSpaceId(initialManageSpaceId);
      setOpenedDirectlyToManage(initialMode === 'manage');
    }
  }

  useEffect(() => {
    if (isOpen) {
      void refreshSpaces();
    }
  }, [isOpen, refreshSpaces]);

  // Create Space (2-step) state
  const [newSpaceType, setNewSpaceType] = useState<'couple' | 'circle'>('couple');
  const [newSpaceName, setNewSpaceName] = useState('');
  const [newPartnerName, setNewPartnerName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [createdSpace, setCreatedSpace] = useState<Space | null>(null);

  // Join by Code state
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [isJoining, setIsJoining] = useState(false);
  const [joinStatus, setJoinStatus] = useState<{ text: string; isError?: boolean } | null>(null);

  // Manage Space: rename state
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameInput, setRenameInput] = useState('');
  const [renameStatus, setRenameStatus] = useState<{ text: string; isError?: boolean } | null>(null);
  const [isSavingRename, setIsSavingRename] = useState(false);
  const [pagesStatus, setPagesStatus] = useState<{ text: string; isError?: boolean } | null>(null);
  const [savingPage, setSavingPage] = useState<SpacePage | null>(null);

  // Manage Space: member / space action state
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [isLeavingOrDeleting, setIsLeavingOrDeleting] = useState(false);

  // Shared Invite People state (used in both Create Step 2 and Manage Space)
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<
    { id: string; username: string; full_name: string | null }[]
  >([]);
  const [inviteStatus, setInviteStatus] = useState<{ text: string; isError?: boolean } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [defaultNotice, setDefaultNotice] = useState<string | null>(null);

  if (!isOpen) return null;

  const resetSubForms = () => {
    setSearchQuery('');
    setSearchResults([]);
    setInviteStatus(null);
    setActionError(null);
    setIsRenaming(false);
    setRenameStatus(null);
    setJoinStatus(null);
    setCreatedSpace(null);
    setNewSpaceName('');
    setNewPartnerName('');
    setCopiedCode(false);
    setDefaultNotice(null);
  };

  const handleSetDefault = (spaceId: string, label: string) => {
    setDefaultSpaceId(spaceId);
    setDefaultNotice(`"${label}" will now open by default.`);
    setTimeout(() => setDefaultNotice(null), 2600);
  };

  const handleClose = () => {
    resetSubForms();
    onClose();
  };

  const openManageFor = (spaceId: string) => {
    resetSubForms();
    setManagingSpaceId(spaceId);
    setOpenedDirectlyToManage(false);
    setMode('manage');
  };

  const openCreateMode = () => {
    resetSubForms();
    setNewSpaceType('couple');
    setMode('create');
  };

  const openJoinMode = () => {
    resetSubForms();
    setJoinCodeInput('');
    setMode('join');
  };

  const handleSearchUsers = async (query: string) => {
    setSearchQuery(query);
    setInviteStatus(null);
    const clean = query.trim().replace(/^@/, '');
    if (clean.length < 2) {
      setSearchResults([]);
      return;
    }
    setIsSearching(true);
    try {
      const res = await fetch(`/api/users/search?q=${encodeURIComponent(clean)}`);
      const data = await res.json();
      setSearchResults(data.users || []);
    } catch {
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSendInvite = async (spaceId: string, identifier: string) => {
    setInviteStatus(null);
    const res = await inviteUserByUsername(identifier, spaceId);
    if (res.success) {
      setInviteStatus({ text: res.message, isError: false });
      setSearchQuery('');
      setSearchResults([]);
    } else {
      setInviteStatus({ text: res.message, isError: true });
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleShareCodeWhatsApp = (space: Space) => {
    if (!space.invite_code) return;
    const text = `Join my space "${space.name}" on Synk! Open Synk, tap your space name at the top, choose "Join with Code", and enter: ${space.invite_code}`;
    window.open(createWhatsAppShareUrl(text), '_blank');
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSpaceName.trim() || isCreating) return;
    setIsCreating(true);
    setActionError(null);
    try {
      const created = await createSpace(
        newSpaceName.trim(),
        newSpaceType,
        newSpaceType === 'couple' ? newPartnerName.trim() || undefined : undefined
      );
      if (!created) {
        setActionError('Could not create space. Please try again.');
        return;
      }
      setCreatedSpace(created);
      setNewSpaceName('');
      setNewPartnerName('');
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = joinCodeInput.trim().toUpperCase();
    if (!clean || isJoining) return;
    setIsJoining(true);
    setJoinStatus(null);
    try {
      const res = await joinSpaceByCode(clean);
      if (res.success) {
        setJoinStatus({ text: res.message || 'Joined space!', isError: false });
        setJoinCodeInput('');
        setTimeout(() => handleClose(), 900);
      } else {
        setJoinStatus({ text: res.message || 'Invalid or expired invite code.', isError: true });
      }
    } finally {
      setIsJoining(false);
    }
  };

  const managedSpace = spaces.find((s) => s.id === managingSpaceId) || null;
  const membersForManaged = managedSpace
    ? spaceMembers.filter((m) => m.space_id === managedSpace.id)
    : [];
  const currentMemberRecord = membersForManaged.find((m) => m.user_id === currentUser.id);
  const isOwnerOfManaged =
    Boolean(managedSpace) &&
    (currentMemberRecord?.role === 'owner' || managedSpace?.created_by === currentUser.id);

  const handleTogglePage = async (page: SpacePage) => {
    if (!managedSpace || !isOwnerOfManaged || savingPage) return;
    setSavingPage(page);
    setPagesStatus(null);
    try {
      const next = toggleHiddenPage(managedSpace.hidden_pages, page);
      const res = await updateSpace(managedSpace.id, { hidden_pages: next });
      if (!res.success) {
        setPagesStatus({ text: res.message || 'Could not update pages.', isError: true });
      }
    } finally {
      setSavingPage(null);
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managedSpace || !renameInput.trim() || isSavingRename) return;
    setIsSavingRename(true);
    setRenameStatus(null);
    try {
      const res = await updateSpace(managedSpace.id, { name: renameInput.trim() });
      if (res.success) {
        setIsRenaming(false);
        setRenameStatus({ text: 'Space name updated.', isError: false });
        setTimeout(() => setRenameStatus(null), 2500);
      } else {
        setRenameStatus({ text: res.message || 'Could not rename space.', isError: true });
      }
    } finally {
      setIsSavingRename(false);
    }
  };

  const handleRemoveMember = async (memberUserId: string, displayName: string) => {
    if (!managedSpace) return;
    if (!confirm(`Remove ${displayName} from "${managedSpace.name}"?`)) return;
    setActionError(null);
    setBusyMemberId(memberUserId);
    try {
      const res = await removeSpaceMember(managedSpace.id, memberUserId);
      if (!res.success) {
        setActionError(res.message || 'Could not remove member.');
      }
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleLeaveManaged = async () => {
    if (!managedSpace) return;
    if (!confirm(`Leave "${managedSpace.name}"? You can rejoin later with a new invite.`)) return;
    setActionError(null);
    setIsLeavingOrDeleting(true);
    try {
      const res = await leaveSpace(managedSpace.id);
      if (!res.success) {
        setActionError(res.message || 'Could not leave space.');
        return;
      }
      handleClose();
    } finally {
      setIsLeavingOrDeleting(false);
    }
  };

  const handleDeleteManaged = async () => {
    if (!managedSpace) return;
    if (
      !confirm(
        `Delete "${managedSpace.name}"? This will remove the space and its shared plans and messages for everyone.`
      )
    ) {
      return;
    }
    setActionError(null);
    setIsLeavingOrDeleting(true);
    try {
      const res = await deleteSpace(managedSpace.id);
      if (!res.success) {
        setActionError(res.message || 'Could not delete space.');
        return;
      }
      handleClose();
    } finally {
      setIsLeavingOrDeleting(false);
    }
  };

  const getSpaceSubtitle = (s: Space) => {
    if (s.space_type === 'personal') return 'Private solo space';
    const members = spaceMembers.filter((m) => m.space_id === s.id);
    if (s.space_type === 'couple') {
      return `With ${getSpacePartnerName(s) || 'Partner'}`;
    }
    if (members.length > 0) {
      return `${members.length} ${members.length === 1 ? 'member' : 'members'}`;
    }
    return 'Friends space';
  };

  const renderInviteBox = (targetSpace: Space, existingMemberIds: string[] = []) => (
    <div className="p-3.5 rounded-2xl bg-[#F9FAFB] border border-[#EAECEF] space-y-3">
      <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#111315]">
        <UserPlus className="w-3.5 h-3.5 text-[#00BA88]" />
        <span>Add People</span>
      </div>

      {/* Username / Email Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-[#7E8695] absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Search username or email..."
          value={searchQuery}
          onChange={(e) => void handleSearchUsers(e.target.value)}
          className="w-full bg-white rounded-xl pl-9 pr-4 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] border border-[#EAECEF] focus:outline-none"
        />
      </div>

      {isSearching && (
        <div className="text-[11px] text-[#7E8695] text-center py-1">Searching...</div>
      )}

      {searchResults.length > 0 && (
        <div className="space-y-1.5 max-h-36 overflow-y-auto">
          {searchResults.map((u) => {
            const alreadyIn = existingMemberIds.includes(u.id);
            return (
              <div
                key={u.id}
                className="p-2.5 rounded-xl bg-white border border-[#EAECEF] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#111315] truncate">
                    {u.full_name || u.username}
                  </div>
                  <div className="text-[10px] text-[#7E8695] truncate">@{u.username}</div>
                </div>
                {alreadyIn ? (
                  <span className="text-[10px] font-bold text-[#7E8695] bg-[#F4F6F8] px-2.5 py-1 rounded-full shrink-0">
                    In Space
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSendInvite(targetSpace.id, u.username)}
                    className="px-3 py-1.5 rounded-full bg-[#00BA88] text-white text-[11px] font-bold active:scale-95 transition-transform shrink-0"
                  >
                    Invite
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {searchQuery.trim().length >= 2 && searchResults.length === 0 && !isSearching && (
        searchQuery.includes('@') ? (
          <button
            type="button"
            onClick={() => void handleSendInvite(targetSpace.id, searchQuery)}
            className="w-full py-2.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-95 shadow-sm"
          >
            Send Invite to {searchQuery.trim()}
          </button>
        ) : (
          <div className="p-2.5 rounded-xl bg-[#FFF8E7] border border-[#FDE68A] text-[11px] text-[#78350F] leading-relaxed">
            No user found with that username. Try typing their email address or share the invite code below.
          </div>
        )
      )}

      {inviteStatus && (
        <div
          className={`p-2.5 rounded-xl text-xs font-bold ${
            inviteStatus.isError
              ? 'bg-[#FFF0F4] text-[#FF3B69]'
              : 'bg-[#E6F8F3] text-[#00BA88]'
          }`}
        >
          {inviteStatus.text}
        </div>
      )}

      {/* Shareable Invite Code */}
      {targetSpace.invite_code && (
        <div className="pt-2 border-t border-[#EAECEF] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] font-bold text-[#7E8695] uppercase">Invite Code</div>
            <div className="text-sm font-extrabold font-mono text-[#00BA88] tracking-wider">
              {targetSpace.invite_code}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleCopyCode(targetSpace.invite_code!)}
              className="px-3 py-1.5 rounded-full bg-white text-xs font-bold text-[#111315] border border-black/[0.06] flex items-center gap-1 active:scale-95"
            >
              {copiedCode ? (
                <Check className="w-3.5 h-3.5 text-[#00BA88]" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#7E8695]" />
              )}
              <span>{copiedCode ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleShareCodeWhatsApp(targetSpace)}
              className="px-3 py-1.5 rounded-full bg-[#E6F8F3] text-[#111315] text-xs font-bold flex items-center gap-1 active:scale-95"
              title="Share invite code on WhatsApp"
            >
              <WhatsAppIcon className="w-3.5 h-3.5 text-[#25D366]" />
              <span>Share</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-[75] bg-black/45 backdrop-blur-sm flex flex-col justify-end p-3 sm:p-4 pb-4 sm:pb-12 overflow-y-auto">
      <div className="absolute inset-0" onClick={handleClose} />

      <div className="relative bg-white rounded-[32px] p-5 sm:p-6 max-w-md w-full mx-auto shadow-2xl space-y-4 max-h-[85dvh] overflow-y-auto overscroll-contain my-auto sm:my-0">
        <div className="w-12 h-1.5 rounded-full bg-[#EAECEF] mx-auto -mt-2 mb-1" />

        {/* ======================================================= */}
        {/* MODE 1: FAST SPACE SWITCHER                             */}
        {/* ======================================================= */}
        {mode === 'switch' && (
          <>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[#111315]">Switch Space</h3>
                <p className="text-xs text-[#7E8695]">Tap a space to switch, or set your startup default</p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="p-1.5 rounded-full text-[#7E8695] hover:bg-[#F4F6F8]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {defaultNotice && (
              <div className="p-2.5 rounded-2xl bg-[#E6F8F3] text-[#00BA88] text-xs font-bold flex items-center gap-2">
                <Home className="w-3.5 h-3.5 shrink-0" />
                <span>{defaultNotice}</span>
              </div>
            )}

            <div className="space-y-2">
              <div
                className={`w-full flex items-center justify-between p-3.5 rounded-2xl border transition-all ${
                  activeSpaceId === 'all'
                    ? 'bg-[#E6F8F3] border-[#00BA88]/40 shadow-sm'
                    : 'bg-[#F9FAFB] border-transparent hover:bg-[#F4F6F8]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveSpaceId('all');
                    handleClose();
                  }}
                  className="text-left flex-1 min-w-0 pr-2"
                >
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-sm font-bold text-[#111315]">All Spaces</span>
                    {defaultSpaceId === 'all' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white text-[#00BA88] text-[10px] font-extrabold border border-[#00BA88]/25">
                        <Home className="w-2.5 h-2.5" />
                        <span>Default</span>
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#7E8695]">View everything across all your spaces</div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  {activeSpaceId === 'all' && <Check className="w-4 h-4 text-[#00BA88] stroke-[2.8]" />}
                  {defaultSpaceId !== 'all' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSetDefault('all', 'All Spaces');
                      }}
                      className="px-2.5 py-1.5 rounded-full bg-white text-[#555A64] hover:text-[#00BA88] text-[10px] font-bold border border-black/[0.05] shadow-xs active:scale-95 transition-all whitespace-nowrap"
                      title="Open All Spaces by default"
                    >
                      Set default
                    </button>
                  )}
                </div>
              </div>

              {spaces.map((s) => {
                const isDefault = defaultSpaceId === s.id;
                return (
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
                      onClick={() => {
                        setActiveSpaceId(s.id);
                        handleClose();
                      }}
                      className="text-left flex-1 min-w-0 pr-2"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-sm font-bold text-[#111315] truncate">{s.name}</span>
                        {isDefault && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white text-[#00BA88] text-[10px] font-extrabold border border-[#00BA88]/25 shrink-0">
                            <Home className="w-2.5 h-2.5" />
                            <span>Default</span>
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#7E8695] truncate">{getSpaceSubtitle(s)}</div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {activeSpaceId === s.id && (
                        <Check className="w-4 h-4 text-[#00BA88] stroke-[2.8]" />
                      )}
                      {!isDefault && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSetDefault(s.id, s.name);
                          }}
                          className="p-2 rounded-full bg-white text-[#7E8695] hover:text-[#00BA88] border border-black/[0.05] shadow-xs active:scale-90 transition-all"
                          title={`Set "${s.name}" as default space`}
                          aria-label={`Set ${s.name} as default space`}
                        >
                          <Home className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openManageFor(s.id);
                        }}
                        className="p-2 rounded-full bg-white text-[#555A64] hover:text-[#111315] border border-black/[0.05] shadow-xs active:scale-90 transition-transform"
                        title={`Manage ${s.name}`}
                        aria-label={`Manage ${s.name}`}
                      >
                        <Settings className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#F4F6F8]">
              <button
                type="button"
                onClick={openCreateMode}
                className="py-3 px-4 rounded-full bg-[#181A1D] text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-transform shadow-sm"
              >
                <Plus className="w-3.5 h-3.5 stroke-[3]" />
                <span>Create Space</span>
              </button>
              <button
                type="button"
                onClick={openJoinMode}
                className="py-3 px-4 rounded-full bg-[#F4F6F8] text-[#111315] text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#EAECEF] active:scale-95 transition-transform"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#00BA88]" />
                <span>Join with Code</span>
              </button>
            </div>
          </>
        )}

        {/* ======================================================= */}
        {/* MODE 2: 2-STEP CREATE SPACE + ADD PEOPLE                */}
        {/* ======================================================= */}
        {mode === 'create' && (
          <>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {!createdSpace && (
                  <button
                    type="button"
                    onClick={() => {
                      resetSubForms();
                      setMode('switch');
                    }}
                    className="p-1.5 rounded-full bg-[#F4F6F8] text-[#111315] active:scale-90"
                    aria-label="Back to spaces"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                )}
                <div>
                  <h3 className="text-base font-extrabold text-[#111315]">
                    {createdSpace ? 'Add People' : 'Create a New Space'}
                  </h3>
                  <p className="text-xs text-[#7E8695]">
                    {createdSpace
                      ? `Step 2 of 2: Invite people to "${createdSpace.name}"`
                      : 'Step 1 of 2: Pick a type and give it a name'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="p-1.5 rounded-full text-[#7E8695] hover:bg-[#F4F6F8]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {actionError && (
              <div className="p-3 rounded-2xl bg-[#FFF0F4] text-[#FF3B69] text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}

            {!createdSpace ? (
              <form onSubmit={handleCreateSubmit} className="space-y-3.5 pt-1">
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1.5">
                    What kind of space is this?
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setNewSpaceType('couple')}
                      className={`p-3 rounded-2xl border text-left transition-all ${
                        newSpaceType === 'couple'
                          ? 'border-[#00BA88] bg-[#E6F8F3] text-[#111315]'
                          : 'border-[#EAECEF] bg-[#F9FAFB] text-[#7E8695]'
                      }`}
                    >
                      <div className="text-xs font-extrabold">Couple Space</div>
                      <div className="text-[10px] opacity-80 mt-0.5">For you and your partner</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewSpaceType('circle')}
                      className={`p-3 rounded-2xl border text-left transition-all ${
                        newSpaceType === 'circle'
                          ? 'border-[#00BA88] bg-[#E6F8F3] text-[#111315]'
                          : 'border-[#EAECEF] bg-[#F9FAFB] text-[#7E8695]'
                      }`}
                    >
                      <div className="text-xs font-extrabold">Friends Space</div>
                      <div className="text-[10px] opacity-80 mt-0.5">For friends or family</div>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                    Space Name
                  </label>
                  <input
                    type="text"
                    placeholder={newSpaceType === 'couple' ? 'e.g. Our Space' : 'e.g. Weekend Crew'}
                    value={newSpaceName}
                    onChange={(e) => setNewSpaceName(e.target.value)}
                    maxLength={60}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                    required
                  />
                </div>

                {newSpaceType === 'couple' && (
                  <div>
                    <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                      Partner Name (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Maryann"
                      value={newPartnerName}
                      onChange={(e) => setNewPartnerName(e.target.value)}
                      className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isCreating || !newSpaceName.trim()}
                  className="w-full py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98 transition-transform shadow-lg disabled:opacity-50"
                >
                  {isCreating ? 'Creating...' : 'Create & Add People'}
                </button>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="p-3 rounded-2xl bg-[#E6F8F3] text-[#00BA88] text-xs font-bold flex items-center gap-2">
                  <Check className="w-4 h-4 stroke-[3] shrink-0" />
                  <span>&ldquo;{createdSpace.name}&rdquo; is ready! Invite people now or anytime later.</span>
                </div>

                {renderInviteBox(createdSpace, [currentUser.id])}

                <button
                  type="button"
                  onClick={handleClose}
                  className="w-full py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98 transition-transform shadow-lg"
                >
                  Done, Open Space
                </button>
              </div>
            )}
          </>
        )}

        {/* ======================================================= */}
        {/* MODE 3: JOIN WITH CODE                                  */}
        {/* ======================================================= */}
        {mode === 'join' && (
          <>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetSubForms();
                    setMode('switch');
                  }}
                  className="p-1.5 rounded-full bg-[#F4F6F8] text-[#111315] active:scale-90"
                  aria-label="Back to spaces"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div>
                  <h3 className="text-base font-extrabold text-[#111315]">Join with Code</h3>
                  <p className="text-xs text-[#7E8695]">Enter the invite code shared with you</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="p-1.5 rounded-full text-[#7E8695] hover:bg-[#F4F6F8]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleJoinSubmit} className="space-y-3 pt-1">
              <input
                type="text"
                placeholder="e.g. AB12CD"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                maxLength={12}
                className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3.5 text-center text-base font-extrabold font-mono text-[#111315] uppercase tracking-widest placeholder-[#A3AAB8] focus:outline-none"
                required
              />

              {joinStatus && (
                <div
                  className={`p-3 rounded-2xl text-xs font-bold ${
                    joinStatus.isError
                      ? 'bg-[#FFF0F4] text-[#FF3B69]'
                      : 'bg-[#E6F8F3] text-[#00BA88]'
                  }`}
                >
                  {joinStatus.text}
                </div>
              )}

              <button
                type="submit"
                disabled={isJoining || !joinCodeInput.trim()}
                className="w-full py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98 transition-transform shadow-lg disabled:opacity-50"
              >
                {isJoining ? 'Joining...' : 'Join Space'}
              </button>
            </form>
          </>
        )}

        {/* ======================================================= */}
        {/* MODE 4: DEDICATED MANAGE SPACE VIEW                     */}
        {/* ======================================================= */}
        {mode === 'manage' && managedSpace && (
          <>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                {!openedDirectlyToManage && (
                  <button
                    type="button"
                    onClick={() => {
                      resetSubForms();
                      setMode('switch');
                    }}
                    className="p-1.5 rounded-full bg-[#F4F6F8] text-[#111315] active:scale-90 shrink-0"
                    aria-label="Back to spaces"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                )}
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-[#111315] truncate">
                    Manage Space
                  </h3>
                  <p className="text-xs text-[#7E8695] capitalize">
                    {managedSpace.space_type === 'couple'
                      ? 'Couple Space'
                      : managedSpace.space_type === 'circle'
                        ? 'Friends Space'
                        : 'Personal Space'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="p-1.5 rounded-full text-[#7E8695] hover:bg-[#F4F6F8] shrink-0"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {actionError && (
              <div className="p-3 rounded-2xl bg-[#FFF0F4] text-[#FF3B69] text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}

            {defaultNotice && (
              <div className="p-2.5 rounded-2xl bg-[#E6F8F3] text-[#00BA88] text-xs font-bold flex items-center gap-2">
                <Home className="w-3.5 h-3.5 shrink-0" />
                <span>{defaultNotice}</span>
              </div>
            )}

            {/* Startup Default Space Preference */}
            <div className="p-3.5 rounded-2xl bg-[#F9FAFB] border border-[#EAECEF] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-[#111315] flex items-center gap-1.5">
                  <Home className="w-3.5 h-3.5 text-[#00BA88] shrink-0" />
                  <span>Default on App Open</span>
                </div>
                <p className="text-[11px] text-[#7E8695] mt-0.5">
                  {defaultSpaceId === managedSpace.id
                    ? 'Synk opens directly into this space.'
                    : 'Make this your startup space when opening Synk.'}
                </p>
              </div>
              {defaultSpaceId === managedSpace.id ? (
                <span className="px-2.5 py-1 rounded-full bg-[#E6F8F3] text-[#00BA88] text-[10px] font-extrabold shrink-0">
                  Default
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSetDefault(managedSpace.id, managedSpace.name)}
                  className="px-3 py-1.5 rounded-full bg-[#181A1D] text-white text-[11px] font-bold active:scale-95 transition-transform shrink-0 whitespace-nowrap"
                >
                  Set Default
                </button>
              )}
            </div>

            {/* 1. Space Name & Rename */}
            <div className="p-3.5 rounded-2xl bg-[#F9FAFB] border border-[#EAECEF] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold text-[#7E8695] uppercase">Space Name</div>
                  {!isRenaming && (
                    <div className="text-sm font-extrabold text-[#111315] truncate mt-0.5">
                      {managedSpace.name}
                    </div>
                  )}
                </div>
                {isOwnerOfManaged && !isRenaming && (
                  <button
                    type="button"
                    onClick={() => {
                      setRenameInput(managedSpace.name);
                      setRenameStatus(null);
                      setIsRenaming(true);
                    }}
                    className="px-3 py-1.5 rounded-full bg-white text-xs font-bold text-[#111315] border border-black/[0.06] flex items-center gap-1 active:scale-95 shrink-0"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Rename</span>
                  </button>
                )}
              </div>

              {isRenaming && (
                <form onSubmit={handleRenameSubmit} className="space-y-2">
                  <input
                    type="text"
                    value={renameInput}
                    onChange={(e) => setRenameInput(e.target.value)}
                    maxLength={60}
                    className="w-full bg-white rounded-xl px-3.5 py-2.5 text-xs font-semibold text-[#111315] border border-[#EAECEF] focus:outline-none"
                    required
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsRenaming(false);
                        setRenameStatus(null);
                      }}
                      className="px-3.5 py-2 rounded-full bg-white border border-[#EAECEF] text-xs font-bold text-[#7E8695]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingRename || !renameInput.trim()}
                      className="flex-1 py-2 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-95 disabled:opacity-50"
                    >
                      {isSavingRename ? 'Saving...' : 'Save Name'}
                    </button>
                  </div>
                </form>
              )}

              {renameStatus && (
                <div
                  className={`p-2 rounded-xl text-xs font-bold ${
                    renameStatus.isError
                      ? 'bg-[#FFF0F4] text-[#FF3B69]'
                      : 'bg-[#E6F8F3] text-[#00BA88]'
                  }`}
                >
                  {renameStatus.text}
                </div>
              )}
            </div>

            {/* Pages shown in this space */}
            <div className="p-3.5 rounded-2xl bg-[#F9FAFB] border border-[#EAECEF] space-y-2.5">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#111315]">
                  <LayoutGrid className="w-3.5 h-3.5 text-[#00BA88]" />
                  <span>Pages in this space</span>
                </div>
                <p className="text-[10px] text-[#7E8695] mt-0.5">
                  {isOwnerOfManaged
                    ? 'Turn off pages this space does not need. Plans, Chat and Notes always stay. Nothing is deleted.'
                    : 'Only the space owner can change which pages show here.'}
                </p>
              </div>
              <div className="space-y-1.5">
                {SPACE_PAGE_OPTIONS.map((opt) => {
                  const hidden = normalizeHiddenPages(managedSpace.hidden_pages).includes(opt.key);
                  const isOn = !hidden;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      role="switch"
                      aria-checked={isOn}
                      disabled={!isOwnerOfManaged || savingPage !== null}
                      onClick={() => void handleTogglePage(opt.key)}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-white border border-black/[0.04] text-left disabled:cursor-not-allowed active:scale-[0.99] transition-transform"
                    >
                      <div className="min-w-0">
                        <div className={`text-xs font-bold ${isOn ? 'text-[#111315]' : 'text-[#A3AAB8]'}`}>
                          {opt.label}
                        </div>
                        <div className="text-[10px] text-[#7E8695] truncate">{opt.description}</div>
                      </div>
                      <span
                        className={`relative w-9 h-5 rounded-full shrink-0 transition-colors ${
                          isOn ? 'bg-[#00BA88]' : 'bg-[#D5D9DF]'
                        } ${!isOwnerOfManaged ? 'opacity-60' : ''}`}
                      >
                        <span
                          className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-all ${
                            isOn ? 'left-[18px]' : 'left-0.5'
                          }`}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>
              {pagesStatus && (
                <div
                  className={`p-2 rounded-xl text-xs font-bold ${
                    pagesStatus.isError ? 'bg-[#FFF0F4] text-[#FF3B69]' : 'bg-[#E6F8F3] text-[#00BA88]'
                  }`}
                >
                  {pagesStatus.text}
                </div>
              )}
            </div>

            {/* 2. Members List (Shared spaces) */}
            {managedSpace.space_type !== 'personal' ? (
              <>
                <div className="p-3.5 rounded-2xl bg-[#F9FAFB] border border-[#EAECEF] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#111315]">
                      <Users className="w-3.5 h-3.5 text-[#00BA88]" />
                      <span>Members ({membersForManaged.length || 1})</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {membersForManaged.length === 0 ? (
                      <div className="flex items-center gap-2.5 p-2 rounded-xl bg-white border border-[#EAECEF]">
                        <div className="w-8 h-8 rounded-full bg-[#181A1D] text-white flex items-center justify-center text-xs font-bold shrink-0">
                          {(currentUser.full_name || currentUser.username || 'Y')[0].toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-[#111315] truncate">
                            {currentUser.full_name || currentUser.username} (You)
                          </div>
                          <div className="text-[10px] text-[#7E8695]">Owner</div>
                        </div>
                      </div>
                    ) : (
                      membersForManaged.map((m) => {
                        const isMe = m.user_id === currentUser.id;
                        const displayName = m.full_name || (m.username ? `@${m.username}` : 'Member');
                        const initial = (m.full_name || m.username || 'M')[0].toUpperCase();
                        return (
                          <div
                            key={m.user_id}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-[#EAECEF]"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-full bg-[#181A1D] text-white flex items-center justify-center text-xs font-bold shrink-0">
                                {initial}
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-[#111315] truncate">
                                  {displayName} {isMe ? '(You)' : ''}
                                </div>
                                <div className="text-[10px] text-[#7E8695] truncate">
                                  {m.username ? `@${m.username}` : ''}
                                  {m.role === 'owner' ? ' · Owner' : ''}
                                </div>
                              </div>
                            </div>

                            {isOwnerOfManaged && !isMe && (
                              <button
                                type="button"
                                onClick={() => void handleRemoveMember(m.user_id, displayName)}
                                disabled={busyMemberId === m.user_id}
                                className="px-2.5 py-1.5 rounded-full bg-[#FFF0F4] text-[#FF3B69] text-[11px] font-bold flex items-center gap-1 active:scale-95 shrink-0 disabled:opacity-50"
                                title={`Remove ${displayName}`}
                              >
                                <UserMinus className="w-3 h-3" />
                                <span>{busyMemberId === m.user_id ? '...' : 'Remove'}</span>
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* 3. Add People + Invite Code */}
                {renderInviteBox(
                  managedSpace,
                  membersForManaged.map((m) => m.user_id)
                )}

                {/* 4. Leave or Delete Space */}
                <div className="pt-1">
                  {isOwnerOfManaged ? (
                    <button
                      type="button"
                      onClick={() => void handleDeleteManaged()}
                      disabled={isLeavingOrDeleting}
                      className="w-full py-3 rounded-2xl bg-[#FFF0F4] text-[#FF3B69] hover:bg-[#ffe2ea] text-xs font-bold flex items-center justify-center gap-1.5 active:scale-98 transition-transform disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isLeavingOrDeleting ? 'Deleting...' : 'Delete Space'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleLeaveManaged()}
                      disabled={isLeavingOrDeleting}
                      className="w-full py-3 rounded-2xl bg-[#FFF0F4] text-[#FF3B69] hover:bg-[#ffe2ea] text-xs font-bold flex items-center justify-center gap-1.5 active:scale-98 transition-transform disabled:opacity-50"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>{isLeavingOrDeleting ? 'Leaving...' : 'Leave Space'}</span>
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="p-3.5 rounded-2xl bg-[#F9FAFB] border border-[#EAECEF] text-xs text-[#7E8695] leading-relaxed">
                Your Personal Space is private to you only. Create a Couple or Friends space whenever you want to plan and chat with someone else.
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
