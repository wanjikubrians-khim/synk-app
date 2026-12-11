import { describe, expect, it } from 'vitest';
import {
  MESSAGE_EDIT_WINDOW_MS,
  SWIPE_MAX_OFFSET,
  canDeleteMessage,
  canEditMessage,
  getSwipeOffset,
  isDeletedMessage,
} from '@/lib/message-actions';

const now = Date.parse('2026-12-11T12:00:00Z');
const base = {
  sender_id: 'me',
  created_at: new Date(now - 60_000).toISOString(),
  audio_path: null,
  deleted_at: null,
};

describe('message edit/delete rules', () => {
  it('lets you edit your own recent text message', () => {
    expect(canEditMessage(base, 'me', now)).toBe(true);
  });

  it('blocks editing other people, voice notes, deleted or old messages', () => {
    expect(canEditMessage(base, 'someone-else', now)).toBe(false);
    expect(canEditMessage({ ...base, audio_path: 'a/b/c.webm' }, 'me', now)).toBe(false);
    expect(canEditMessage({ ...base, deleted_at: base.created_at }, 'me', now)).toBe(false);
    const old = new Date(now - MESSAGE_EDIT_WINDOW_MS - 1).toISOString();
    expect(canEditMessage({ ...base, created_at: old }, 'me', now)).toBe(false);
  });

  it('only lets the sender delete, once', () => {
    expect(canDeleteMessage(base, 'me')).toBe(true);
    expect(canDeleteMessage(base, 'someone-else')).toBe(false);
    expect(canDeleteMessage({ ...base, deleted_at: base.created_at }, 'me')).toBe(false);
    expect(isDeletedMessage({ deleted_at: base.created_at })).toBe(true);
    expect(isDeletedMessage({ deleted_at: null })).toBe(false);
  });
});

describe('swipe to reply', () => {
  it('slides your own messages left and others right', () => {
    expect(getSwipeOffset(-200, true)).toBe(-SWIPE_MAX_OFFSET);
    expect(getSwipeOffset(100, true)).toBe(0);
    expect(getSwipeOffset(200, false)).toBe(SWIPE_MAX_OFFSET);
    expect(getSwipeOffset(-100, false)).toBe(0);
    expect(getSwipeOffset(40, false)).toBe(30);
  });
});
