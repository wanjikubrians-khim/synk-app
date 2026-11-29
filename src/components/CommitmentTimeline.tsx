'use client';

import React, { useState } from 'react';
import { useSynk } from '@/lib/store';
import { Commitment, ConflictAlert } from '@/types';
import { 
  Lock, 
  Clock, 
  MapPin, 
  Plus, 
  Sparkles, 
  Trash2, 
  ShieldAlert, 
  Calendar,
  ChevronLeft,
  ChevronRight,
  Share2,
  Bell,
  MessageCircle,
  List,
  Check
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { createWhatsAppShareUrl, formatCommitmentWhatsAppMessage } from '@/lib/whatsapp';
import { requestNotificationPermission, sendLocalNotification } from '@/lib/notifications';

const SPONTANEOUS_IDEAS = [
  { title: 'Night Market & Street Food Crawl', category: 'date' as const },
  { title: 'Cook a 3-Course Dinner from Scratch', category: 'date' as const },
  { title: 'Sunset Walk & Coffee Catch-Up', category: 'date' as const },
  { title: 'Living Room Board Game Championship', category: 'date' as const },
  { title: 'Spontaneous Bookstore & Dessert Hunt', category: 'date' as const },
  { title: 'Digital Detox Stargazing Session', category: 'date' as const },
];

export function CommitmentTimeline() {
  const { 
    commitments, 
    activeSpaceId, 
    setActiveSpaceId,
    activeSpace,
    spaces, 
    addCommitment, 
    deleteCommitment, 
    toggleCommitmentStatus 
  } = useSynk();

  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>('2026-11-29');
  const [currentMonthDate, setCurrentMonthDate] = useState<Date>(new Date('2026-11-01'));

  const [showAddSheet, setShowAddSheet] = useState(false);
  const [conflictWarning, setConflictWarning] = useState<ConflictAlert | null>(null);
  const [pendingCommitment, setPendingCommitment] = useState<Omit<Commitment, 'id' | 'user_id'> | null>(null);
  const [copiedWhatsAppId, setCopiedWhatsAppId] = useState<string | null>(null);
  const [notifSentId, setNotifSentId] = useState<string | null>(null);

  // Form fields
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [startTime, setStartTime] = useState('2026-11-29T19:00');
  const [endTime, setEndTime] = useState('2026-11-29T21:00');
  const [category, setCategory] = useState<Commitment['category']>('date');
  const [status, setStatus] = useState<Commitment['status']>('locked');
  const [targetSpaceId, setTargetSpaceId] = useState(activeSpaceId !== 'all' ? activeSpaceId : spaces[0]?.id || '');

  const filteredCommitments = commitments.filter((c) => {
    if (activeSpaceId === 'all') return true;
    return c.space_id === activeSpaceId;
  });

  // If in calendar mode, further filter or highlight by selectedCalendarDate
  const displayedCommitments = viewMode === 'calendar'
    ? filteredCommitments.filter((c) => c.start_time.startsWith(selectedCalendarDate))
    : filteredCommitments;

  const sortedCommitments = [...displayedCommitments].sort(
    (a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
  );

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const data: Omit<Commitment, 'id' | 'user_id'> = {
      space_id: targetSpaceId || spaces[0]?.id || '',
      title,
      location,
      notes,
      start_time: new Date(startTime).toISOString(),
      end_time: new Date(endTime).toISOString(),
      category,
      status,
      visibility: 'space',
    };

    const result = addCommitment(data);
    if (!result.success && result.conflict) {
      setConflictWarning(result.conflict);
      setPendingCommitment(data);
      return;
    }

    try {
      confetti({ particleCount: 35, spread: 50, origin: { y: 0.85 } });
    } catch {}

    resetForm();
  };

  const handleForceCommitment = () => {
    if (pendingCommitment) {
      addCommitment(pendingCommitment, true);
      try {
        confetti({ particleCount: 35, spread: 50, origin: { y: 0.85 } });
      } catch {}
      setConflictWarning(null);
      setPendingCommitment(null);
      resetForm();
    }
  };

  const resetForm = () => {
    setTitle('');
    setLocation('');
    setNotes('');
    setShowAddSheet(false);
  };

  const handlePickSpontaneous = () => {
    const random = SPONTANEOUS_IDEAS[Math.floor(Math.random() * SPONTANEOUS_IDEAS.length)];
    setTitle(random.title);
    setCategory(random.category);
    setShowAddSheet(true);
  };

  const handleShareWhatsApp = (c: Commitment, isReminder = false) => {
    const text = formatCommitmentWhatsAppMessage(c, activeSpace?.partner_name, isReminder);
    const url = createWhatsAppShareUrl(text);
    window.open(url, '_blank');
    setCopiedWhatsAppId(c.id);
    setTimeout(() => setCopiedWhatsAppId(null), 2500);
  };

  const handleScheduleReminder = async (c: Commitment) => {
    const granted = await requestNotificationPermission();
    if (granted) {
      sendLocalNotification(`Reminder: ${c.title}`, {
        body: `Locked plan coming up at ${new Date(c.start_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}.`,
      });
      setNotifSentId(c.id);
      setTimeout(() => setNotifSentId(null), 2500);
    } else {
      alert('Notification permissions are not enabled in your browser settings.');
    }
  };

  const getDateBadge = (isoString: string) => {
    const d = new Date(isoString);
    return {
      weekday: d.toLocaleDateString('en-US', { weekday: 'short' }),
      day: d.getDate(),
      month: d.toLocaleDateString('en-US', { month: 'short' }),
      time: d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      dateKey: isoString.split('T')[0],
    };
  };

  // Calendar math for month view
  const year = currentMonthDate.getFullYear();
  const month = currentMonthDate.getMonth();
  const firstDayOfMonth = new Date(year, month, 1).getDay(); // 0 is Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const adjustedFirstDay = (firstDayOfMonth + 6) % 7; // Monday = 0

  const handlePrevMonth = () => {
    setCurrentMonthDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentMonthDate(new Date(year, month + 1, 1));
  };

  return (
    <div className="space-y-4">
      {/* Top Action Row & View Mode Toggle */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => setShowAddSheet(true)}
          className="flex-1 flex items-center justify-center gap-2 py-3.5 px-5 rounded-full bg-[#181A1D] text-white text-xs font-bold shadow-soft transition-transform active:scale-98"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>Lock In Plan</span>
        </button>

        <button
          onClick={handlePickSpontaneous}
          className="flex items-center justify-center gap-1.5 py-3.5 px-4 rounded-full bg-white text-[#111315] text-xs font-bold shadow-soft border border-black/[0.04] active:scale-98 transition-transform"
        >
          <Sparkles className="w-4 h-4 text-[#F59E0B]" />
          <span>Date Deck</span>
        </button>

        {/* View Switcher: List vs Calendar */}
        <div className="flex items-center bg-white p-1 rounded-full shadow-soft border border-black/[0.03]">
          <button
            onClick={() => setViewMode('list')}
            className={`p-2 rounded-full transition-all ${
              viewMode === 'list' ? 'bg-[#181A1D] text-white' : 'text-[#7E8695]'
            }`}
            title="List View"
          >
            <List className="w-4 h-4" />
          </button>
          <button
            onClick={() => setViewMode('calendar')}
            className={`p-2 rounded-full transition-all ${
              viewMode === 'calendar' ? 'bg-[#181A1D] text-white' : 'text-[#7E8695]'
            }`}
            title="Calendar Month View"
          >
            <Calendar className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* INTERACTIVE CALENDAR MONTH VIEW */}
      {viewMode === 'calendar' && (
        <div className="bg-white rounded-[28px] p-5 shadow-card border border-black/[0.03] space-y-3">
          {/* Calendar Header with Month Navigation */}
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-extrabold text-[#111315]">
              {currentMonthDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </h4>
            <div className="flex items-center gap-1">
              <button
                onClick={handlePrevMonth}
                className="p-1.5 rounded-full bg-[#F4F6F8] text-[#7E8695] hover:text-[#111315] active:scale-90"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={handleNextMonth}
                className="p-1.5 rounded-full bg-[#F4F6F8] text-[#7E8695] hover:text-[#111315] active:scale-90"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Weekday Labels (Mon - Sun) */}
          <div className="grid grid-cols-7 text-center text-[10px] font-bold text-[#A3AAB8] uppercase">
            <span>Mo</span>
            <span>Tu</span>
            <span>We</span>
            <span>Th</span>
            <span>Fr</span>
            <span>Sa</span>
            <span>Su</span>
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: adjustedFirstDay }).map((_, idx) => (
              <div key={`empty-${idx}`} className="h-9" />
            ))}

            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const dateString = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
              const isSelected = selectedCalendarDate === dateString;

              // Check if commitments exist on this day
              const dayPlans = filteredCommitments.filter((c) => c.start_time.startsWith(dateString));
              const hasLocked = dayPlans.some((c) => c.status === 'locked');
              const hasSoft = dayPlans.some((c) => c.status === 'soft');

              return (
                <button
                  key={dateString}
                  onClick={() => setSelectedCalendarDate(dateString)}
                  className={`h-9 rounded-2xl flex flex-col items-center justify-center relative transition-all active:scale-95 ${
                    isSelected
                      ? 'bg-[#181A1D] text-white font-bold shadow-sm'
                      : 'bg-[#F9FAFB] text-[#111315] hover:bg-[#F4F6F8] font-semibold text-xs'
                  }`}
                >
                  <span className="text-xs">{dayNum}</span>
                  {/* Indicator Dot */}
                  {dayPlans.length > 0 && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                        isSelected
                          ? 'bg-[#00BA88]'
                          : hasLocked
                          ? 'bg-[#00BA88]'
                          : 'bg-[#F59E0B]'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Selected Date Summary & Filter Pill */}
          <div className="pt-2 border-t border-[#F4F6F8] flex items-center justify-between text-xs">
            <span className="text-[#7E8695]">
              Viewing: <span className="font-bold text-[#111315]">{selectedCalendarDate}</span>
            </span>
            <button
              onClick={() => {
                setStartTime(`${selectedCalendarDate}T19:00`);
                setEndTime(`${selectedCalendarDate}T21:00`);
                setShowAddSheet(true);
              }}
              className="text-[#00BA88] font-bold text-xs hover:underline"
            >
              + Add for this day
            </button>
          </div>
        </div>
      )}

      {/* Section Header */}
      <div className="flex items-center justify-between px-1 pt-1">
        <h3 className="text-sm font-extrabold text-[#111315] tracking-tight">
          {viewMode === 'calendar' ? `Plans on ${selectedCalendarDate}` : 'Upcoming commitments'}
        </h3>
        <span className="text-xs font-semibold text-[#00BA88]">
          {sortedCommitments.length} Active
        </span>
      </div>

      {/* Commitments Cards */}
      <div className="space-y-3">
        {sortedCommitments.length === 0 ? (
          <div className="text-center py-12 px-5 rounded-[32px] bg-white shadow-soft border border-black/[0.03] text-[#7E8695] space-y-3">
            <Calendar className="w-9 h-9 mx-auto text-[#A3AAB8]" />
            <div>
              <p className="text-sm font-bold text-[#111315]">No plans scheduled</p>
              <p className="text-xs mt-1 text-[#7E8695]">
                {activeSpace?.space_type === 'couple'
                  ? 'Lock in your next date night with your partner.'
                  : 'Add a solo routine or switch to your couple space to see shared dates.'}
              </p>
            </div>
            {activeSpaceId !== 'space-couple' && (
              <button
                onClick={() => {
                  const coupleSpace = spaces.find((s) => s.space_type === 'couple');
                  if (coupleSpace) {
                    setActiveSpaceId(coupleSpace.id);
                  } else {
                    setActiveSpaceId('all');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#E6F8F3] text-[#00BA88] text-xs font-bold active:scale-95 transition-transform"
              >
                <span>Switch to Date Space</span>
              </button>
            )}
          </div>
        ) : (
          sortedCommitments.map((c, index) => {
            const dateBadge = getDateBadge(c.start_time);
            const space = spaces.find((s) => s.id === c.space_id);
            const isLocked = c.status === 'locked';

            return (
              <div
                key={c.id}
                className="bg-white rounded-[28px] p-4 shadow-card border border-black/[0.03] transition-all hover:shadow-soft"
              >
                <div className="flex items-start gap-3.5">
                  {/* Left: Emerald/Mint Date Squircle */}
                  <div
                    className={`w-14 h-16 rounded-2xl flex flex-col items-center justify-center text-white shrink-0 shadow-sm ${
                      isLocked
                        ? index === 0
                          ? 'bg-gradient-to-b from-[#00BA88] to-[#009b70]'
                          : 'bg-[#181A1D]'
                        : 'bg-[#F59E0B]'
                    }`}
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-90">
                      {dateBadge.weekday}
                    </span>
                    <span className="text-xl font-extrabold leading-none my-0.5">
                      {dateBadge.day}
                    </span>
                    <span className="text-[10px] font-medium opacity-80">
                      {dateBadge.month}
                    </span>
                  </div>

                  {/* Center Details */}
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-bold text-[#00BA88] flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#00BA88]" />
                        {isLocked ? 'Confirmed' : 'Soft Plan'}
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => toggleCommitmentStatus(c.id)}
                          className="text-[10px] font-bold text-[#7E8695] hover:text-[#111315] px-2 py-0.5 rounded-full bg-[#F4F6F8]"
                        >
                          {isLocked ? 'Soft' : 'Lock'}
                        </button>
                        <button
                          onClick={() => deleteCommitment(c.id)}
                          className="p-1 text-[#A3AAB8] hover:text-[#FF3B69]"
                          title="Remove"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <h4 className="text-sm font-extrabold text-[#111315] tracking-tight leading-snug truncate">
                      {c.title}
                    </h4>

                    {c.location && (
                      <p className="text-xs text-[#7E8695] flex items-center gap-1 truncate">
                        <MapPin className="w-3.5 h-3.5 text-[#00BA88] shrink-0" />
                        <span className="truncate">{c.location}</span>
                      </p>
                    )}

                    {/* Time Pill Container */}
                    <div className="flex items-center gap-2 pt-1 text-[11px] text-[#7E8695]">
                      <div className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#F4F6F8] font-semibold text-[#111315]">
                        <Clock className="w-3 h-3 text-[#7E8695]" />
                        <span>{dateBadge.time}</span>
                      </div>
                      <span className="text-[10px] px-2 py-1 rounded-xl bg-[#F4F6F8] text-[#7E8695] font-semibold">
                        {space?.name || 'Personal'}
                      </span>
                    </div>

                    {c.notes && (
                      <p className="text-[11px] text-[#7E8695] italic bg-[#F9FAFB] p-2 rounded-xl mt-1.5">
                        {c.notes}
                      </p>
                    )}

                    {/* INTERACTIVE ACTIONS: WhatsApp & Reminders */}
                    <div className="pt-2 mt-2 border-t border-[#F4F6F8] flex items-center gap-2">
                      {/* WhatsApp Share / Remind */}
                      <button
                        onClick={() => handleShareWhatsApp(c, false)}
                        className="px-2.5 py-1 rounded-full bg-[#E6F8F3] hover:bg-[#d0f4e9] text-[#00BA88] text-[11px] font-bold flex items-center gap-1 active:scale-95 transition-transform"
                        title="Send invite on WhatsApp"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>{copiedWhatsAppId === c.id ? 'Opening WhatsApp...' : 'WhatsApp Invite'}</span>
                      </button>

                      <button
                        onClick={() => handleShareWhatsApp(c, true)}
                        className="px-2.5 py-1 rounded-full bg-[#F4F6F8] hover:bg-[#EAECEF] text-[#7E8695] text-[11px] font-bold flex items-center gap-1 active:scale-95 transition-transform"
                        title="Send reminder nudge on WhatsApp"
                      >
                        <span>Nudge</span>
                      </button>

                      {/* Browser Notification Reminder */}
                      <button
                        onClick={() => handleScheduleReminder(c)}
                        className="px-2.5 py-1 rounded-full bg-[#F4F6F8] hover:bg-[#EAECEF] text-[#7E8695] text-[11px] font-bold flex items-center gap-1 ml-auto active:scale-95 transition-transform"
                        title="Set browser notification reminder"
                      >
                        <Bell className="w-3.5 h-3.5" />
                        <span>{notifSentId === c.id ? 'Reminder Set!' : 'Remind'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* CLASH ALERT SHEET (Lifted z-[70] with bottom padding so buttons are NEVER hidden) */}
      {conflictWarning && (
        <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm flex flex-col justify-end p-4 pb-12">
          <div className="bg-white rounded-[32px] p-6 shadow-2xl max-w-md w-full mx-auto space-y-4 border border-black/[0.04]">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[#FFF0F4] flex items-center justify-center text-[#FF3B69] shrink-0">
                <ShieldAlert className="w-6 h-6 stroke-[2.5]" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#111315]">Double-Booking Shield</h3>
                <p className="text-xs text-[#7E8695]">Accidental clash intercepted</p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#FFF0F4] text-xs leading-relaxed text-[#FF3B69] font-medium">
              {conflictWarning.message}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={() => {
                  setConflictWarning(null);
                  setPendingCommitment(null);
                }}
                className="w-full py-3.5 rounded-full bg-[#F4F6F8] text-[#111315] text-xs font-bold active:scale-98"
              >
                Keep Existing
              </button>
              <button
                onClick={handleForceCommitment}
                className="w-full py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98"
              >
                Override Anyway
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD COMMITMENT SHEET (Lifted z-[70] with bottom padding so buttons are 100% visible) */}
      {showAddSheet && (
        <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm flex flex-col justify-end p-4 pb-10">
          <div className="absolute inset-0" onClick={() => setShowAddSheet(false)} />

          <div className="relative bg-white rounded-[32px] p-6 max-w-md w-full mx-auto shadow-2xl space-y-4">
            <div className="w-12 h-1.5 rounded-full bg-[#EAECEF] mx-auto -mt-2 mb-2" />

            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#111315]">Lock In A Commitment</h3>
              <button
                type="button"
                onClick={() => setShowAddSheet(false)}
                className="text-xs font-bold text-[#7E8695]"
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-3 pt-1">
              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Context</label>
                <select
                  value={targetSpaceId}
                  onChange={(e) => setTargetSpaceId(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] focus:outline-none"
                >
                  {spaces.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.space_type})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Title</label>
                <input
                  type="text"
                  placeholder="e.g. Sunset Sushi & Walk"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Start Time</label>
                  <input
                    type="datetime-local"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3 py-2.5 text-xs text-[#111315] focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">End Time</label>
                  <input
                    type="datetime-local"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3 py-2.5 text-xs text-[#111315] focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Location</label>
                <input
                  type="text"
                  placeholder="e.g. Trattoria Bella"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Status</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setStatus('locked')}
                    className={`py-2.5 px-3 rounded-2xl border text-xs font-bold transition-all ${
                      status === 'locked'
                        ? 'border-[#00BA88] bg-[#00BA88]/10 text-[#00BA88]'
                        : 'border-[#EAECEF] bg-[#F9FAFB] text-[#7E8695]'
                    }`}
                  >
                    Locked In
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus('soft')}
                    className={`py-2.5 px-3 rounded-2xl border text-xs font-bold transition-all ${
                      status === 'soft'
                        ? 'border-[#F59E0B] bg-[#F59E0B]/10 text-[#F59E0B]'
                        : 'border-[#EAECEF] bg-[#F9FAFB] text-[#7E8695]'
                    }`}
                  >
                    Soft Plan
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-4 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98 transition-transform mt-3 shadow-lg"
              >
                Confirm & Protect
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
