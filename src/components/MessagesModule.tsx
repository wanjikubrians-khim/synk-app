'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useSynk } from '@/lib/store';
import { Commitment, SpaceMessage } from '@/types';
import {
  Calendar,
  Check,
  CheckCheck,
  ChevronRight,
  Lock,
  MessageCircle,
  RefreshCw,
  Reply,
  Send,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

interface MessagesModuleProps {
  initialTaggedCommitmentId?: string | null;
  onClearInitialTagged?: () => void;
  onOpenCommitment?: (commitment: Commitment) => void;
  onManageSpace?: (spaceId: string) => void;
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

const SWIPE_REPLY_THRESHOLD = 40;
const SWIPE_MAX_OFFSET = 60;

export function MessagesModule({
  initialTaggedCommitmentId,
  onClearInitialTagged,
  onOpenCommitment,
  onManageSpace,
}: MessagesModuleProps = {}) {
  const {
    spaces,
    activeSpaceId,
    setActiveSpaceId,
    spaceMembers,
    spaceMessages,
    sendingMessageIds,
    commitments,
    currentUser,
    soundEnabled,
    toggleSoundEnabled,
    sendSpaceMessage,
    deleteSpaceMessage,
    markChatSeen,
    markSpaceMessagesSeen,
    refreshMessages,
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
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [replyingToMessage, setReplyingToMessage] = useState<SpaceMessage | null>(null);
  const [showEventPicker, setShowEventPicker] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Swipe-to-reply gesture state
  const [swipingId, setSwipingId] = useState<string | null>(null);
  const [swipeOffset, setSwipeOffset] = useState(0);
  const touchStartRef = useRef<{ x: number; y: number; id: string; lockedHorizontal: boolean } | null>(null);

  const [taggedCommitmentId, setTaggedCommitmentId] = useState<string | null>(
    initialTaggedCommitmentId || null
  );
  const [prevInitialTaggedId, setPrevInitialTaggedId] = useState<string | null>(
    initialTaggedCommitmentId || null
  );

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});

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

  // Mark messages as seen (both local chat badge and server seen_at receipts)
  useEffect(() => {
    markChatSeen();
    if (effectiveSpaceId) {
      markSpaceMessagesSeen(effectiveSpaceId);
    }
  }, [markChatSeen, markSpaceMessagesSeen, chatMessages.length, effectiveSpaceId]);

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

  const startReply = (msg: SpaceMessage) => {
    setReplyingToMessage(msg);
    setSelectedMessageId(null);
    setTimeout(() => inputRef.current?.focus(), 20);
  };

  const scrollToMessage = (messageId: string) => {
    const el = messageRefs.current[messageId];
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMessageId(messageId);
    setTimeout(() => {
      setHighlightedMessageId((prev) => (prev === messageId ? null : prev));
    }, 1600);
  };

  const handleTouchStart = (e: React.TouchEvent, msgId: string) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY, id: msgId, lockedHorizontal: false };
    setSwipingId(msgId);
    setSwipeOffset(0);
  };

  const handleTouchMove = (e: React.TouchEvent, msgId: string) => {
    const start = touchStartRef.current;
    if (!start || start.id !== msgId || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;

    if (!start.lockedHorizontal) {
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
        // User is scrolling vertically; abort swipe
        touchStartRef.current = null;
        setSwipingId(null);
        setSwipeOffset(0);
        return;
      }
      if (dx > 8 && dx > Math.abs(dy) * 1.2) {
        start.lockedHorizontal = true;
      } else {
        return;
      }
    }

    const offset = Math.max(0, Math.min(SWIPE_MAX_OFFSET, dx * 0.75));
    setSwipeOffset(offset);
  };

  const handleTouchEnd = (msg: SpaceMessage) => {
    const shouldReply = swipingId === msg.id && swipeOffset >= SWIPE_REPLY_THRESHOLD;
    touchStartRef.current = null;
    setSwipingId(null);
    setSwipeOffset(0);
    if (shouldReply) {
      startReply(msg);
    }
  };

  const handleManualRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      await refreshMessages();
    } finally {
      setTimeout(() => setIsRefreshing(false), 350);
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveSpaceId) return;
    if (!draft.trim() && !taggedCommitment) return;
    setSendError(null);
    const res = sendSpaceMessage(
      effectiveSpaceId,
      draft,
      taggedCommitment?.id || null,
      replyingToMessage?.id || null
    );
    if (!res.success) {
      setSendError(res.message || 'Could not send message.');
      return;
    }
    setDraft('');
    setReplyingToMessage(null);
    clearTaggedEvent();
    setShowEventPicker(false);
  };

  if (sharedSpaces.length === 0) {
    return (
      <div className="space-y-4 pt-1">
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
    <div className="flex-1 min-h-0 flex flex-col gap-2">
      {/* Space Switcher Pills (when user belongs to multiple shared spaces) */}
      {sharedSpaces.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 shrink-0">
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
                  setReplyingToMessage(null);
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

      {/* Main Full-View Chat Container */}
      <div className="flex-1 min-h-0 bg-white rounded-[28px] shadow-card border border-black/[0.03] flex flex-col overflow-hidden">
        {/* Chat Room Header */}
        <div className="px-3.5 py-2.5 border-b border-[#F4F6F8] flex items-center justify-between gap-2 bg-[#FAFAFB] shrink-0">
          <button
            type="button"
            onClick={() => {
              if (currentChatSpace) onManageSpace?.(currentChatSpace.id);
            }}
            className="flex items-center gap-2.5 min-w-0 text-left group active:opacity-80 transition-opacity"
            title="Manage space & members"
          >
            <div className="w-8 h-8 rounded-2xl bg-[#E6F8F3] text-[#00BA88] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-extrabold text-[#111315] truncate group-hover:text-[#00BA88] transition-colors">
                  {currentChatSpace?.name}
                </h3>
                <Lock className="w-3 h-3 text-[#00BA88] shrink-0" />
              </div>
              <p className="text-[11px] text-[#7E8695] truncate">
                {otherMembers.length > 0
                  ? `With ${otherMembers.map((m) => m.full_name?.split(' ')[0] || `@${m.username}`).join(', ')} · Tap to manage`
                  : currentChatSpace?.space_type === 'couple'
                    ? 'Tap to invite your partner'
                    : 'Tap to invite friends'}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={toggleSoundEnabled}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors active:scale-90 ${
                soundEnabled
                  ? 'bg-[#E6F8F3] text-[#00BA88]'
                  : 'bg-[#F4F6F8] text-[#A3AAB8]'
              }`}
              title={soundEnabled ? 'Notification sound on' : 'Notification sound muted'}
              aria-label={soundEnabled ? 'Mute notification sound' : 'Unmute notification sound'}
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => void handleManualRefresh()}
              className="w-8 h-8 rounded-full bg-[#F4F6F8] text-[#555A64] hover:text-[#111315] flex items-center justify-center transition-colors active:scale-90"
              title="Refresh messages"
              aria-label="Refresh messages"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#00BA88]' : ''}`} />
            </button>
          </div>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden touch-pan-y px-3.5 py-3 space-y-2.5 bg-[#F9FAFB]/60 overscroll-contain">
          {chatMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 space-y-2 text-[#7E8695]">
              <div className="w-10 h-10 rounded-2xl bg-white border border-black/[0.04] flex items-center justify-center text-[#00BA88]">
                <MessageCircle className="w-5 h-5" />
              </div>
              <p className="text-xs font-bold text-[#111315]">Start the conversation</p>
              <p className="text-[11px] max-w-[240px] leading-relaxed">
                Messages here stay private between you and the members of {currentChatSpace?.name}. Slide any message right to reply, or tap the calendar icon to tag a plan.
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
              const isHighlighted = highlightedMessageId === msg.id;
              const isSending = sendingMessageIds.includes(msg.id);
              const isSeen = Boolean(msg.seen_at);
              const activeOffset = swipingId === msg.id ? swipeOffset : 0;

              const refEvent = msg.commitment_id
                ? commitments.find((c) => c.id === msg.commitment_id) || null
                : null;
              const repliedMsg = msg.reply_to_id
                ? spaceMessages.find((m) => m.id === msg.reply_to_id) || null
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

                  <div
                    ref={(el) => {
                      messageRefs.current[msg.id] = el;
                    }}
                    onTouchStart={(e) => handleTouchStart(e, msg.id)}
                    onTouchMove={(e) => handleTouchMove(e, msg.id)}
                    onTouchEnd={() => handleTouchEnd(msg)}
                    onTouchCancel={() => {
                      touchStartRef.current = null;
                      setSwipingId(null);
                      setSwipeOffset(0);
                    }}
                    className={`relative w-full flex flex-col select-none rounded-2xl transition-colors duration-300 overflow-x-clip ${
                      isMine ? 'items-end' : 'items-start'
                    } ${isHighlighted ? 'bg-[#E6F8F3]/80 px-1 py-0.5' : ''}`}
                  >
                    {/* Swipe-to-reply visual indicator behind bubble */}
                    {activeOffset > 4 && (
                      <div
                        className={`absolute left-1 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                          activeOffset >= SWIPE_REPLY_THRESHOLD
                            ? 'bg-[#00BA88] text-white scale-105'
                            : 'bg-[#EAECEF] text-[#7E8695]'
                        }`}
                        style={{ opacity: Math.min(1, activeOffset / SWIPE_REPLY_THRESHOLD) }}
                      >
                        <Reply className="w-3.5 h-3.5" />
                      </div>
                    )}

                    <div
                      style={{
                        transform: activeOffset ? `translateX(${activeOffset}px)` : undefined,
                        transition: swipingId === msg.id ? 'none' : 'transform 180ms ease-out',
                      }}
                      className={`flex flex-col w-full min-w-0 ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      {!isMine && (
                        <span className="text-[10px] font-bold text-[#7E8695] ml-2 mb-0.5">
                          {getSenderName(msg.sender_id)}
                        </span>
                      )}

                      <div className="flex items-center gap-1.5 max-w-[85%] min-w-0">
                        {isMine && isSelected && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => startReply(msg)}
                              className="p-1.5 rounded-full bg-[#F4F6F8] text-[#111315] hover:bg-[#EAECEF] active:scale-90 transition-transform"
                              title="Reply"
                              aria-label="Reply to message"
                            >
                              <Reply className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                deleteSpaceMessage(msg.id);
                                setSelectedMessageId(null);
                              }}
                              className="p-1.5 rounded-full bg-[#FFF0F4] text-[#FF3B69] hover:bg-[#FFE0E8] active:scale-90 transition-transform"
                              title="Delete message"
                              aria-label="Delete message"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        <div
                          onClick={() => setSelectedMessageId(isSelected ? null : msg.id)}
                          className={`min-w-0 max-w-full px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap break-words space-y-2 cursor-pointer ${
                            isMine
                              ? 'bg-[#181A1D] text-white rounded-2xl rounded-br-md'
                              : 'bg-white text-[#111315] rounded-2xl rounded-bl-md border border-black/[0.05] shadow-xs'
                          }`}
                        >
                          {/* Quoted Reply Reference */}
                          {msg.reply_to_id && (
                            repliedMsg ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  scrollToMessage(repliedMsg.id);
                                }}
                                className={`w-full text-left rounded-xl px-2.5 py-1.5 border-l-2 border-[#00BA88] ${
                                  isMine
                                    ? 'bg-white/10 hover:bg-white/15'
                                    : 'bg-[#F4F6F8] hover:bg-[#EAECEF]'
                                }`}
                              >
                                <div className="text-[10px] font-extrabold text-[#00BA88] truncate">
                                  {getSenderName(repliedMsg.sender_id)}
                                </div>
                                <div
                                  className={`text-[10px] line-clamp-2 ${
                                    isMine ? 'text-white/80' : 'text-[#555A64]'
                                  }`}
                                >
                                  {repliedMsg.content}
                                </div>
                              </button>
                            ) : (
                              <div
                                className={`text-[10px] italic px-2.5 py-1 rounded-xl border-l-2 border-[#A3AAB8] ${
                                  isMine ? 'bg-white/10 text-white/60' : 'bg-[#F4F6F8] text-[#7E8695]'
                                }`}
                              >
                                Original message deleted
                              </div>
                            )
                          )}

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

                        {!isMine && isSelected && (
                          <button
                            type="button"
                            onClick={() => startReply(msg)}
                            className="p-1.5 rounded-full bg-[#F4F6F8] text-[#111315] hover:bg-[#EAECEF] active:scale-90 transition-transform shrink-0"
                            title="Reply"
                            aria-label="Reply to message"
                          >
                            <Reply className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Timestamp + Delivered/Seen Ticks */}
                      <div className="flex items-center gap-1 mt-0.5 mx-1.5">
                        <span className="text-[9px] text-[#A3AAB8]">
                          {formatMessageTime(msg.created_at)}
                        </span>
                        {isMine && (
                          <span
                            className="inline-flex items-center"
                            title={isSending ? 'Sending' : isSeen ? 'Seen' : 'Delivered'}
                            aria-label={isSending ? 'Sending' : isSeen ? 'Seen' : 'Delivered'}
                          >
                            {isSending ? (
                              <Check className="w-3 h-3 text-[#A3AAB8] stroke-[2.5]" />
                            ) : isSeen ? (
                              <CheckCheck className="w-3.5 h-3.5 text-[#00BA88] stroke-[2.5]" />
                            ) : (
                              <CheckCheck className="w-3.5 h-3.5 text-[#A3AAB8] stroke-[2.3]" />
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </React.Fragment>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Inline Plan Picker Drawer */}
        {showEventPicker && (
          <div className="border-t border-[#EAECEF] bg-[#FAFAFB] px-3 py-2.5 space-y-2 max-h-44 overflow-y-auto overscroll-contain shrink-0">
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

        {/* Replying-To Preview Bar */}
        {replyingToMessage && (
          <div className="px-3 py-2 bg-[#F4F6F8] border-t border-[#EAECEF] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0 border-l-2 border-[#00BA88] pl-2.5">
              <div className="min-w-0">
                <div className="text-[10px] font-extrabold text-[#00BA88]">
                  Replying to {getSenderName(replyingToMessage.sender_id)}
                </div>
                <div className="text-[11px] text-[#555A64] truncate">
                  {replyingToMessage.content}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setReplyingToMessage(null)}
              className="p-1 rounded-full text-[#7E8695] hover:bg-white/80 shrink-0"
              aria-label="Cancel reply"
              title="Cancel reply"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Selected Tagged Event Chip */}
        {taggedCommitment && (
          <div className="px-3 py-2 bg-[#E6F8F3] border-t border-[#00BA88]/15 flex items-center justify-between gap-2 shrink-0">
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
          <div className="px-4 py-1.5 bg-[#FFF0F4] text-[#FF3B69] text-[11px] font-bold shrink-0">
            {sendError}
          </div>
        )}

        {/* Message Composer */}
        <form
          onSubmit={handleSend}
          className="p-2.5 bg-white border-t border-[#F4F6F8] flex items-center gap-2 shrink-0"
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
            ref={inputRef}
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              replyingToMessage
                ? 'Write your reply...'
                : taggedCommitment
                  ? 'Add a note about this plan...'
                  : 'Write a message...'
            }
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
