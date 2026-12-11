'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import { useSynk } from '@/lib/store';
import {
  isWebmAudioPath,
  pickUniversalAudioMime,
  prepareUniversalVoiceBlob,
} from '@/lib/voice-audio';
import { Commitment, SpaceMessage } from '@/types';
import { compressSnapImage } from '@/lib/snap-image';
import { SnapCamera } from './SnapCamera';
import {
  SNAP_STATE_LABEL,
  SNAP_VIEW_SECONDS,
  SWIPE_REPLY_THRESHOLD,
  getSnapState,
  canDeleteMessage,
  canEditMessage,
  getSwipeOffset,
  isDeletedMessage,
} from '@/lib/message-actions';
import {
  ArrowLeft,
  Calendar,
  Camera,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Loader2,
  Lock,
  MessageCircle,
  Ban,
  Mic,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Reply,
  Search,
  Send,
  Smile,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

const EmojiPicker = dynamic(() => import('emoji-picker-react'), {
  ssr: false,
  loading: () => (
    <div className="h-[300px] flex items-center justify-center bg-[#FAFAFB] text-[#A3AAB8] text-xs font-semibold gap-2">
      <Loader2 className="w-4 h-4 animate-spin text-[#00BA88]" />
      <span>Loading emojis...</span>
    </div>
  ),
});

const QUICK_REACTIONS = [
  '\u2764\uFE0F',
  '\u{1F602}',
  '\u{1F60D}',
  '\u{1F525}',
  '\u{1F44D}',
  '\u{1F622}',
];

function isEmojiOnlyMessage(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 24) return false;
  // Strip whitespace and verify 1 to 3 pictographic emoji clusters with no plain text
  const withoutSpaces = trimmed.replace(/\s+/g, '');
  if (!withoutSpaces) return false;
  const emojiClusterRegex = /^(?:\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*){1,3}$/u;
  return emojiClusterRegex.test(withoutSpaces);
}

interface MessagesModuleProps {
  initialChatSpaceId?: string | null;
  onClearInitialChatSpace?: () => void;
  initialTaggedCommitmentId?: string | null;
  onClearInitialTagged?: () => void;
  onOpenCommitment?: (commitment: Commitment) => void;
  onManageSpace?: (spaceId: string) => void;
  onThreadOpenChange?: (isOpen: boolean) => void;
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

function formatChatListTime(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  if (sameDay(d, today)) {
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  if (sameDay(d, yesterday)) return 'Yesterday';
  const diffDays = Math.floor((today.getTime() - d.getTime()) / 86400000);
  if (diffDays >= 0 && diffDays < 7) {
    return d.toLocaleDateString('en-US', { weekday: 'short' });
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function getSpaceInitials(name: string): string {
  const parts = name
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatEventSnippet(iso: string): string {
  const d = new Date(iso);
  const datePart = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const timePart = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${datePart} · ${timePart}`;
}

function formatAudioTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = String(safe % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

const WAVEFORM_BARS = [38, 68, 48, 86, 56, 96, 72, 42, 82, 100, 62, 46, 90, 74, 52, 66, 44, 58];
const MAX_VOICE_SECONDS = 120;

interface SnapViewerProps {
  url: string;
  senderName: string;
  onClose: () => void;
}

/** Full-screen, view-once snap with a countdown bar; closes on tap or when time runs out. */
function SnapViewer({ url, senderName, onClose }: SnapViewerProps) {
  const onCloseRef = useRef(onClose);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setStarted(true));
    const timer = setTimeout(() => onCloseRef.current(), SNAP_VIEW_SECONDS * 1000);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[200] bg-black flex flex-col select-none"
      onClick={() => onCloseRef.current()}
      onContextMenu={(e) => e.preventDefault()}
      role="dialog"
      aria-label={`Snap from ${senderName}`}
    >
      <div className="pt-[max(0.75rem,env(safe-area-inset-top))] px-3 space-y-2 shrink-0">
        <div className="h-1 rounded-full bg-white/25 overflow-hidden">
          <div
            className="h-full bg-white rounded-full"
            style={{
              width: started ? '0%' : '100%',
              transition: `width ${SNAP_VIEW_SECONDS}s linear`,
            }}
          />
        </div>
        <div className="flex items-center justify-between text-white">
          <span className="text-xs font-extrabold">Snap from {senderName}</span>
          <span className="text-[10px] font-semibold text-white/60">Tap to close</span>
        </div>
      </div>
      <div className="flex-1 min-h-0 flex items-center justify-center p-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt="Snap"
          draggable={false}
          className="max-w-full max-h-full object-contain pointer-events-none"
        />
      </div>
    </div>
  );
}

interface VoiceNotePlayerProps {
  audioPath: string;
  durationSec?: number | null;
  isMine: boolean;
  getVoiceNoteUrl: (path: string, options?: { forceRefresh?: boolean }) => Promise<string | null>;
}

function VoiceNotePlayer({ audioPath, durationSec, isMine, getVoiceNoteUrl }: VoiceNotePlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const pendingPlayRef = useRef(false);
  const retriedUrlRef = useRef(false);
  const isDirectUrl = audioPath.startsWith('blob:') || audioPath.startsWith('http');

  const [fetchedUrl, setFetchedUrl] = useState<{ path: string; url: string } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number>(durationSec && durationSec > 0 ? durationSec : 0);
  const [loadError, setLoadError] = useState<string | null>(null);

  const audioUrl = isDirectUrl
    ? audioPath
    : fetchedUrl?.path === audioPath
      ? fetchedUrl.url
      : null;

  const progress = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;

  // Prefetch the signed URL as soon as the voice note mounts so tapping Play starts immediately
  useEffect(() => {
    retriedUrlRef.current = false;
    pendingPlayRef.current = false;
    if (isDirectUrl) return;

    let cancelled = false;
    void getVoiceNoteUrl(audioPath).then((resolved) => {
      if (!cancelled && resolved) {
        setFetchedUrl({ path: audioPath, url: resolved });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [audioPath, isDirectUrl, getVoiceNoteUrl]);

  // If user tapped Play before prefetch completed, trigger playback as soon as React applies audioUrl
  useEffect(() => {
    if (!audioUrl || !pendingPlayRef.current) return;
    const audio = audioRef.current;
    if (!audio) return;
    pendingPlayRef.current = false;
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        setIsBuffering(false);
        setLoadError('Tap again to play');
      });
    }
  }, [audioUrl]);

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      pendingPlayRef.current = false;
      audio.pause();
      return;
    }

    // Pause any other playing voice note first
    document.querySelectorAll('audio').forEach((el) => {
      if (el !== audio && !el.paused) {
        el.pause();
      }
    });

    setLoadError(null);

    // Fast path: signed URL is already prefetched -> invoke play() synchronously inside tap gesture
    if (audioUrl) {
      if (audio.readyState < 3) {
        setIsBuffering(true);
      }
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          setIsBuffering(false);
          setLoadError('Tap again to play');
        });
      }
      return;
    }

    // Slow path: user tapped before prefetch finished -> resolve URL and auto-play once loaded
    pendingPlayRef.current = true;
    setIsLoading(true);
    void getVoiceNoteUrl(audioPath)
      .then((resolved) => {
        if (!resolved) {
          pendingPlayRef.current = false;
          setLoadError('Audio unavailable');
          return;
        }
        setFetchedUrl({ path: audioPath, url: resolved });
      })
      .finally(() => {
        setIsLoading(false);
      });
  };

  const handleAudioError = () => {
    setIsPlaying(false);
    setIsBuffering(false);

    // Retry once with a fresh signed URL in case a cached URL expired
    if (!retriedUrlRef.current && !isDirectUrl) {
      retriedUrlRef.current = true;
      void getVoiceNoteUrl(audioPath, { forceRefresh: true }).then((fresh) => {
        if (fresh && fresh !== audioUrl) {
          setLoadError(null);
          setFetchedUrl({ path: audioPath, url: fresh });
        } else {
          const audio = audioRef.current;
          const cannotPlayWebm =
            isWebmAudioPath(audioPath) && (!audio || audio.canPlayType('audio/webm') === '');
          setLoadError(cannotPlayWebm ? 'Unsupported format on iPhone' : 'Could not play audio');
        }
      });
      return;
    }

    const audio = audioRef.current;
    const cannotPlayWebm =
      isWebmAudioPath(audioPath) && (!audio || audio.canPlayType('audio/webm') === '');
    setLoadError(cannotPlayWebm ? 'Unsupported format on iPhone' : 'Could not play audio');
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    const total = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duration;
    if (!total || total <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * total;
    setCurrentTime(audio.currentTime);
  };

  return (
    <div
      className="flex items-center gap-2.5 min-w-[200px] max-w-full py-0.5"
      onClick={(e) => e.stopPropagation()}
    >
      <audio
        ref={audioRef}
        src={audioUrl || undefined}
        preload="auto"
        playsInline
        onPlay={() => setIsPlaying(true)}
        onPlaying={() => {
          setIsPlaying(true);
          setIsBuffering(false);
          setLoadError(null);
        }}
        onWaiting={() => setIsBuffering(true)}
        onCanPlay={() => setIsBuffering(false)}
        onPause={() => {
          setIsPlaying(false);
          setIsBuffering(false);
        }}
        onEnded={() => {
          setIsPlaying(false);
          setIsBuffering(false);
          setCurrentTime(0);
        }}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setDuration(d);
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
        }}
        onError={handleAudioError}
      />

      <button
        type="button"
        onClick={togglePlay}
        disabled={isLoading}
        aria-label={isPlaying ? 'Pause voice note' : 'Play voice note'}
        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-90 ${
          isMine
            ? 'bg-[#00BA88] text-white'
            : 'bg-[#E6F8F3] text-[#00BA88]'
        }`}
      >
        {isLoading || isBuffering ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : isPlaying ? (
          <Pause className="w-4 h-4 fill-current" />
        ) : (
          <Play className="w-4 h-4 fill-current ml-0.5" />
        )}
      </button>

      <div className="flex-1 min-w-0 space-y-1">
        <div
          onClick={handleSeek}
          role="slider"
          aria-label="Voice note progress"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={0}
          className="h-6 flex items-center gap-[3px] cursor-pointer"
        >
          {WAVEFORM_BARS.map((heightPct, i) => {
            const barProgress = (i + 1) / WAVEFORM_BARS.length;
            const isPlayed = progress > 0 && barProgress <= progress + 0.03;
            return (
              <span
                key={i}
                style={{ height: `${Math.max(24, heightPct)}%` }}
                className={`flex-1 rounded-full transition-colors ${
                  isPlayed
                    ? 'bg-[#00BA88]'
                    : isMine
                      ? 'bg-white/30'
                      : 'bg-[#D6DBE3]'
                }`}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[10px] font-semibold tabular-nums">
          <span className={isMine ? 'text-white/75' : 'text-[#7E8695]'}>
            {loadError ? loadError : isPlaying || currentTime > 0 ? formatAudioTime(currentTime) : formatAudioTime(duration)}
          </span>
          {!loadError && (
            <span className={isMine ? 'text-white/50' : 'text-[#A3AAB8]'}>
              Voice note
            </span>
          )}
        </div>
      </div>
    </div>
  );
}


export function MessagesModule({
  initialChatSpaceId,
  onClearInitialChatSpace,
  initialTaggedCommitmentId,
  onClearInitialTagged,
  onOpenCommitment,
  onManageSpace,
  onThreadOpenChange,
}: MessagesModuleProps = {}) {
  const {
    spaces,
    spaceMembers,
    spaceMessages,
    sendingMessageIds,
    commitments,
    currentUser,
    soundEnabled,
    toggleSoundEnabled,
    sendSpaceMessage,
    sendVoiceMessage,
    getVoiceNoteUrl,
    prefetchVoiceNoteUrls,
    toggleMessageReaction,
    deleteSpaceMessage,
    editSpaceMessage,
    sendSnap,
    openSnap,
    expireOldSnaps,
    markChatSeen,
    markSpaceMessagesSeen,
    refreshMessages,
  } = useSynk();

  const sharedSpaces = spaces.filter((s) => s.space_type === 'couple' || s.space_type === 'circle');

  // Chat navigation is strictly local to Chat (never mutates global activeSpaceId).
  // null = WhatsApp-style Chats list; string = open full-screen conversation thread.
  const [openChatSpaceId, setOpenChatSpaceId] = useState<string | null>(
    initialChatSpaceId && sharedSpaces.some((s) => s.id === initialChatSpaceId)
      ? initialChatSpaceId
      : null
  );
  const [prevInitialChatSpaceId, setPrevInitialChatSpaceId] = useState<string | null>(
    initialChatSpaceId || null
  );
  const [chatSearch, setChatSearch] = useState('');

  if ((initialChatSpaceId || null) !== prevInitialChatSpaceId) {
    setPrevInitialChatSpaceId(initialChatSpaceId || null);
    if (initialChatSpaceId && sharedSpaces.some((s) => s.id === initialChatSpaceId)) {
      setOpenChatSpaceId(initialChatSpaceId);
    }
  }

  const effectiveSpaceId =
    openChatSpaceId && sharedSpaces.some((s) => s.id === openChatSpaceId) ? openChatSpaceId : '';

  const currentChatSpace = effectiveSpaceId
    ? sharedSpaces.find((s) => s.id === effectiveSpaceId) || null
    : null;

  const [draft, setDraft] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [replyingToMessage, setReplyingToMessage] = useState<SpaceMessage | null>(null);
  const [editingMessage, setEditingMessage] = useState<SpaceMessage | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showEventPicker, setShowEventPicker] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [reactingToMessageId, setReactingToMessageId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Jump-to-latest button when scrolled up
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [unseenWhileScrolledUp, setUnseenWhileScrolledUp] = useState(0);
  const nearBottomRef = useRef(true);
  const lastFeedStateRef = useRef<{ spaceId: string; count: number }>({ spaceId: '', count: 0 });

  // Snaps (disappearing photos)
  const snapInputRef = useRef<HTMLInputElement | null>(null);
  const [snapDraft, setSnapDraft] = useState<{
    blob: Blob;
    url: string;
    replyTo: SpaceMessage | null;
  } | null>(null);
  const [isPreparingSnap, setIsPreparingSnap] = useState(false);
  const [showSnapCamera, setShowSnapCamera] = useState(false);
  const [isSendingSnap, setIsSendingSnap] = useState(false);
  const [openingSnapId, setOpeningSnapId] = useState<string | null>(null);
  const [viewingSnap, setViewingSnap] = useState<{ url: string; senderName: string } | null>(null);
  const snapExpiryCheckedRef = useRef<Set<string>>(new Set());

  // Voice note recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isUploadingVoice, setIsUploadingVoice] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordTicksRef = useRef<number>(0);
  const cancelRecordingRef = useRef<boolean>(false);
  const recordContextRef = useRef<{
    spaceId: string;
    commitmentId: string | null;
    replyToId: string | null;
  } | null>(null);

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

  const feedRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const pushedChatHistoryRef = useRef(false);
  const isThreadOpenRef = useRef(false);
  const closeFromPopStateRef = useRef<() => void>(() => {});

  if ((initialTaggedCommitmentId || null) !== prevInitialTaggedId) {
    setPrevInitialTaggedId(initialTaggedCommitmentId || null);
    if (initialTaggedCommitmentId) {
      setTaggedCommitmentId(initialTaggedCommitmentId);
    }
  }

  // Inform parent layout when a full-screen conversation thread is open
  useEffect(() => {
    const isOpen = Boolean(currentChatSpace);
    isThreadOpenRef.current = isOpen;
    onThreadOpenChange?.(isOpen);

    if (isOpen && currentChatSpace && !pushedChatHistoryRef.current && typeof window !== 'undefined') {
      const baseUrl = `${window.location.pathname}${window.location.search}`;
      window.history.pushState(
        { ...(window.history.state || {}), synkLayer: 'chat-thread', spaceId: currentChatSpace.id },
        '',
        `${baseUrl}#chat-thread`
      );
      pushedChatHistoryRef.current = true;
    }
  }, [currentChatSpace, onThreadOpenChange]);

  // Handle phone/browser Back button while inside an open chat conversation
  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      if (!isThreadOpenRef.current) return;
      const state = event.state as { synkLayer?: string } | null;
      if (state?.synkLayer === 'chat-thread') return;
      pushedChatHistoryRef.current = false;
      closeFromPopStateRef.current();
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  useEffect(() => {
    return () => {
      pushedChatHistoryRef.current = false;
      isThreadOpenRef.current = false;
      onThreadOpenChange?.(false);
    };
  }, [onThreadOpenChange]);

  useEffect(() => {
    if (initialChatSpaceId) {
      onClearInitialChatSpace?.();
    }
  }, [initialChatSpaceId, onClearInitialChatSpace]);

  const spaceEvents = [...commitments]
    .filter((c) => c.space_id === effectiveSpaceId && c.visibility !== 'private')
    .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());

  const taggedCommitment = taggedCommitmentId
    ? spaceEvents.find((c) => c.id === taggedCommitmentId) || null
    : null;

  const chatMessages = effectiveSpaceId
    ? spaceMessages.filter((m) => m.space_id === effectiveSpaceId)
    : [];

  // Mark messages as seen only when the user opens that specific chat thread
  useEffect(() => {
    if (!effectiveSpaceId) return;
    markChatSeen();
    markSpaceMessagesSeen(effectiveSpaceId);
  }, [markChatSeen, markSpaceMessagesSeen, chatMessages.length, effectiveSpaceId]);

  // Batch-prefetch signed URLs for voice notes in this thread so Play starts immediately
  useEffect(() => {
    if (!effectiveSpaceId) return;
    const paths = chatMessages
      .map((m) => m.audio_path)
      .filter((p): p is string => Boolean(p && !p.startsWith('blob:') && !p.startsWith('http')));
    if (paths.length > 0) {
      void prefetchVoiceNoteUrls(paths);
    }
  }, [effectiveSpaceId, chatMessages.length, prefetchVoiceNoteUrls]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-scroll only the internal messages feed (never the outer document viewport).
  // Like WhatsApp: when you've scrolled up to read older messages, new ones don't yank
  // you down; they're counted on the jump-to-latest button instead.
  useEffect(() => {
    if (!effectiveSpaceId) {
      // Chat closed: reopening any thread (even the same one) starts at the latest message
      lastFeedStateRef.current = { spaceId: '', count: 0 };
      return;
    }
    const feed = feedRef.current;
    if (!feed) return;
    const count = chatMessages.length;
    const prev = lastFeedStateRef.current;
    lastFeedStateRef.current = { spaceId: effectiveSpaceId, count };
    const spaceChanged = prev.spaceId !== effectiveSpaceId;
    if (spaceChanged) {
      // Opening a chat lands straight on the latest message (no slow scroll from the top)
      nearBottomRef.current = true;
      feed.scrollTop = feed.scrollHeight;
      const frame = requestAnimationFrame(() => {
        feed.scrollTop = feed.scrollHeight;
      });
      return () => cancelAnimationFrame(frame);
    }
    if (count <= prev.count) return;
    const latest = chatMessages[count - 1];
    if (nearBottomRef.current || latest?.sender_id === currentUser.id) {
      feed.scrollTo({ top: feed.scrollHeight, behavior: 'smooth' });
      return;
    }
    const added = count - prev.count;
    const frame = requestAnimationFrame(() => setUnseenWhileScrolledUp((n) => n + added));
    return () => cancelAnimationFrame(frame);
  }, [chatMessages.length, effectiveSpaceId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleFeedScroll = () => {
    const feed = feedRef.current;
    if (!feed) return;
    const distance = feed.scrollHeight - feed.scrollTop - feed.clientHeight;
    nearBottomRef.current = distance < 120;
    const shouldShow = distance > 320;
    setShowJumpToLatest((prev) => (prev === shouldShow ? prev : shouldShow));
    if (distance < 120) setUnseenWhileScrolledUp((n) => (n === 0 ? n : 0));
  };

  const jumpToLatest = () => {
    const feed = feedRef.current;
    if (!feed) return;
    nearBottomRef.current = true;
    feed.scrollTo({ top: feed.scrollHeight, behavior: 'smooth' });
    setUnseenWhileScrolledUp(0);
  };

  // Clear out snaps left unopened for a week (frees their photos in storage)
  useEffect(() => {
    if (!effectiveSpaceId || snapExpiryCheckedRef.current.has(effectiveSpaceId)) return;
    snapExpiryCheckedRef.current.add(effectiveSpaceId);
    void expireOldSnaps(effectiveSpaceId);
  }, [effectiveSpaceId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep latest messages visible above the soft keyboard on iPhone/Android without shifting outer viewport
  useEffect(() => {
    if (!effectiveSpaceId || typeof window === 'undefined' || !window.visualViewport) return;
    const keepBottomOnKeyboard = () => {
      const feed = feedRef.current;
      if (!feed) return;
      requestAnimationFrame(() => {
        feed.scrollTop = feed.scrollHeight;
      });
    };
    window.visualViewport.addEventListener('resize', keepBottomOnKeyboard);
    return () => {
      window.visualViewport?.removeEventListener('resize', keepBottomOnKeyboard);
    };
  }, [effectiveSpaceId]);

  // Clean up microphone stream & recorder if user leaves chat
  useEffect(() => {
    return () => {
      cancelRecordingRef.current = true;
      if (recordTimerRef.current) {
        clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
      mediaRecorderRef.current = null;
    };
  }, []);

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
    if (isDeletedMessage(msg)) return;
    if (editingMessage) {
      setEditingMessage(null);
      setDraft('');
    }
    setReplyingToMessage(msg);
    setSelectedMessageId(null);
    setConfirmDeleteId(null);
    setTimeout(() => inputRef.current?.focus(), 20);
  };

  const startEdit = (msg: SpaceMessage) => {
    if (!canEditMessage(msg, currentUser.id)) return;
    setEditingMessage(msg);
    setReplyingToMessage(null);
    setDraft(msg.content);
    setSelectedMessageId(null);
    setConfirmDeleteId(null);
    setSendError(null);
  };

  // Once the composer shows the message being edited, focus it with the caret at the end
  const editingMessageId = editingMessage?.id ?? null;
  useEffect(() => {
    if (!editingMessageId) return;
    const frame = requestAnimationFrame(() => {
      const input = inputRef.current;
      if (!input) return;
      input.focus();
      const end = input.value.length;
      input.setSelectionRange(end, end);
    });
    return () => cancelAnimationFrame(frame);
  }, [editingMessageId]);

  const cancelEdit = () => {
    setEditingMessage(null);
    setDraft('');
  };

  const handleSnapFile = async (file?: File) => {
    if (snapInputRef.current) snapInputRef.current.value = '';
    if (!file || !effectiveSpaceId) return;
    setSendError(null);
    setIsPreparingSnap(true);
    try {
      const blob = await compressSnapImage(file);
      setShowSnapCamera(false);
      setSnapDraft({ blob, url: URL.createObjectURL(blob), replyTo: replyingToMessage });
    } catch (err: unknown) {
      setSendError(err instanceof Error ? err.message : 'Could not prepare that photo.');
    } finally {
      setIsPreparingSnap(false);
    }
  };

  const openSnapCamera = () => {
    setSendError(null);
    setShowEmojiPicker(false);
    setShowEventPicker(false);
    setShowSnapCamera(true);
  };

  const handleCameraCapture = (photo: Blob) => {
    setShowSnapCamera(false);
    setSnapDraft({ blob: photo, url: URL.createObjectURL(photo), replyTo: replyingToMessage });
  };

  const retakeSnap = () => {
    if (snapDraft) URL.revokeObjectURL(snapDraft.url);
    setSnapDraft(null);
    setShowSnapCamera(true);
  };

  const discardSnapDraft = () => {
    if (snapDraft) URL.revokeObjectURL(snapDraft.url);
    setSnapDraft(null);
  };

  const confirmSendSnap = async () => {
    if (!snapDraft || !effectiveSpaceId || isSendingSnap) return;
    setIsSendingSnap(true);
    const res = await sendSnap(effectiveSpaceId, snapDraft.blob, snapDraft.replyTo?.id ?? null);
    setIsSendingSnap(false);
    if (!res.success) {
      setSendError(res.message || 'Could not send the snap.');
      return;
    }
    URL.revokeObjectURL(snapDraft.url);
    setSnapDraft(null);
    if (snapDraft.replyTo) setReplyingToMessage(null);
  };

  const handleOpenSnap = async (msg: SpaceMessage) => {
    if (openingSnapId) return;
    setOpeningSnapId(msg.id);
    setSendError(null);
    const res = await openSnap(msg.id);
    setOpeningSnapId(null);
    if (!res.success || !res.url) {
      setSendError(res.message || 'Could not open the snap.');
      return;
    }
    setViewingSnap({ url: res.url, senderName: getSenderName(msg.sender_id) });
  };

  const closeSnapViewer = () => {
    setViewingSnap((prev) => {
      if (prev?.url.startsWith('blob:')) URL.revokeObjectURL(prev.url);
      return null;
    });
  };

  const scrollToMessage = (messageId: string) => {
    const el = messageRefs.current[messageId];
    const feed = feedRef.current;
    if (!el || !feed) return;
    const feedRect = feed.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const targetTop = feed.scrollTop + (elRect.top - feedRect.top) - feed.clientHeight / 2 + elRect.height / 2;
    feed.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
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

  const handleTouchMove = (e: React.TouchEvent, msgId: string, isMine: boolean) => {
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
      // Your own messages slide left (toward the middle); others slide right
      const towardMiddle = isMine ? dx < -8 : dx > 8;
      if (towardMiddle && Math.abs(dx) > Math.abs(dy) * 1.2) {
        start.lockedHorizontal = true;
      } else {
        return;
      }
    }

    setSwipeOffset(getSwipeOffset(dx, isMine));
  };

  const handleTouchEnd = (msg: SpaceMessage) => {
    const shouldReply =
      swipingId === msg.id && Math.abs(swipeOffset) >= SWIPE_REPLY_THRESHOLD && !isDeletedMessage(msg);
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

  const stopMicTracks = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    mediaRecorderRef.current = null;
  };

  const cancelRecording = () => {
    cancelRecordingRef.current = true;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // ignore
      }
    }
    stopMicTracks();
    audioChunksRef.current = [];
    setIsRecording(false);
    setRecordingSeconds(0);
  };

  const finishRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') return;
    recordContextRef.current = {
      spaceId: effectiveSpaceId,
      commitmentId: taggedCommitment?.id || null,
      replyToId: replyingToMessage?.id || null,
    };
    cancelRecordingRef.current = false;
    try {
      recorder.stop();
    } catch {
      cancelRecording();
    }
  };

  const startRecording = async () => {
    if (isRecording || isUploadingVoice || !effectiveSpaceId) return;
    setSendError(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setSendError('Voice notes are not supported in this browser.');
      return;
    }

    // Pause any voice note currently playing
    document.querySelectorAll('audio').forEach((el) => {
      if (!el.paused) el.pause();
    });

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setSendError('Allow microphone access to record a voice note.');
      return;
    }

    const chosenMime = pickUniversalAudioMime();
    let recorder: MediaRecorder;
    try {
      const options: MediaRecorderOptions = { audioBitsPerSecond: 48000 };
      if (chosenMime) options.mimeType = chosenMime;
      recorder = new MediaRecorder(stream, options);
    } catch {
      try {
        recorder = chosenMime ? new MediaRecorder(stream, { mimeType: chosenMime }) : new MediaRecorder(stream);
      } catch {
        recorder = new MediaRecorder(stream);
      }
    }

    mediaStreamRef.current = stream;
    mediaRecorderRef.current = recorder;
    audioChunksRef.current = [];
    cancelRecordingRef.current = false;
    recordTicksRef.current = 0;
    recordContextRef.current = {
      spaceId: effectiveSpaceId,
      commitmentId: taggedCommitment?.id || null,
      replyToId: replyingToMessage?.id || null,
    };

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        audioChunksRef.current.push(event.data);
      }
    };

    recorder.onstop = () => {
      const elapsedSec = Math.max(1, Math.round(recordTicksRef.current / 4));
      const wasCanceled = cancelRecordingRef.current;
      const chunks = [...audioChunksRef.current];
      const mime = recorder.mimeType || chosenMime || 'audio/mp4';
      const ctx = recordContextRef.current;

      stopMicTracks();
      audioChunksRef.current = [];
      recordTicksRef.current = 0;
      setIsRecording(false);
      setRecordingSeconds(0);

      if (wasCanceled || !ctx?.spaceId || chunks.length === 0) return;

      const rawBlob = new Blob(chunks, { type: mime });
      setIsUploadingVoice(true);
      void prepareUniversalVoiceBlob(rawBlob)
        .then((universalBlob) =>
          sendVoiceMessage(
            ctx.spaceId,
            universalBlob,
            elapsedSec,
            ctx.commitmentId,
            ctx.replyToId
          )
        )
        .then((res) => {
          setIsUploadingVoice(false);
          if (!res.success) {
            setSendError(res.message || 'Could not send voice note.');
            return;
          }
          setReplyingToMessage(null);
          clearTaggedEvent();
          setShowEventPicker(false);
        });
    };

    recorder.start();
    setShowEventPicker(false);
    setShowEmojiPicker(false);
    setReactingToMessageId(null);
    setIsRecording(true);
    setRecordingSeconds(0);

    recordTimerRef.current = setInterval(() => {
      recordTicksRef.current += 1;
      const secs = Math.floor(recordTicksRef.current / 4);
      setRecordingSeconds(secs);
      if (secs >= MAX_VOICE_SECONDS) {
        finishRecording();
      }
    }, 250);
  };

  const insertEmojiIntoDraft = (emoji: string) => {
    const input = inputRef.current;
    if (!input) {
      setDraft((prev) => (prev + emoji).slice(0, 2000));
      return;
    }
    const start = input.selectionStart ?? draft.length;
    const end = input.selectionEnd ?? draft.length;
    const nextValue = (draft.slice(0, start) + emoji + draft.slice(end)).slice(0, 2000);
    setDraft(nextValue);
    const nextCursor = Math.min(nextValue.length, start + emoji.length);
    requestAnimationFrame(() => {
      input.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const handleEmojiSelect = (emojiData: { emoji: string }) => {
    if (reactingToMessageId) {
      toggleMessageReaction(reactingToMessageId, emojiData.emoji);
      setReactingToMessageId(null);
      setShowEmojiPicker(false);
      setSelectedMessageId(null);
      return;
    }
    insertEmojiIntoDraft(emojiData.emoji);
  };

  const openReactionPicker = (messageId: string) => {
    setReactingToMessageId(messageId);
    setShowEventPicker(false);
    setShowEmojiPicker(true);
    setSelectedMessageId(null);
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveSpaceId) return;
    if (editingMessage) {
      if (!draft.trim()) return;
      setSendError(null);
      const res = editSpaceMessage(editingMessage.id, draft);
      if (!res.success) {
        setSendError(res.message || 'Could not edit message.');
        return;
      }
      setEditingMessage(null);
      setDraft('');
      return;
    }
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
    setShowEmojiPicker(false);
    setReactingToMessageId(null);
  };

  const openChatThread = (spaceId: string) => {
    if (isRecording) cancelRecording();
    setOpenChatSpaceId(spaceId);
    setSelectedMessageId(null);
    setReplyingToMessage(null);
    setEditingMessage(null);
    setConfirmDeleteId(null);
    setShowEventPicker(false);
    setShowEmojiPicker(false);
    setReactingToMessageId(null);
    setSendError(null);
  };

  const resetChatThreadState = () => {
    if (isRecording) cancelRecording();
    setOpenChatSpaceId(null);
    setShowSnapCamera(false);
    setSelectedMessageId(null);
    setReplyingToMessage(null);
    setEditingMessage(null);
    setConfirmDeleteId(null);
    setDraft('');
    clearTaggedEvent();
    setShowEventPicker(false);
    setShowEmojiPicker(false);
    setReactingToMessageId(null);
    setSendError(null);
  };

  useEffect(() => {
    closeFromPopStateRef.current = resetChatThreadState;
  });

  const closeChatThread = () => {
    const shouldPop =
      pushedChatHistoryRef.current &&
      typeof window !== 'undefined' &&
      (window.history.state as { synkLayer?: string } | null)?.synkLayer === 'chat-thread';

    pushedChatHistoryRef.current = false;
    isThreadOpenRef.current = false;
    resetChatThreadState();

    if (shouldPop) {
      window.history.back();
    }
  };

  if (sharedSpaces.length === 0) {
    return (
      <div className="space-y-4 pt-1">
        <div>
          <h2 className="text-base font-extrabold text-[#111315] tracking-tight">Chats</h2>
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

  // ==================================================================
  // VIEW 1: WhatsApp-style Chats List (no global space switching)
  // ==================================================================
  if (!currentChatSpace) {
    const query = chatSearch.trim().toLowerCase();

    const chatThreads = sharedSpaces
      .map((space) => {
        const msgs = spaceMessages.filter((m) => m.space_id === space.id);
        const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1] : null;
        const unreadCount = msgs.filter(
          (m) => m.sender_id !== currentUser.id && !m.seen_at
        ).length;
        const members = spaceMembers.filter((m) => m.space_id === space.id);
        const others = members.filter((m) => m.user_id !== currentUser.id);
        const memberNames = others.map((m) => m.full_name?.split(' ')[0] || `@${m.username}`);

        let lastSenderName = '';
        if (lastMsg && lastMsg.sender_id !== currentUser.id) {
          const sender = members.find((m) => m.user_id === lastMsg.sender_id);
          lastSenderName =
            sender?.full_name?.split(' ')[0] ||
            (sender?.username ? `@${sender.username}` : space.partner_name || 'Member');
        }

        return {
          space,
          lastMsg,
          unreadCount,
          memberNames,
          lastSenderName,
          sortTime: lastMsg ? new Date(lastMsg.created_at).getTime() : 0,
        };
      })
      .sort((a, b) => {
        if (b.sortTime !== a.sortTime) return b.sortTime - a.sortTime;
        return a.space.name.localeCompare(b.space.name);
      });

    const filteredThreads = query
      ? chatThreads.filter((t) => {
          const haystack = [
            t.space.name,
            t.space.partner_name || '',
            ...t.memberNames,
            t.lastMsg?.content || '',
          ]
            .join(' ')
            .toLowerCase();
          return haystack.includes(query);
        })
      : chatThreads;

    const totalUnreadThreads = chatThreads.reduce((acc, t) => acc + t.unreadCount, 0);

    return (
      <div className="space-y-3 pt-1">
        {/* Chats List Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-[#111315] tracking-tight">Chats</h2>
            <p className="text-xs text-[#7E8695] mt-0.5">
              {totalUnreadThreads > 0
                ? `${totalUnreadThreads} unread ${totalUnreadThreads === 1 ? 'message' : 'messages'} · ${sharedSpaces.length} ${sharedSpaces.length === 1 ? 'chat' : 'chats'}`
                : `${sharedSpaces.length} private ${sharedSpaces.length === 1 ? 'chat' : 'chats'}`}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleSoundEnabled}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors active:scale-90 shadow-xs ${
                soundEnabled
                  ? 'bg-[#E6F8F3] text-[#00BA88]'
                  : 'bg-white text-[#A3AAB8] border border-black/[0.04]'
              }`}
              title={soundEnabled ? 'Notification sound on' : 'Notification sound muted'}
              aria-label={soundEnabled ? 'Mute notification sound' : 'Unmute notification sound'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => void handleManualRefresh()}
              className="w-9 h-9 rounded-full bg-white border border-black/[0.04] text-[#555A64] hover:text-[#111315] flex items-center justify-center transition-colors active:scale-90 shadow-xs"
              title="Refresh chats"
              aria-label="Refresh chats"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-[#00BA88]' : ''}`} />
            </button>
          </div>
        </div>

        {/* Search Chats (shown when user has 2+ shared spaces) */}
        {sharedSpaces.length >= 2 && (
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#A3AAB8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={chatSearch}
              onChange={(e) => setChatSearch(e.target.value)}
              placeholder="Search chats..."
              className="w-full bg-white rounded-full pl-9 pr-9 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] shadow-xs border border-black/[0.03] focus:outline-none focus:ring-2 focus:ring-[#00BA88]/20"
            />
            {chatSearch && (
              <button
                type="button"
                onClick={() => setChatSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#A3AAB8] hover:text-[#111315]"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* WhatsApp-style Vertical Chat List */}
        <div className="bg-white rounded-[28px] shadow-card border border-black/[0.03] overflow-hidden divide-y divide-[#F4F6F8]">
          {filteredThreads.length === 0 ? (
            <div className="py-10 px-5 text-center text-xs text-[#7E8695]">
              No chats match &ldquo;{chatSearch}&rdquo;.
            </div>
          ) : (
            filteredThreads.map(({ space, lastMsg, unreadCount, memberNames, lastSenderName }) => {
              const isCouple = space.space_type === 'couple';
              const isLastMine = lastMsg?.sender_id === currentUser.id;
              const isLastVoice = Boolean(lastMsg?.audio_path);
              const isLastPlanOnly = Boolean(lastMsg?.commitment_id && !lastMsg?.content?.trim() && !isLastVoice);

              return (
                <button
                  key={space.id}
                  type="button"
                  onClick={() => openChatThread(space.id)}
                  className="w-full px-4 py-3.5 flex items-center gap-3 text-left hover:bg-[#FAFAFB] active:bg-[#F4F6F8] transition-colors"
                >
                  {/* Circular Avatar */}
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 font-extrabold text-sm ${
                      isCouple
                        ? 'bg-[#E6F8F3] text-[#00BA88]'
                        : 'bg-[#EEF2FF] text-[#4F46E5]'
                    }`}
                  >
                    {isCouple ? getSpaceInitials(space.name) : <Users className="w-5 h-5 stroke-[2.2]" />}
                  </div>

                  {/* Name, Preview, Timestamp & Unread Badge */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-sm font-extrabold text-[#111315] truncate">
                          {space.name}
                        </span>
                        <Lock className="w-3 h-3 text-[#00BA88] shrink-0" />
                      </div>
                      {lastMsg && (
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            unreadCount > 0 ? 'text-[#00BA88] font-bold' : 'text-[#A3AAB8]'
                          }`}
                        >
                          {formatChatListTime(lastMsg.created_at)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <div
                        className={`text-xs truncate flex items-center gap-1 min-w-0 ${
                          unreadCount > 0 ? 'text-[#111315] font-semibold' : 'text-[#7E8695]'
                        }`}
                      >
                        {lastMsg ? (
                          <>
                            {isLastMine && (
                              <span className="inline-flex items-center shrink-0">
                                {lastMsg.seen_at ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-[#00BA88]" />
                                ) : (
                                  <Check className="w-3.5 h-3.5 text-[#A3AAB8]" />
                                )}
                              </span>
                            )}
                            {!isLastMine && !isCouple && lastSenderName && (
                              <span className="font-bold text-[#555A64] shrink-0">
                                {lastSenderName}:
                              </span>
                            )}
                            {isLastVoice ? (
                              <span className="inline-flex items-center gap-1 truncate">
                                <Mic className="w-3 h-3 text-[#00BA88] shrink-0" />
                                <span className="truncate">
                                  Voice note ({formatAudioTime(lastMsg.audio_duration || 0)})
                                </span>
                              </span>
                            ) : isLastPlanOnly ? (
                              <span className="inline-flex items-center gap-1 truncate">
                                <Calendar className="w-3 h-3 text-[#00BA88] shrink-0" />
                                <span className="truncate">Shared a plan</span>
                              </span>
                            ) : (
                              <span className="truncate">{lastMsg.content}</span>
                            )}
                          </>
                        ) : (
                          <span className="truncate text-[#A3AAB8]">
                            {memberNames.length > 0
                              ? `With ${memberNames.join(', ')} · Tap to start chatting`
                              : isCouple
                                ? 'Tap to start chatting with your partner'
                                : 'Tap to start chatting with friends'}
                          </span>
                        )}
                      </div>

                      {unreadCount > 0 ? (
                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#00BA88] text-white text-[11px] font-extrabold flex items-center justify-center shrink-0">
                          {unreadCount > 99 ? '99+' : unreadCount}
                        </span>
                      ) : (
                        <ChevronRight className="w-4 h-4 text-[#D0D5DD] shrink-0" />
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    );
  }

  // ==================================================================
  // VIEW 2: Full-Screen Conversation View (WhatsApp-style thread)
  // ==================================================================
  return (
    <div className="flex-1 min-h-0 h-full flex flex-col overflow-hidden">
      <div className="flex-1 min-h-0 bg-white sm:rounded-[28px] sm:shadow-card sm:border sm:border-black/[0.03] flex flex-col overflow-hidden">
        {/* Conversation Header with Back Button */}
        <div className="pt-safe px-3 py-2.5 border-b border-[#F4F6F8] flex items-center justify-between gap-2 bg-[#FAFAFB] shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={closeChatThread}
              className="w-9 h-9 rounded-full bg-[#F4F6F8] text-[#111315] hover:bg-[#EAECEF] flex items-center justify-center shrink-0 active:scale-90 transition-transform"
              title="Back to chats"
              aria-label="Back to chats"
            >
              <ArrowLeft className="w-4 h-4 stroke-[2.4]" />
            </button>

            <button
              type="button"
              onClick={() => onManageSpace?.(currentChatSpace.id)}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left group active:opacity-80 transition-opacity"
              title="Manage space & members"
            >
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 font-extrabold text-xs ${
                  currentChatSpace.space_type === 'couple'
                    ? 'bg-[#E6F8F3] text-[#00BA88]'
                    : 'bg-[#EEF2FF] text-[#4F46E5]'
                }`}
              >
                {currentChatSpace.space_type === 'couple' ? (
                  getSpaceInitials(currentChatSpace.name)
                ) : (
                  <Users className="w-4 h-4 stroke-[2.2]" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm font-extrabold text-[#111315] truncate group-hover:text-[#00BA88] transition-colors">
                    {currentChatSpace.name}
                  </h3>
                  <Lock className="w-3 h-3 text-[#00BA88] shrink-0" />
                </div>
                <p className="text-[11px] text-[#7E8695] truncate">
                  {otherMembers.length > 0
                    ? `${otherMembers.map((m) => m.full_name?.split(' ')[0] || `@${m.username}`).join(', ')} · Tap to manage`
                    : currentChatSpace.space_type === 'couple'
                      ? 'Tap to invite your partner'
                      : 'Tap to invite friends'}
                </p>
              </div>
            </button>
          </div>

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
        <div className="relative flex-1 min-h-0 flex flex-col">
        <div
          ref={feedRef}
          onScroll={handleFeedScroll}
          onClick={() => {
            if (selectedMessageId) setSelectedMessageId(null);
          }}
          className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden touch-pan-y px-3.5 py-3 space-y-2.5 bg-[#F9FAFB]/60 overscroll-contain"
        >
          {chatMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 space-y-2 text-[#7E8695]">
              <div className="w-10 h-10 rounded-2xl bg-white border border-black/[0.04] flex items-center justify-center text-[#00BA88]">
                <MessageCircle className="w-5 h-5" />
              </div>
              <p className="text-xs font-bold text-[#111315]">Start the conversation</p>
              <p className="text-[11px] max-w-[250px] leading-relaxed">
                Messages and voice notes stay private to {currentChatSpace?.name}. Slide any message to reply, tap a message to react, edit or delete it, tap the camera to send a disappearing snap, or tap the mic to record.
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
              const reactionEntries = msg.reactions
                ? Object.entries(msg.reactions).filter(([, users]) => Array.isArray(users) && users.length > 0)
                : [];
              const isDeleted = isDeletedMessage(msg);
              const isEdited = Boolean(msg.edited_at) && !isDeleted;
              const canEdit = canEditMessage(msg, currentUser.id);
              const canDelete = canDeleteMessage(msg, currentUser.id);
              const snapState =
                msg.is_snap && !isDeleted
                  ? getSnapState(msg, currentUser.id, { isSending })
                  : null;
              const isBigEmoji =
                !snapState && !isDeleted && !msg.audio_path && !msg.commitment_id && isEmojiOnlyMessage(msg.content);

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
                    onTouchMove={(e) => handleTouchMove(e, msg.id, isMine)}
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
                    {Math.abs(activeOffset) > 4 && (
                      <div
                        className={`absolute ${activeOffset > 0 ? 'left-1' : 'right-1'} top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                          Math.abs(activeOffset) >= SWIPE_REPLY_THRESHOLD
                            ? 'bg-[#00BA88] text-white scale-105'
                            : 'bg-[#EAECEF] text-[#7E8695]'
                        }`}
                        style={{ opacity: Math.min(1, Math.abs(activeOffset) / SWIPE_REPLY_THRESHOLD) }}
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

                      {/* Floating WhatsApp-style Quick Reaction & Action Bar */}
                      {isSelected && !isDeleted && confirmDeleteId === msg.id && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="mb-1.5 self-end inline-flex items-center gap-1.5 bg-white border border-black/[0.06] shadow-md rounded-full pl-3 pr-1 py-1"
                        >
                          <span className="text-[11px] font-bold text-[#111315]">Delete for everyone?</span>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1 rounded-full text-[11px] font-bold text-[#7E8695] hover:bg-[#F4F6F8]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              deleteSpaceMessage(msg.id);
                              if (editingMessage?.id === msg.id) cancelEdit();
                              if (replyingToMessage?.id === msg.id) setReplyingToMessage(null);
                              setConfirmDeleteId(null);
                              setSelectedMessageId(null);
                            }}
                            className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#FF3B69] text-white active:scale-95"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                      {isSelected && !isDeleted && confirmDeleteId !== msg.id && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className={`mb-1.5 inline-flex items-center gap-0.5 max-w-full overflow-x-auto no-scrollbar bg-white border border-black/[0.06] shadow-md rounded-full px-2 py-1 ${
                            isMine ? 'self-end' : 'self-start'
                          }`}
                        >
                          {QUICK_REACTIONS.map((emoji) => {
                            const reacted = Boolean(msg.reactions?.[emoji]?.includes(currentUser.id));
                            return (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => {
                                  toggleMessageReaction(msg.id, emoji);
                                  setSelectedMessageId(null);
                                }}
                                className={`w-7 h-7 rounded-full flex items-center justify-center text-base leading-none transition-transform active:scale-125 ${
                                  reacted ? 'bg-[#E6F8F3]' : 'hover:bg-[#F4F6F8]'
                                }`}
                                aria-label={`React with ${emoji}`}
                              >
                                {emoji}
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() => openReactionPicker(msg.id)}
                            className="w-7 h-7 rounded-full flex items-center justify-center bg-[#F4F6F8] text-[#555A64] hover:text-[#111315] active:scale-90 transition-transform shrink-0"
                            title="More emojis"
                            aria-label="Choose another emoji reaction"
                          >
                            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                          </button>
                          <span className="w-px h-4 bg-[#EAECEF] mx-1 shrink-0" />
                          <button
                            type="button"
                            onClick={() => startReply(msg)}
                            className="w-7 h-7 rounded-full flex items-center justify-center text-[#111315] hover:bg-[#F4F6F8] active:scale-90 transition-transform shrink-0"
                            title="Reply"
                            aria-label="Reply to message"
                          >
                            <Reply className="w-3.5 h-3.5" />
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => startEdit(msg)}
                              className="w-7 h-7 rounded-full flex items-center justify-center text-[#111315] hover:bg-[#F4F6F8] active:scale-90 transition-transform shrink-0"
                              title="Edit message"
                              aria-label="Edit message"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(msg.id)}
                              className="w-7 h-7 rounded-full flex items-center justify-center text-[#FF3B69] hover:bg-[#FFF0F4] active:scale-90 transition-transform shrink-0"
                              title="Delete message"
                              aria-label="Delete message"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}

                      <div className="flex items-center gap-1.5 max-w-[85%] min-w-0">
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isDeleted) return;
                            if (snapState === 'ready' && !isSelected) {
                              void handleOpenSnap(msg);
                              return;
                            }
                            setConfirmDeleteId(null);
                            setSelectedMessageId(isSelected ? null : msg.id);
                          }}
                          className={`min-w-0 max-w-full px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap break-words space-y-2 ${
                            isDeleted ? 'cursor-default' : 'cursor-pointer'
                          } ${
                            isDeleted
                              ? isMine
                                ? 'bg-[#2A2D31] text-white/60 rounded-2xl rounded-br-md'
                                : 'bg-white text-[#7E8695] rounded-2xl rounded-bl-md border border-black/[0.05]'
                              : isMine
                              ? 'bg-[#181A1D] text-white rounded-2xl rounded-br-md'
                              : 'bg-white text-[#111315] rounded-2xl rounded-bl-md border border-black/[0.05] shadow-xs'
                          }`}
                        >
                          {isDeleted ? (
                            <div className="flex items-center gap-1.5 italic">
                              <Ban className="w-3.5 h-3.5 shrink-0" />
                              <span>{isMine ? 'You deleted this message' : 'This message was deleted'}</span>
                            </div>
                          ) : (
                          <>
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
                                  } ${isDeletedMessage(repliedMsg) ? 'italic' : ''}`}
                                >
                                  {isDeletedMessage(repliedMsg)
                                    ? 'This message was deleted'
                                    : repliedMsg.is_snap
                                      ? 'Snap'
                                      : repliedMsg.audio_path
                                        ? 'Voice note'
                                        : repliedMsg.content}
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

                          {snapState ? (
                            <div className="flex items-center gap-2 py-0.5">
                              <span
                                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                  snapState === 'ready'
                                    ? 'bg-[#00BA88] text-white'
                                    : isMine
                                      ? 'bg-white/10 text-white/70'
                                      : 'bg-[#F4F6F8] text-[#7E8695]'
                                }`}
                              >
                                {openingSnapId === msg.id || snapState === 'sending' ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Camera className="w-3.5 h-3.5 stroke-[2.3]" />
                                )}
                              </span>
                              <span
                                className={`font-bold ${snapState === 'ready' ? 'text-[#00BA88]' : ''} ${
                                  snapState === 'gone' || snapState === 'viewed' ? 'italic opacity-70' : ''
                                }`}
                              >
                                {openingSnapId === msg.id ? 'Opening snap...' : SNAP_STATE_LABEL[snapState]}
                              </span>
                            </div>
                          ) : msg.audio_path ? (
                            <VoiceNotePlayer
                              audioPath={msg.audio_path}
                              durationSec={msg.audio_duration}
                              isMine={isMine}
                              getVoiceNoteUrl={getVoiceNoteUrl}
                            />
                          ) : (
                            <div className={isBigEmoji ? 'text-2xl leading-snug tracking-wide py-0.5' : undefined}>
                              {msg.content}
                            </div>
                          )}
                          </>
                          )}
                        </div>
                      </div>

                      {/* WhatsApp-style Reaction Pills tucked under the bubble */}
                      {!isDeleted && reactionEntries.length > 0 && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className={`-mt-1.5 z-10 flex flex-wrap items-center gap-1 mx-2 ${
                            isMine ? 'justify-end' : 'justify-start'
                          }`}
                        >
                          {reactionEntries.map(([emoji, users]) => {
                            const iReacted = users.includes(currentUser.id);
                            return (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => toggleMessageReaction(msg.id, emoji)}
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-xs shadow-xs border transition-transform active:scale-90 ${
                                  iReacted
                                    ? 'bg-[#E6F8F3] border-[#00BA88]/40 text-[#111315]'
                                    : 'bg-white border-black/[0.06] text-[#555A64]'
                                }`}
                                title={iReacted ? 'Tap to remove reaction' : 'Tap to react'}
                              >
                                <span className="leading-none">{emoji}</span>
                                {users.length > 1 && (
                                  <span className="text-[10px] font-extrabold tabular-nums">
                                    {users.length}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Timestamp + Delivered/Seen Ticks */}
                      <div className="flex items-center gap-1 mt-0.5 mx-1.5">
                        {isEdited && (
                          <span className="text-[9px] text-[#A3AAB8] italic">Edited</span>
                        )}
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

        {showJumpToLatest && (
          <button
            type="button"
            onClick={jumpToLatest}
            className="absolute bottom-3 right-3 w-10 h-10 rounded-full bg-white text-[#111315] border border-black/[0.06] shadow-md flex items-center justify-center active:scale-90 transition-transform"
            aria-label={
              unseenWhileScrolledUp > 0
                ? `Jump to latest, ${unseenWhileScrolledUp} new`
                : 'Jump to latest message'
            }
            title="Jump to latest"
          >
            <ChevronDown className="w-5 h-5 stroke-[2.4]" />
            {unseenWhileScrolledUp > 0 && (
              <span className="absolute -top-1.5 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#00BA88] text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums">
                {unseenWhileScrolledUp > 99 ? '99+' : unseenWhileScrolledUp}
              </span>
            )}
          </button>
        )}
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

        {/* Editing Preview Bar */}
        {editingMessage && (
          <div className="px-3 py-2 bg-[#F4F6F8] border-t border-[#EAECEF] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0 border-l-2 border-[#3563E9] pl-2.5">
              <div className="min-w-0">
                <div className="text-[10px] font-extrabold text-[#3563E9] flex items-center gap-1">
                  <Pencil className="w-3 h-3" />
                  <span>Editing message</span>
                </div>
                <div className="text-[11px] text-[#555A64] truncate">{editingMessage.content}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={cancelEdit}
              className="p-1 rounded-full text-[#7E8695] hover:bg-white/80 shrink-0"
              aria-label="Cancel editing"
              title="Cancel editing"
            >
              <X className="w-3.5 h-3.5" />
            </button>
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
                  {replyingToMessage.is_snap
                    ? 'Snap'
                    : replyingToMessage.audio_path
                      ? 'Voice note'
                      : replyingToMessage.content}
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

        {/* Inline Emoji Picker Drawer */}
        {showEmojiPicker && !isRecording && (
          <div className="border-t border-[#EAECEF] bg-white shrink-0 overflow-hidden">
            {reactingToMessageId && (
              <div className="px-3.5 py-1.5 bg-[#FAFAFB] border-b border-[#F4F6F8] flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-[#111315]">
                  Pick a reaction
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setReactingToMessageId(null);
                    setShowEmojiPicker(false);
                  }}
                  className="p-1 rounded-full text-[#7E8695] hover:bg-[#EAECEF]"
                  aria-label="Close emoji picker"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <EmojiPicker
              onEmojiClick={handleEmojiSelect}
              emojiStyle="native"
              theme="light"
              width="100%"
              height={300}
              lazyLoadEmojis
              autoFocusSearch={false}
              searchPlaceholder="Search emojis..."
              previewConfig={{ showPreview: false }}
              style={{ border: 'none', borderRadius: 0 }}
            />
          </div>
        )}

        {/* Message Composer */}
        {isRecording ? (
          <div className="px-2.5 pt-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] bg-white border-t border-[#F4F6F8] flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={cancelRecording}
              className="w-10 h-10 rounded-full bg-[#FFF0F4] text-[#FF3B69] hover:bg-[#FFE0E8] flex items-center justify-center shrink-0 active:scale-95 transition-transform"
              title="Cancel recording"
              aria-label="Cancel voice recording"
            >
              <Trash2 className="w-4 h-4 stroke-[2.2]" />
            </button>

            <div className="flex-1 min-w-0 bg-[#FFF5F7] border border-[#FF3B69]/15 rounded-full px-4 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FF3B69] animate-pulse shrink-0" />
                <span className="text-xs font-bold text-[#111315] truncate">Recording</span>
              </div>
              <span className="text-xs font-extrabold text-[#FF3B69] tabular-nums shrink-0">
                {formatAudioTime(recordingSeconds)}
              </span>
            </div>

            <button
              type="button"
              onClick={finishRecording}
              className="w-10 h-10 rounded-full bg-[#00BA88] text-white flex items-center justify-center shrink-0 shadow-sm active:scale-95 transition-transform"
              aria-label="Send voice note"
              title="Send voice note"
            >
              <Send className="w-4 h-4 stroke-[2.2]" />
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSend}
            className="px-2.5 pt-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] bg-white border-t border-[#F4F6F8] flex items-center gap-2 shrink-0"
          >
            <button
              type="button"
              onClick={() => {
                setShowEmojiPicker(false);
                setReactingToMessageId(null);
                setShowEventPicker((prev) => !prev);
              }}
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

            <div className="flex-1 min-w-0 bg-[#F4F6F8] rounded-full pl-1.5 pr-3.5 py-1 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setShowEventPicker(false);
                  if (showEmojiPicker && !reactingToMessageId) {
                    setShowEmojiPicker(false);
                  } else {
                    setReactingToMessageId(null);
                    setShowEmojiPicker(true);
                  }
                }}
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors active:scale-90 ${
                  showEmojiPicker && !reactingToMessageId
                    ? 'bg-[#E6F8F3] text-[#00BA88]'
                    : 'text-[#7E8695] hover:text-[#111315]'
                }`}
                title="Emojis"
                aria-label="Toggle emoji picker"
              >
                <Smile className="w-[18px] h-[18px] stroke-[2.1]" />
              </button>

              <input
                ref={inputRef}
                type="text"
                value={draft}
                onFocus={() => {
                  if (showEmojiPicker) {
                    setShowEmojiPicker(false);
                    setReactingToMessageId(null);
                  }
                  setTimeout(() => {
                    const feed = feedRef.current;
                    if (feed) feed.scrollTop = feed.scrollHeight;
                  }, 120);
                }}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={
                  editingMessage
                    ? 'Edit your message...'
                    : replyingToMessage
                    ? 'Write your reply...'
                    : taggedCommitment
                      ? 'Add a note about this plan...'
                      : 'Write a message...'
                }
                maxLength={2000}
                className="flex-1 min-w-0 bg-transparent py-1.5 text-[16px] sm:text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
              />
              {!editingMessage && !draft.trim() && (
                <button
                  type="button"
                  onClick={openSnapCamera}
                  disabled={isPreparingSnap}
                  className="w-8 h-8 -mr-2 rounded-full flex items-center justify-center shrink-0 text-[#7E8695] hover:text-[#111315] transition-colors active:scale-90 disabled:opacity-50"
                  title="Send a snap (disappears once opened)"
                  aria-label="Send a snap"
                >
                  {isPreparingSnap ? (
                    <Loader2 className="w-[18px] h-[18px] animate-spin" />
                  ) : (
                    <Camera className="w-[18px] h-[18px] stroke-[2.1]" />
                  )}
                </button>
              )}
              <input
                ref={snapInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleSnapFile(e.target.files?.[0])}
              />
            </div>

            {editingMessage ? (
              <button
                type="submit"
                disabled={!draft.trim()}
                className="w-10 h-10 rounded-full bg-[#00BA88] text-white flex items-center justify-center shrink-0 shadow-sm active:scale-95 transition-transform disabled:opacity-50"
                aria-label="Save edit"
                title="Save edit"
              >
                <Check className="w-4 h-4 stroke-[2.6]" />
              </button>
            ) : draft.trim() || taggedCommitment ? (
              <button
                type="submit"
                className="w-10 h-10 rounded-full bg-[#00BA88] text-white flex items-center justify-center shrink-0 shadow-sm active:scale-95 transition-transform"
                aria-label="Send message"
                title="Send message"
              >
                <Send className="w-4 h-4 stroke-[2.2]" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startRecording()}
                disabled={isUploadingVoice}
                className="w-10 h-10 rounded-full bg-[#181A1D] text-white flex items-center justify-center shrink-0 shadow-sm active:scale-95 transition-transform disabled:opacity-50"
                aria-label="Record voice note"
                title="Record voice note"
              >
                {isUploadingVoice ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Mic className="w-4 h-4 stroke-[2.2]" />
                )}
              </button>
            )}
          </form>
        )}
      </div>

      {typeof document !== 'undefined' &&
        snapDraft &&
        createPortal(
          <div className="fixed inset-0 z-[200] bg-black flex flex-col" role="dialog" aria-label="Send a snap">
            <div className="pt-[max(0.75rem,env(safe-area-inset-top))] px-3 pb-2 flex items-center justify-between text-white shrink-0">
              <button
                type="button"
                onClick={discardSnapDraft}
                disabled={isSendingSnap}
                className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center active:scale-90 disabled:opacity-50"
                aria-label="Discard snap"
                title="Discard"
              >
                <X className="w-4 h-4" />
              </button>
              <span className="text-xs font-extrabold">Snap to {currentChatSpace?.name || 'chat'}</span>
              <button
                type="button"
                onClick={retakeSnap}
                disabled={isSendingSnap}
                className="h-9 px-3 rounded-full bg-white/10 text-[11px] font-extrabold flex items-center gap-1.5 active:scale-95 disabled:opacity-50"
                aria-label="Retake snap"
              >
                <Camera className="w-3.5 h-3.5" />
                Retake
              </button>
            </div>
            <div className="flex-1 min-h-0 flex items-center justify-center p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={snapDraft.url} alt="Snap preview" className="max-w-full max-h-full object-contain" />
            </div>
            <div className="px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-2.5 shrink-0">
              {snapDraft.replyTo && (
                <p className="text-[11px] text-white/70 text-center truncate">
                  Replying to {getSenderName(snapDraft.replyTo.sender_id)}
                </p>
              )}
              <p className="text-[11px] text-white/60 text-center">
                Each person can open it once, for {SNAP_VIEW_SECONDS} seconds. Then it disappears.
              </p>
              {sendError && <p className="text-[11px] text-[#FF8A8A] text-center">{sendError}</p>}
              <button
                type="button"
                onClick={() => void confirmSendSnap()}
                disabled={isSendingSnap}
                className="w-full h-12 rounded-full bg-[#00BA88] text-white text-sm font-extrabold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-60"
              >
                {isSendingSnap ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>{isSendingSnap ? 'Sending...' : 'Send Snap'}</span>
              </button>
            </div>
          </div>,
          document.body
        )}

      {typeof document !== 'undefined' &&
        showSnapCamera &&
        !snapDraft &&
        createPortal(
          <SnapCamera
            title={`Snap to ${currentChatSpace?.name || 'chat'}`}
            onCapture={handleCameraCapture}
            onPickFromGallery={() => snapInputRef.current?.click()}
            onClose={() => setShowSnapCamera(false)}
          />,
          document.body
        )}

      {typeof document !== 'undefined' &&
        viewingSnap &&
        createPortal(
          <SnapViewer url={viewingSnap.url} senderName={viewingSnap.senderName} onClose={closeSnapViewer} />,
          document.body
        )}
    </div>
  );
}
