'use client';

import React, { useState } from 'react';
import { useSynk } from '@/lib/store';
import { AppNotification } from '@/types';
import { MobileTab } from './BottomTabBar';
import { Bell, Calendar, Check, CheckCheck, Clock, MessageCircle, Trash2, Users, X } from 'lucide-react';

interface NotificationsModuleProps {
  onNavigate: (tab: MobileTab, spaceId?: string) => void;
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function NotificationsModule({ onNavigate }: NotificationsModuleProps) {
  const {
    notifications,
    pendingInvites,
    commitments,
    acceptSpaceInvite,
    declineSpaceInvite,
    updateCommitment,
    deleteCommitment,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    clearReadNotifications,
  } = useSynk();

  const [actionError, setActionError] = useState<string | null>(null);

  const pendingBookings = commitments.filter(
    (c) => c.source === 'booking' && c.status === 'pending'
  );

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const readCount = notifications.filter((n) => n.is_read).length;

  const handleAcceptInvite = async (inviteId: string) => {
    setActionError(null);
    const res = await acceptSpaceInvite(inviteId);
    if (!res.success) {
      setActionError(res.message || 'Could not accept invitation.');
    }
  };

  const handleDeclineInvite = async (inviteId: string) => {
    setActionError(null);
    const res = await declineSpaceInvite(inviteId);
    if (!res.success) {
      setActionError(res.message || 'Could not decline invitation.');
    }
  };

  const handleOpenNotification = (item: AppNotification) => {
    markNotificationRead(item.id);
    if (item.type === 'message') {
      onNavigate('chat', item.space_id || undefined);
    } else if (item.type === 'plan' || item.type === 'booking') {
      onNavigate('dates', item.space_id || undefined);
    } else if (item.type === 'restock') {
      onNavigate('restock', item.space_id || undefined);
    } else if (item.type === 'goal') {
      onNavigate('wishlist', item.space_id || undefined);
    }
  };

  const getIcon = (type: AppNotification['type']) => {
    switch (type) {
      case 'message':
        return (
          <div className="w-9 h-9 rounded-2xl bg-[#E6F8F3] text-[#00BA88] flex items-center justify-center shrink-0">
            <MessageCircle className="w-4 h-4 stroke-[2.2]" />
          </div>
        );
      case 'invite':
        return (
          <div className="w-9 h-9 rounded-2xl bg-[#E6F8F3] text-[#00BA88] flex items-center justify-center shrink-0">
            <Users className="w-4 h-4 stroke-[2.2]" />
          </div>
        );
      case 'booking':
        return (
          <div className="w-9 h-9 rounded-2xl bg-[#FEF3C7] text-[#D97706] flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4 stroke-[2.2]" />
          </div>
        );
      case 'plan':
        return (
          <div className="w-9 h-9 rounded-2xl bg-[#F4F6F8] text-[#111315] flex items-center justify-center shrink-0">
            <Calendar className="w-4 h-4 stroke-[2.2]" />
          </div>
        );
      default:
        return (
          <div className="w-9 h-9 rounded-2xl bg-[#F4F6F8] text-[#7E8695] flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4 stroke-[2.2]" />
          </div>
        );
    }
  };

  const isCompletelyEmpty =
    pendingInvites.length === 0 &&
    pendingBookings.length === 0 &&
    notifications.length === 0;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold text-[#111315] tracking-tight">Notifications</h2>
          <p className="text-xs text-[#7E8695] mt-0.5">
            {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllNotificationsRead}
              className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-black/[0.06] text-[#111315] text-[11px] font-bold shadow-xs active:scale-95 transition-transform"
            >
              <CheckCheck className="w-3.5 h-3.5 text-[#00BA88]" />
              <span>Mark all read</span>
            </button>
          )}
          {readCount > 0 && (
            <button
              type="button"
              onClick={clearReadNotifications}
              className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-black/[0.06] text-[#7E8695] hover:text-[#FF3B69] text-[11px] font-bold shadow-xs active:scale-95 transition-transform"
              title="Clear read notifications"
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear read</span>
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div className="p-3 rounded-2xl bg-[#FFF0F4] text-[#FF3B69] text-xs font-bold">
          {actionError}
        </div>
      )}

      {/* Pending Space Invites */}
      {pendingInvites.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#7E8695] px-1">
            Space Invites
          </h3>
          {pendingInvites.map((invite) => (
            <div
              key={invite.id}
              className="bg-white rounded-[24px] p-4 shadow-card border border-[#00BA88]/20 space-y-3"
            >
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-2xl bg-[#E6F8F3] text-[#00BA88] flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4 stroke-[2.2]" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold text-[#111315]">
                    {invite.partner_name || 'Someone'} invited you to &ldquo;{invite.name}&rdquo;
                  </p>
                  <p className="text-[11px] text-[#7E8695] mt-0.5 capitalize">
                    {invite.space_type === 'couple' ? 'Couple Space' : 'Friends Space'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAcceptInvite(invite.id)}
                  className="flex-1 py-2 rounded-full bg-[#00BA88] text-white text-xs font-bold active:scale-95 transition-transform flex items-center justify-center gap-1 shadow-xs"
                >
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                  <span>Accept</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeclineInvite(invite.id)}
                  className="px-4 py-2 rounded-full bg-[#F4F6F8] text-[#7E8695] text-xs font-bold active:scale-95 transition-transform"
                >
                  Decline
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pending Booking Requests */}
      {pendingBookings.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#7E8695] px-1">
            Booking Requests
          </h3>
          {pendingBookings.map((booking) => (
            <div
              key={booking.id}
              className="bg-white rounded-[24px] p-4 shadow-card border border-[#F59E0B]/25 space-y-3"
            >
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-2xl bg-[#FEF3C7] text-[#D97706] flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4 stroke-[2.2]" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold text-[#111315] truncate">{booking.title}</p>
                  <p className="text-[11px] text-[#D97706] font-semibold mt-0.5">
                    Proposed by {booking.proposer_name || 'Visitor'}
                  </p>
                  <p className="text-[11px] text-[#7E8695] mt-0.5">
                    {new Date(booking.start_time).toLocaleString('en-US', {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateCommitment(booking.id, { status: 'locked' })}
                  className="flex-1 py-2 rounded-full bg-[#00BA88] text-white text-xs font-bold active:scale-95 transition-transform flex items-center justify-center gap-1 shadow-xs"
                >
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                  <span>Approve</span>
                </button>
                <button
                  type="button"
                  onClick={() => deleteCommitment(booking.id)}
                  className="px-4 py-2 rounded-full bg-[#FFF0F4] text-[#FF3B69] text-xs font-bold active:scale-95 transition-transform"
                >
                  Decline
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Activity Notifications Feed */}
      {isCompletelyEmpty ? (
        <div className="text-center py-12 px-5 rounded-[32px] bg-white shadow-card border border-black/[0.02] text-[#7E8695] space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#E6F8F3] flex items-center justify-center text-[#00BA88] mx-auto">
            <Bell className="w-6 h-6 stroke-[2]" />
          </div>
          <div>
            <p className="text-sm font-extrabold text-[#111315]">You are all caught up</p>
            <p className="text-xs mt-1 text-[#7E8695] max-w-xs mx-auto leading-relaxed">
              New messages from your partner or friends, space invites, shared plans, and booking requests will show up here.
            </p>
          </div>
        </div>
      ) : notifications.length > 0 ? (
        <div className="space-y-2">
          {(pendingInvites.length > 0 || pendingBookings.length > 0) && (
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#7E8695] px-1">
              Recent Activity
            </h3>
          )}
          {notifications.map((item) => (
            <div
              key={item.id}
              onClick={() => handleOpenNotification(item)}
              className={`rounded-[24px] p-4 shadow-card border flex items-start gap-3 cursor-pointer active:scale-[0.99] transition-all ${
                item.is_read
                  ? 'bg-white/80 border-black/[0.03]'
                  : 'bg-white border-[#00BA88]/25'
              }`}
            >
              {getIcon(item.type)}

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className={`text-xs leading-snug ${item.is_read ? 'font-bold text-[#555A64]' : 'font-extrabold text-[#111315]'}`}>
                    {item.title}
                  </p>
                  {!item.is_read && (
                    <span className="w-2 h-2 rounded-full bg-[#00BA88] shrink-0 mt-1" />
                  )}
                </div>

                {item.body && (
                  <p className="text-[11px] text-[#7E8695] mt-0.5 line-clamp-2 leading-relaxed">
                    {item.body}
                  </p>
                )}

                <span className="inline-block text-[10px] text-[#A3AAB8] font-medium mt-1">
                  {formatRelativeTime(item.created_at)}
                </span>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteNotification(item.id);
                }}
                className="p-1.5 rounded-full text-[#A3AAB8] hover:text-[#111315] hover:bg-[#F4F6F8] shrink-0"
                title="Dismiss"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
