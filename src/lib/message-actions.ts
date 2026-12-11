import type { SpaceMessage } from '@/types';

/** Same window the database enforces in edit_space_message(). */
export const MESSAGE_EDIT_WINDOW_MS = 15 * 60 * 1000;

export const DELETED_MESSAGE_TEXT = 'This message was deleted';

type MessageLike = Pick<SpaceMessage, 'sender_id' | 'created_at' | 'audio_path' | 'deleted_at'>;

export function isDeletedMessage(msg: Pick<SpaceMessage, 'deleted_at'> | null | undefined): boolean {
  return Boolean(msg?.deleted_at);
}

/** Only your own, not-deleted text messages, within 15 minutes of sending. */
export function canEditMessage(msg: MessageLike, userId: string, nowMs: number = Date.now()): boolean {
  if (!msg || msg.sender_id !== userId) return false;
  if (msg.deleted_at || msg.audio_path) return false;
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
