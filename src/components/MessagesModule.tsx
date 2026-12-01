'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useSynk } from '@/lib/store';
import { Commitment } from '@/types';
import { Calendar, ChevronRight, Lock, MessageCircle, Send, Trash2, Users, X } from 'lucide-react';

interface MessagesModuleProps {
  initialTaggedCommitmentId?: string | null;
  onClearInitialTagged?: () => void;
  onOpenCommitment?: (commitment: Commitment) => void;
}

function formatMessageTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function formatDayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  if (sameDay(d, today)) return 'Today';
  if (sameDay(d, yesterday)) return 'Yesterday';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatEventSnippet(iso: string): string {
  const d = new Date(iso);
  const datePart = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const timePart = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${datePart} · ${timePart}`;
}

export function MessagesModule({
  initialTaggedCommitmentId,
  onClearInitialTagged,
  onOpenCommitment,
}: MessagesModuleProps = {}) {
  const {
    spaces,
    activeSpaceId,
    setActiveSpaceId,
    spaceMembers,
    spaceMessages,
    commitments,
    currentUser,
    sendSpaceMessage,
    deleteSpaceMessage,
    markChatSeen,
  } = useSynk();

  const sharedSpaces = spaces.filter((s) => s.space_type === 'couple' || s.space_type === 'circle');

  // Keep selected chat aligned with activeSpaceId when user switches to a shared space
  const activeIsShared = sharedSpaces.some((s) => s.id === activeSpaceId);
  const [selectedSpaceId, setSelectedSpaceId] = useState<string>(
    activeIsShared ? activeSpaceId : (sharedSpaces[0]?.id || '')
  );
  const [prevActiveSpaceId, setPrevActiveSpaceId] = useState(activeSpaceId);

  if (prevActiveSpaceId !== activeSpaceId) {
    setPrevActiveSpaceId(activeSpaceId);
    if (sharedSpaces.some((s) => s.id === activeSpaceId)) {
      setSelectedSpaceId(activeSpaceId);
    }
  }

  const effectiveSpaceId = sharedSpaces.some((s) => s.id === selectedSpaceId)
    ? selectedSpaceId
    : (sharedSpaces[0]?.id || '');

  const currentChatSpace = sharedSpaces.find((s) => s.id === effectiveSpaceId);

  const [draft, setDraft] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [showEventPicker, setShowEventPicker] = useState(false);
  const [taggedCommitmentId, setTaggedCommitmentId] = useState<string | null>(
    initialTaggedCommitmentId || null
  );
  const [prevInitialTaggedId, setPrevInitialTaggedId] = useState<string | null>(
    initialTaggedCommitmentId || null
  );
  const bottomRef = useRef<HTMLDivElement | null>(null);

  if ((initialTaggedCommitmentId || null) !== prevInitialTaggedId) {
    setPrevInitialTaggedId(initialTaggedCommitmentId || null);
    if (initialTaggedCommitmentId) {
      setTaggedCommitmentId(initialTaggedCommitmentId);
    }
  }

  const spaceEvents = [...commitments]
    .filter((c) => c.space_id === effectiveSpaceId && c.visibility !== 'private')
    .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());

  const taggedCommitment = taggedCommitmentId
    ? spaceEvents.find((c) => c.id === taggedCommitmentId) || null
    : null;

  const chatMessages = spaceMessages.filter((m) => m.space_id === effectiveSpaceId);

  // Mark messages as seen when opening chat or receiving messages while open
  useEffect(() => {
    markChatSeen();
  }, [markChatSeen, chatMessages.length, effectiveSpaceId]);

  // Auto-scroll to newest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages.length, effectiveSpaceId]);

  const membersInChat = spaceMembers.filter((m) => m.space_id === effectiveSpaceId);
  const otherMembers = membersInChat.filter((m) => m.user_id !== currentUser.id);

  const getSenderName = (senderId: string): string => {
    if (senderId === currentUser.id) return 'You';
    const member = membersInChat.find((m) => m.user_id === senderId);
    if (member?.full_name) return member.full_name.split(' ')[0];
    if (member?.username) return `@${member.username}`;
    if (currentChatSpace?.space_type === 'couple' && currentChatSpace.partner_name) {
      return currentChatSpace.partner_name;
    }
    return 'Member';
  };

  const clearTaggedEvent = () => {
    setTaggedCommitmentId(null);
    onClearInitialTagged?.();
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveSpaceId) return;
    if (!draft.trim() && !taggedCommitment) return;
    setSendError(null);
    const res = sendSpaceMessage(effectiveSpaceId, draft, taggedCommitment?.id || null);
    if (!res.success) {
      setSendError(res.message || 'Could not send message.');
      return;
    }
    setDraft('');
    clearTaggedEvent();
    setShowEventPicker(false);
  };

  if (sharedSpaces.length === 0) {
    return (
      <div className="space-y-4">
        <div>
          <h2 className="text-base font-extrabold text-[#111315] tracking-tight">Messages</h2>
          <p className="text-xs text-[#7E8695] mt-0.5">Private chat for your couple and friend spaces</p>
        </div>

        <div className="text-center py-12 px-5 rounded-[32px] bg-white shadow-card border border-black/[0.02] text-[#7E8695] space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#E6F8F3] flex items-center justify-center text-[#00BA88] mx-auto">
            <MessageCircle className="w-6 h-6 stroke-[2]" />
          </div>
          <div>
            <p className="text-sm font-extrabold text-[#111315]">No shared spaces yet</p>
            <p className="text-xs mt-1 text-[#7E8695] max-w-xs mx-auto leading-relaxed">
              Tap your space name at the top of the screen to create a Couple or Friends space and invite someone. Once you have a shared space, you can chat privately here.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-extrabold text-[#111315] tracking-tight">Messages</h2>
          <p className="text-xs text-[#7E8695] mt-0.5 flex items-center gap-1">
            <Lock className="w-3 h-3 text-[#00BA88]" />
            <span>Private to members of this space</span>
          </p>
        </div>
      </div>

      {/* Space Switcher Pills (when user belongs to multiple shared spaces) */}
      {sharedSpaces.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {sharedSpaces.map((s) => {
            const isSelected = s.id === effectiveSpaceId;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setSelectedSpaceId(s.id);
                  setActiveSpaceId(s.id);
                  setSelectedMessageId(null);
                  clearTaggedEvent();
                  setShowEventPicker(false);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 transition-all ${
                  isSelected
                    ? 'bg-[#181A1D] text-white shadow-sm'
                    : 'bg-white text-[#7E8695] hover:text-[#111315] border border-black/[0.04]'
                }`}
              >
                {s.name}
              </button>
            );
          })}
        </div>
      )}

      {/* Main Chat Container */}
      <div className="bg-white rounded-[28px] shadow-card border border-black/[0.03] flex flex-col h-[calc(100dvh-260px)] min-h-[380px] max-h-[600px] overflow-hidden">
        {/* Chat Room Header */}
        <div className="px-4 py-3 border-b border-[#F4F6F8] flex items-center justify-between gap-2 bg-[#FAFAFB]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-[#E6F8F3] text-[#00BA88] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-[#111315] truncate">
                {currentChatSpace?.name}
              </h3>
              <p className="text-[11px] text-[#7E8695] truncate">
                {otherMembers.length > 0
                  ? `With ${otherMembers.map((m) => m.full_name?.split(' ')[0] || `@${m.username}`).join(', ')}`
                  : currentChatSpace?.space_type === 'couple'
                    ? 'Invite your partner to chat together'
                    : 'Invite friends to start chatting'}
              </p>
            </div>
          </div>

          <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-[#F4F6F8] text-[#7E8695] shrink-0 capitalize">
            {currentChatSpace?.space_type === 'couple' ? 'Couple' : 'Friends'}
          </span>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 bg-[#F9FAFB]/60 overscroll-contain">
          {chatMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 space-y-2 text-[#7E8695]">
              <div className="w-10 h-10 rounded-2xl bg-white border border-black/[0.04] flex items-center justify-center text-[#00BA88]">
                <MessageCircle className="w-5 h-5" />
              </div>
              <p className="text-xs font-bold text-[#111315]">Start the conversation</p>
              <p className="text-[11px] max-w-[240px] leading-relaxed">
                Messages here stay private between you and the members of {currentChatSpace?.name}. Tap the calendar icon below to tag any planned event.
              </p>
            </div>
          ) : (
            chatMessages.map((msg, idx) => {
              const isMine = msg.sender_id === currentUser.id;
              const prevMsg = idx > 0 ? chatMessages[idx - 1] : null;
              const dayLabel = formatDayLabel(msg.created_at);
              const prevDayLabel = prevMsg ? formatDayLabel(prevMsg.created_at) : null;
              const showDayDivider = dayLabel !== prevDayLabel;
              const isSelected = selectedMessageId === msg.id;
              const refEvent = msg.commitment_id
                ? commitments.find((c) => c.id === msg.commitment_id) || null
                : null;

              return (
                <React.Fragment key={msg.id}>
                  {showDayDivider && (
                    <div className="flex justify-center py-1">
                      <span className="text-[10px] font-bold text-[#A3AAB8] bg-white px-2.5 py-0.5 rounded-full border border-black/[0.04]">
                        {dayLabel}
                      </span>
                    </div>
                  )}

                  <div className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                    {!isMine && (
                      <span className="text-[10px] font-bold text-[#7E8695] ml-2 mb-0.5">
                        {getSenderName(msg.sender_id)}
                      </span>
                    )}

                    <div className="flex items-center gap-1.5 max-w-[85%]">
                      {isMine && isSelected && (
                        <button
                          type="button"
                          onClick={() => {
                            deleteSpaceMessage(msg.id);
                            setSelectedMessageId(null);
                          }}
                          className="p-1.5 rounded-full bg-[#FFF0F4] text-[#FF3B69] hover:bg-[#FFE0E8] active:scale-90 transition-transform shrink-0"
                          title="Delete message"
                          aria-label="Delete message"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <div
                        onClick={() => {
                          if (isMine) setSelectedMessageId(isSelected ? null : msg.id);
                        }}
                        className={`px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap break-words space-y-2 ${
                          isMine
                            ? 'bg-[#181A1D] text-white rounded-2xl rounded-br-md cursor-pointer'
                            : 'bg-white text-[#111315] rounded-2xl rounded-bl-md border border-black/[0.05] shadow-xs'
                        }`}
                      >
                        {/* Referenced Event Card */}
                        {msg.commitment_id && (
                          refEvent ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenCommitment?.(refEvent);
                              }}
                              className={`w-full text-left rounded-xl p-2.5 flex items-center justify-between gap-2 transition-opacity active:scale-[0.99] ${
                                isMine
                                  ? 'bg-white/10 hover:bg-white/15 text-white'
                                  : 'bg-[#F4F6F8] hover:bg-[#EAECEF] text-[#111315]'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <div className="w-7 h-7 rounded-lg bg-[#00BA88] text-white flex items-center justify-center shrink-0">
                                  <Calendar className="w-3.5 h-3.5 stroke-[2.2]" />
                                </div>
                                <div className="min-w-0">
                                  <div className="text-[11px] font-extrabold truncate">
                                    {refEvent.title}
                                  </div>
                                  <div className={`text-[10px] truncate ${isMine ? 'text-white/75' : 'text-[#7E8695]'}`}>
                                    {formatEventSnippet(refEvent.start_time)}
                                  </div>
                                </div>
                              </div>
                              <ChevronRight className={`w-3.5 h-3.5 shrink-0 ${isMine ? 'text-white/70' : 'text-[#7E8695]'}`} />
                            </button>
                          ) : (
                            <div
                              className={`text-[10px] font-semibold px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 ${
                                isMine ? 'bg-white/10 text-white/70' : 'bg-[#F4F6F8] text-[#7E8695]'
                              }`}
                            >
                              <Calendar className="w-3 h-3 shrink-0" />
                              <span>Tagged plan (removed)</span>
                            </div>
                          )
                        )}

                        <div>{msg.content}</div>
                      </div>
                    </div>

                    <span className="text-[9px] text-[#A3AAB8] mt-0.5 mx-1.5">
                      {formatMessageTime(msg.created_at)}
                    </span>
                  </div>
                </React.Fragment>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Inline Plan Picker Drawer */}
        {showEventPicker && (
          <div className="border-t border-[#EAECEF] bg-[#FAFAFB] px-3 py-2.5 space-y-2 max-h-48 overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-[#111315] flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#00BA88]" />
                <span>Tag a planned event</span>
              </span>
              <button
                type="button"
                onClick={() => setShowEventPicker(false)}
                className="p-1 rounded-full text-[#7E8695] hover:bg-[#EAECEF]"
                aria-label="Close event picker"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {spaceEvents.length === 0 ? (
              <p className="text-[11px] text-[#7E8695] py-1">
                No planned events in {currentChatSpace?.name} yet. Add one in the Dates tab first.
              </p>
            ) : (
              <div className="space-y-1.5">
                {spaceEvents.map((ev) => {
                  const isPicked = taggedCommitmentId === ev.id;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => {
                        setTaggedCommitmentId(ev.id);
                        setShowEventPicker(false);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-2xl border flex items-center justify-between gap-2 transition-all active:scale-[0.99] ${
                        isPicked
                          ? 'bg-[#E6F8F3] border-[#00BA88]/40 text-[#111315]'
                          : 'bg-white border-black/[0.04] text-[#111315] hover:border-black/[0.1]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{ev.title}</div>
                        <div className="text-[10px] text-[#7E8695] truncate">
                          {formatEventSnippet(ev.start_time)}
                          {ev.location ? ` · ${ev.location}` : ''}
                        </div>
                      </div>
                      <span className="text-[10px] font-bold text-[#00BA88] shrink-0">
                        {isPicked ? 'Tagged' : 'Tag'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Selected Tagged Event Chip */}
        {taggedCommitment && (
          <div className="px-3 py-2 bg-[#E6F8F3] border-t border-[#00BA88]/15 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Calendar className="w-3.5 h-3.5 text-[#00BA88] shrink-0" />
              <div className="min-w-0">
                <div className="text-[11px] font-extrabold text-[#111315] truncate">
                  {taggedCommitment.title}
                </div>
                <div className="text-[10px] text-[#555A64] truncate">
                  {formatEventSnippet(taggedCommitment.start_time)}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={clearTaggedEvent}
              className="p-1 rounded-full text-[#555A64] hover:bg-white/60 shrink-0"
              aria-label="Remove tagged event"
              title="Remove tagged event"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Error strip if any */}
        {sendError && (
          <div className="px-4 py-1.5 bg-[#FFF0F4] text-[#FF3B69] text-[11px] font-bold">
            {sendError}
          </div>
        )}

        {/* Message Composer */}
        <form
          onSubmit={handleSend}
          className="p-2.5 bg-white border-t border-[#F4F6F8] flex items-center gap-2"
        >
          <button
            type="button"
            onClick={() => setShowEventPicker((prev) => !prev)}
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-all active:scale-95 ${
              showEventPicker || taggedCommitment
                ? 'bg-[#E6F8F3] text-[#00BA88]'
                : 'bg-[#F4F6F8] text-[#7E8695] hover:text-[#111315]'
            }`}
            title="Tag a planned event"
            aria-label="Tag a planned event"
          >
            <Calendar className="w-4 h-4 stroke-[2.2]" />
          </button>

          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={taggedCommitment ? 'Add a note about this plan...' : 'Write a message...'}
            maxLength={2000}
            className="flex-1 bg-[#F4F6F8] rounded-full px-4 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
          />

          <button
            type="submit"
            disabled={!draft.trim() && !taggedCommitment}
            className="w-10 h-10 rounded-full bg-[#00BA88] text-white flex items-center justify-center shrink-0 shadow-sm active:scale-95 transition-transform disabled:opacity-40 disabled:pointer-events-none"
            aria-label="Send message"
            title="Send message"
          >
            <Send className="w-4 h-4 stroke-[2.2]" />
          </button>
        </form>
      </div>
    </div>
  );
}
