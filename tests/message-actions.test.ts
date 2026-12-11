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

import { SNAP_EXPIRY_MS, fitWithin, getSnapState } from '@/lib/message-actions';

describe('snaps', () => {
  const snap = {
    sender_id: 'alex',
    created_at: new Date(now - 60_000).toISOString(),
    snap_path: 'space/alex/1.jpg',
    snap_viewed_by: [] as string[],
    deleted_at: null,
  };

  it('shows the sender sending, delivered, then opened', () => {
    expect(getSnapState(snap, 'alex', { isSending: true, nowMs: now })).toBe('sending');
    expect(getSnapState(snap, 'alex', { nowMs: now })).toBe('delivered');
    expect(getSnapState({ ...snap, snap_viewed_by: ['sam'], snap_path: null }, 'alex', { nowMs: now })).toBe('opened');
  });

  it('lets each recipient open it once', () => {
    expect(getSnapState(snap, 'sam', { nowMs: now })).toBe('ready');
    expect(getSnapState({ ...snap, snap_viewed_by: ['sam'] }, 'sam', { nowMs: now })).toBe('viewed');
    expect(getSnapState({ ...snap, snap_viewed_by: ['sam'] }, 'jo', { nowMs: now })).toBe('ready');
  });

  it('is gone once the photo is cleared or a week has passed', () => {
    expect(getSnapState({ ...snap, snap_path: null }, 'sam', { nowMs: now })).toBe('gone');
    const old = new Date(now - SNAP_EXPIRY_MS - 1).toISOString();
    expect(getSnapState({ ...snap, created_at: old }, 'sam', { nowMs: now })).toBe('gone');
  });

  it('cannot be edited', () => {
    expect(canEditMessage({ ...base, is_snap: true }, 'me', now)).toBe(false);
  });

  it('fits photos within the max size without upscaling', () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });
});
