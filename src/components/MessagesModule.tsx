'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useSynk } from '@/lib/store';
import { Lock, MessageCircle, Send, Trash2, Users } from 'lucide-react';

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

export function MessagesModule() {
  const {
    spaces,
    activeSpaceId,
    setActiveSpaceId,
    spaceMembers,
    spaceMessages,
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
  const bottomRef = useRef<HTMLDivElement | null>(null);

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

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveSpaceId || !draft.trim()) return;
    setSendError(null);
    const res = sendSpaceMessage(effectiveSpaceId, draft);
    if (!res.success) {
      setSendError(res.message || 'Could not send message.');
      return;
    }
    setDraft('');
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
              <p className="text-[11px] max-w-[230px] leading-relaxed">
                Messages here stay private between you and the members of {currentChatSpace?.name}.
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
                        className={`px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap break-words ${
                          isMine
                            ? 'bg-[#181A1D] text-white rounded-2xl rounded-br-md cursor-pointer'
                            : 'bg-white text-[#111315] rounded-2xl rounded-bl-md border border-black/[0.05] shadow-xs'
                        }`}
                      >
                        {msg.content}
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
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write a message..."
            maxLength={2000}
            className="flex-1 bg-[#F4F6F8] rounded-full px-4 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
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
