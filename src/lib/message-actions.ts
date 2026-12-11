import type { SpaceMessage } from '@/types';

/** Same window the database enforces in edit_space_message(). */
export const MESSAGE_EDIT_WINDOW_MS = 15 * 60 * 1000;

export const DELETED_MESSAGE_TEXT = 'This message was deleted';

type MessageLike = Pick<SpaceMessage, 'sender_id' | 'created_at' | 'audio_path' | 'deleted_at'> &
  Partial<Pick<SpaceMessage, 'is_snap'>>;

export function isDeletedMessage(msg: Pick<SpaceMessage, 'deleted_at'> | null | undefined): boolean {
  return Boolean(msg?.deleted_at);
}

/** Only your own, not-deleted text messages, within 15 minutes of sending. */
export function canEditMessage(msg: MessageLike, userId: string, nowMs: number = Date.now()): boolean {
  if (!msg || msg.sender_id !== userId) return false;
  if (msg.deleted_at || msg.audio_path || msg.is_snap) return false;
  const sentMs = new Date(msg.created_at).getTime();
  if (!Number.isFinite(sentMs)) return false;
  return nowMs - sentMs < MESSAGE_EDIT_WINDOW_MS;
}

export function canDeleteMessage(msg: MessageLike, userId: string): boolean {
  return Boolean(msg) && msg.sender_id === userId && !msg.deleted_at;
}

export const SWIPE_REPLY_THRESHOLD = 44;
export const SWIPE_MAX_OFFSET = 68;

/**
 * Swipe-to-reply offset. Your own (right-aligned) bubbles slide left toward the
 * middle; everyone else's slide right, like WhatsApp. Returns a signed offset.
 */
export function getSwipeOffset(dx: number, isMine: boolean): number {
  const raw = dx * 0.75;
  if (isMine) return Math.max(-SWIPE_MAX_OFFSET, Math.min(0, raw));
  return Math.max(0, Math.min(SWIPE_MAX_OFFSET, raw));
}

// ---------------------------------------------------------------------------
// Snaps: disappearing photos
// ---------------------------------------------------------------------------

export const SNAP_MESSAGE_TEXT = '📸 Snap';
/** Matches the 2 MB limit on the "snaps" storage bucket. */
export const SNAP_MAX_BYTES = 2 * 1024 * 1024;
/** Longest edge of a snap photo after compression. */
export const SNAP_MAX_DIMENSION = 1600;
/** How long a snap stays on screen once opened. */
export const SNAP_VIEW_SECONDS = 10;
/** Unopened snaps disappear after this long (same as expire_space_snaps()). */
export const SNAP_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;

export type SnapState =
  | 'sending' // your own snap is still uploading
  | 'delivered' // your own snap, nobody has opened it yet
  | 'opened' // your own snap, at least one person opened it
  | 'ready' // someone else's snap you can open now
  | 'viewed' // someone else's snap you already opened
  | 'gone'; // expired or removed before you opened it

type SnapLike = Pick<SpaceMessage, 'sender_id' | 'created_at'> &
  Partial<Pick<SpaceMessage, 'snap_path' | 'snap_viewed_by' | 'deleted_at'>>;

export function getSnapState(
  msg: SnapLike,
  userId: string,
  options: { isSending?: boolean; nowMs?: number } = {}
): SnapState {
  const viewers = Array.isArray(msg.snap_viewed_by) ? msg.snap_viewed_by : [];
  const nowMs = options.nowMs ?? Date.now();
  if (msg.sender_id === userId) {
    if (options.isSending) return 'sending';
    return viewers.length > 0 ? 'opened' : 'delivered';
  }
  if (viewers.includes(userId)) return 'viewed';
  if (msg.deleted_at || !msg.snap_path) return 'gone';
  const sentMs = new Date(msg.created_at).getTime();
  if (Number.isFinite(sentMs) && nowMs - sentMs > SNAP_EXPIRY_MS) return 'gone';
  return 'ready';
}

export const SNAP_STATE_LABEL: Record<SnapState, string> = {
  sending: 'Sending snap...',
  delivered: 'Snap · Delivered',
  opened: 'Snap · Opened',
  ready: 'Tap to view snap',
  viewed: 'Snap · Opened',
  gone: 'Snap disappeared',
};

/** Size that fits inside a max x max box without upscaling. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 0, height: 0 };
  const ratio = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)) };
}
