'use client';

import React, { useEffect, useState } from 'react';
import { useSynk } from '@/lib/store';
import { Commitment, ConflictAlert, ReminderOption } from '@/types';
import { 
  Clock, 
  Plus, 
  Trash2, 
  AlertCircle, 
  Calculator,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Bell,
  MoreHorizontal,
  Download,
  Check,
  Edit3,
  MessageCircle,
  ShoppingCart,
  X
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { createWhatsAppShareUrl, formatCommitmentWhatsAppMessage } from '@/lib/whatsapp';
import { WhatsAppIcon } from './icons/WhatsAppIcon';
import {
  cleanQuickListName,
  isSpacePageVisible,
  listQuickListNames,
  summarizeQuickList,
} from '@/lib/space-pages';
import { 
  requestNotificationPermission, 
  sendLocalNotification, 
  downloadIcsWithAlarm, 
  scheduleBrowserReminder, 
  getReminderLabel 
} from '@/lib/notifications';
import {
  PLAN_CATEGORY_OPTIONS,
  getDefaultCategoryForSpace,
  getPlanBadgeMeta,
  inferCategoryFromText,
  resolvePlanCategory,
  type PlanFilterKey,
} from '@/lib/plan-categories';
import {
  formatPastRelativeLabel,
  getPlanTimingState,
  splitUpcomingAndPastPlans,
} from '@/lib/plan-timing';
import {
  checkCommitmentClash,
  findOverlappingCommitmentIds,
} from '@/lib/clash-detector';

const COUPLE_DATE_IDEAS = [
  { id: 'picnic', title: 'Picnic in the Park', category: 'date' as const, location: 'Park / Green Gardens' },
  { id: 'movie', title: 'Movie Night', category: 'date' as const, location: 'Cinema / Living Room' },
  { id: 'dinner', title: 'Dinner Date', category: 'date' as const, location: 'Romantic Restaurant' },
  { id: 'stargazing', title: 'Stargazing Night', category: 'date' as const, location: 'Scenic Viewpoint' },
  { id: 'cooking', title: 'Cooking Dinner Together', category: 'date' as const, location: 'Home Kitchen' },
  { id: 'coffee', title: 'Coffee Walk', category: 'date' as const, location: 'Local Cafe' },
  { id: 'getaway', title: 'Weekend Getaway', category: 'date' as const, location: 'Resort / Staycation' },
];

function toLocalDateTimeInput(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

interface CommitmentTimelineProps {
  focusedCommitmentId?: string | null;
  onClearFocusedCommitment?: () => void;
  onDiscussInChat?: (commitment: Commitment) => void;
  onOpenBudget?: (budgetId: string, spaceId?: string) => void;
  onOpenQuickList?: (listName: string, spaceId: string) => void;
}

export function CommitmentTimeline({
  focusedCommitmentId,
  onClearFocusedCommitment,
  onDiscussInChat,
  onOpenBudget,
  onOpenQuickList,
}: CommitmentTimelineProps = {}) {
  const { 
    commitments, 
    budgetPlans,
    budgetItems,
    quickShoppingItems,
    activeSpaceId, 
    setActiveSpaceId, 
    activeSpace,
    spaces, 
    addCommitment, 
    updateCommitment, 
    deleteCommitment, 
    toggleCommitmentStatus,
    addBudgetPlan,
    updateBudgetPlan,
    activePartnerName
  } = useSynk();

  const getTodayLocal = () => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const [viewMode, setViewMode] = useState<'schedule' | 'calendar'>('schedule');
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(getTodayLocal);
  const [currentMonthDate, setCurrentMonthDate] = useState<Date>(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [showPastPlans, setShowPastPlans] = useState(true);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const [showAddSheet, setShowAddSheet] = useState(false);
  const [activeActionCommitment, setActiveActionCommitment] = useState<Commitment | null>(null);
  const [isEditingAction, setIsEditingAction] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editStartTime, setEditStartTime] = useState('');
  const [editEndTime, setEditEndTime] = useState('');
  const [editCategory, setEditCategory] = useState<Commitment['category']>('solo');
  const [editStatus, setEditStatus] = useState<Commitment['status']>('locked');
  const [editError, setEditError] = useState<string | null>(null);

  const [conflictWarning, setConflictWarning] = useState<ConflictAlert | null>(null);
  const [pendingCommitment, setPendingCommitment] = useState<Omit<Commitment, 'id' | 'user_id'> | null>(null);
  const [pendingEdit, setPendingEdit] = useState<{
    id: string;
    updates: Partial<Commitment>;
    base: Commitment;
  } | null>(null);
  const [planFilter, setPlanFilter] = useState<PlanFilterKey>('all');

  // Form fields
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [startTime, setStartTime] = useState(() => `${getTodayLocal()}T19:00`);
  const [endTime, setEndTime] = useState(() => `${getTodayLocal()}T21:00`);
  const [category, setCategory] = useState<Commitment['category']>(() =>
    getDefaultCategoryForSpace(activeSpace?.space_type)
  );
  const [categoryManuallyPicked, setCategoryManuallyPicked] = useState(false);
  const [status, setStatus] = useState<Commitment['status']>('locked');
  const [reminder, setReminder] = useState<ReminderOption>('1h');

  // Optional attached budget state when creating a plan
  const [budgetAttachMode, setBudgetAttachMode] = useState<'none' | 'create' | 'existing'>('none');
  const [attachBudgetLimit, setAttachBudgetLimit] = useState('');
  const [attachExistingBudgetId, setAttachExistingBudgetId] = useState('');

  // Optional attached Quick List state when creating a plan
  const [listAttachMode, setListAttachMode] = useState<'none' | 'create' | 'existing'>('none');
  const [attachExistingListName, setAttachExistingListName] = useState('');
  const [showListPicker, setShowListPicker] = useState(false);

  // Re-sync picker when activeSpaceId changes (adjusting state during render)
  const [prevActiveSpaceId, setPrevActiveSpaceId] = useState(activeSpaceId);
  const [targetSpaceId, setTargetSpaceId] = useState(activeSpaceId !== 'all' ? activeSpaceId : '');

  if (prevActiveSpaceId !== activeSpaceId) {
    setPrevActiveSpaceId(activeSpaceId);
    setTargetSpaceId(activeSpaceId !== 'all' ? activeSpaceId : '');
  }

  const getSpaceTypeForId = (spaceId: string) =>
    spaces.find((s) => s.id === spaceId)?.space_type;

  const openAddSheet = () => {
    const effectiveId = activeSpaceId !== 'all' ? activeSpaceId : targetSpaceId;
    setCategory(getDefaultCategoryForSpace(getSpaceTypeForId(effectiveId) || activeSpace?.space_type));
    setCategoryManuallyPicked(false);
    setShowAddSheet(true);
  };

  // Open a specific commitment when navigated from a chat reference
  const [prevFocusedId, setPrevFocusedId] = useState<string | null>(null);
  if (focusedCommitmentId && focusedCommitmentId !== prevFocusedId) {
    setPrevFocusedId(focusedCommitmentId);
    const found = commitments.find((c) => c.id === focusedCommitmentId);
    if (found) {
      setActiveActionCommitment(found);
      setIsEditingAction(false);
      setEditError(null);
    }
  } else if (!focusedCommitmentId && prevFocusedId !== null) {
    setPrevFocusedId(null);
  }

  const openActionSheet = (c: Commitment) => {
    setActiveActionCommitment(c);
    setIsEditingAction(false);
    setEditError(null);
  };

  const closeActionSheet = () => {
    setShowListPicker(false);
    setActiveActionCommitment(null);
    setIsEditingAction(false);
    setEditError(null);
    onClearFocusedCommitment?.();
  };

  const startEditingCommitment = (c: Commitment) => {
    setEditTitle(c.title);
    setEditLocation(c.location || '');
    setEditNotes(c.notes || '');
    setEditStartTime(toLocalDateTimeInput(c.start_time));
    setEditEndTime(toLocalDateTimeInput(c.end_time));
    setEditCategory(resolvePlanCategory(c, getSpaceTypeForId(c.space_id)));
    setEditStatus(c.status === 'soft' ? 'soft' : 'locked');
    setEditError(null);
    setIsEditingAction(true);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeActionCommitment) return;
    if (!editTitle.trim()) {
      setEditError('Please enter a title for this plan.');
      return;
    }

    const localStartStr = editStartTime.includes('T') && editStartTime.split('T')[1].length === 5 ? `${editStartTime}:00` : editStartTime;
    const localEndStr = editEndTime.includes('T') && editEndTime.split('T')[1].length === 5 ? `${editEndTime}:00` : editEndTime;
    const localStartDate = new Date(localStartStr);
    const localEndDate = new Date(localEndStr);

    if (Number.isNaN(localStartDate.getTime()) || Number.isNaN(localEndDate.getTime())) {
      setEditError('Please choose valid start and end dates.');
      return;
    }
    if (!(localEndDate > localStartDate)) {
      setEditError('End date and time must be after the start date and time.');
      return;
    }

    const updates: Partial<Commitment> = {
      title: editTitle.trim(),
      location: editLocation.trim() || undefined,
      notes: editNotes.trim() || undefined,
      start_time: localStartDate.toISOString(),
      end_time: localEndDate.toISOString(),
      category: editCategory,
      status: activeActionCommitment.status === 'pending' ? 'pending' : editStatus,
    };

    const editClash = checkCommitmentClash(
      localStartDate,
      localEndDate,
      commitments,
      spaces,
      activeActionCommitment.id
    );
    if (editClash.hasConflict) {
      setPendingEdit({
        id: activeActionCommitment.id,
        updates,
        base: activeActionCommitment,
      });
      setPendingCommitment(null);
      setConflictWarning(editClash);
      return;
    }

    updateCommitment(activeActionCommitment.id, updates);

    const updatedItem: Commitment = {
      ...activeActionCommitment,
      ...updates,
    };
    setActiveActionCommitment(updatedItem);

    if (updatedItem.reminder && updatedItem.reminder !== 'none') {
      scheduleBrowserReminder(updatedItem, updatedItem.reminder);
    }

    setEditError(null);
    setIsEditingAction(false);
  };

  const toLocalDateKey = (isoStr: string) => {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return isoStr.split('T')[0];
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const filteredCommitments = commitments.filter((c) => {
    if (activeSpaceId !== 'all' && c.space_id !== activeSpaceId) return false;
    if (planFilter === 'all') return true;
    return resolvePlanCategory(c, getSpaceTypeForId(c.space_id)) === planFilter;
  });

  const { upcoming: upcomingCommitments, past: pastCommitments } = splitUpcomingAndPastPlans(
    filteredCommitments,
    nowMs
  );

  const calendarDayCommitments = filteredCommitments
    .filter((c) => toLocalDateKey(c.start_time) === selectedCalendarDate)
    .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());

  const getLinkedBudget = (commitmentId: string) =>
    budgetPlans.find((b) => b.commitment_id === commitmentId) || null;

  const getBudgetTotal = (budgetId: string) =>
    budgetItems
      .filter((i) => i.budget_id === budgetId)
      .reduce((sum, i) => sum + (Number(i.unit_cost) || 0) * (Number(i.quantity) || 1), 0);

  const getCurrencyPref = () => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('synk_currency_pref') || 'KSh';
    }
    return 'KSh';
  };

  const getBudgetAmountText = (linked: { id: string; budget_limit?: number | null }): string | null => {
    const itemsTotal = getBudgetTotal(linked.id);
    const limit = Math.max(0, Number(linked.budget_limit) || 0);
    const amount = itemsTotal > 0 ? itemsTotal : limit;
    if (amount <= 0) return null;
    return `${getCurrencyPref()} ${Math.round(amount).toLocaleString()}`;
  };

  const canShowBudgetFor = (spaceId: string) => isSpacePageVisible(spaces, spaceId, 'budget');
  const canShowQuickListFor = (spaceId: string) =>
    isSpacePageVisible(spaces, spaceId, 'quick_lists');

  const getQuickListChipText = (c: Commitment): string | null => {
    if (!c.quick_list_name || !canShowQuickListFor(c.space_id)) return null;
    const { total, pending } = summarizeQuickList(quickShoppingItems, c.space_id, c.quick_list_name);
    if (total === 0) return c.quick_list_name;
    if (pending === 0) return `${c.quick_list_name} · done`;
    return `${c.quick_list_name} · ${pending} left`;
  };

  const attachQuickListToPlan = (target: Commitment, listName: string) => {
    const clean = cleanQuickListName(listName);
    if (!clean) return;
    updateCommitment(target.id, { quick_list_name: clean });
    setActiveActionCommitment({ ...target, quick_list_name: clean });
    setShowListPicker(false);
  };

  const detachQuickListFromPlan = (target: Commitment) => {
    updateCommitment(target.id, { quick_list_name: null });
    setActiveActionCommitment({ ...target, quick_list_name: null });
  };

  const attachBudgetToCommitment = (created: Commitment) => {
    if (!canShowBudgetFor(created.space_id)) return;
    const startIsoDate = toLocalDateKey(created.start_time);
    const endIsoDate = toLocalDateKey(created.end_time);
    if (budgetAttachMode === 'create') {
      const budgetTitle = `${created.title.trim()} Budget`.slice(0, 80);
      addBudgetPlan({
        space_id: created.space_id,
        title: budgetTitle,
        budget_limit: Math.max(0, parseFloat(attachBudgetLimit) || 0),
        start_date: startIsoDate,
        end_date: endIsoDate !== startIsoDate ? endIsoDate : null,
        commitment_id: created.id,
      });
    } else if (budgetAttachMode === 'existing' && attachExistingBudgetId) {
      updateBudgetPlan(attachExistingBudgetId, {
        commitment_id: created.id,
        start_date: startIsoDate,
        end_date: endIsoDate !== startIsoDate ? endIsoDate : null,
      });
    }
  };

  const parseLocalDateTimeValue = (val: string): Date | null => {
    if (!val) return null;
    const normalized = val.includes('T') && val.split('T')[1]?.length === 5 ? `${val}:00` : val;
    const d = new Date(normalized);
    return Number.isNaN(d.getTime()) ? null : d;
  };

  const addHoursToLocalDateTimeInput = (val: string, hours: number): string => {
    const parsed = parseLocalDateTimeValue(val);
    if (!parsed) return val;
    const next = new Date(parsed.getTime() + hours * 3600000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}T${pad(next.getHours())}:${pad(next.getMinutes())}`;
  };

  const overlappingIds = findOverlappingCommitmentIds(commitments);

  const parsedAddStart = parseLocalDateTimeValue(startTime);
  const parsedAddEnd = parseLocalDateTimeValue(endTime);
  const isAddTimeInvalid = Boolean(
    parsedAddStart && parsedAddEnd && !(parsedAddEnd > parsedAddStart)
  );
  const liveAddClash =
    showAddSheet && parsedAddStart && parsedAddEnd && parsedAddEnd > parsedAddStart
      ? checkCommitmentClash(parsedAddStart, parsedAddEnd, commitments, spaces)
      : { hasConflict: false };

  const parsedEditStart = parseLocalDateTimeValue(editStartTime);
  const parsedEditEnd = parseLocalDateTimeValue(editEndTime);
  const isEditTimeInvalid = Boolean(
    parsedEditStart && parsedEditEnd && !(parsedEditEnd > parsedEditStart)
  );
  const liveEditClash =
    isEditingAction &&
    activeActionCommitment &&
    parsedEditStart &&
    parsedEditEnd &&
    parsedEditEnd > parsedEditStart
      ? checkCommitmentClash(
          parsedEditStart,
          parsedEditEnd,
          commitments,
          spaces,
          activeActionCommitment.id
        )
      : { hasConflict: false };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveSpaceId = activeSpaceId !== 'all' ? activeSpaceId : targetSpaceId;
    if (!effectiveSpaceId) {
      setConflictWarning({ hasConflict: true, message: 'Please select a space for this commitment.' });
      return;
    }

    const localStartDate = parseLocalDateTimeValue(startTime);
    const localEndDate = parseLocalDateTimeValue(endTime);
    if (!localStartDate || !localEndDate || !(localEndDate > localStartDate)) {
      return;
    }

    const data: Omit<Commitment, 'id' | 'user_id'> = {
      space_id: effectiveSpaceId,
      title,
      location,
      notes,
      start_time: localStartDate.toISOString(),
      end_time: localEndDate.toISOString(),
      category,
      status,
      visibility: 'space',
      reminder,
    };

    if (isSpacePageVisible(spaces, effectiveSpaceId, 'quick_lists')) {
      const attachedListName =
        listAttachMode === 'create'
          ? cleanQuickListName(title)
          : listAttachMode === 'existing'
            ? cleanQuickListName(attachExistingListName)
            : '';
      if (attachedListName) {
        data.quick_list_name = attachedListName;
      }
    }

    const result = addCommitment(data);
    if (!result.success) {
      if (result.conflict) {
        setPendingCommitment(data);
        setPendingEdit(null);
        setConflictWarning(result.conflict);
      } else {
        setConflictWarning({ hasConflict: true, message: result.message || 'Failed to add commitment.' });
      }
      return;
    }

    if (result.commitment) {
      attachBudgetToCommitment(result.commitment);
    }

    if (reminder !== 'none') {
      scheduleBrowserReminder({ ...data, id: 'new', user_id: '' } as Commitment, reminder);
    }

    try {
      confetti({ particleCount: 30, spread: 45, origin: { y: 0.85 } });
    } catch {}

    resetForm();
  };

  const handleForceCommitment = () => {
    if (pendingEdit) {
      updateCommitment(pendingEdit.id, pendingEdit.updates);
      const updatedItem: Commitment = {
        ...pendingEdit.base,
        ...pendingEdit.updates,
      };
      setActiveActionCommitment(updatedItem);
      if (updatedItem.reminder && updatedItem.reminder !== 'none') {
        scheduleBrowserReminder(updatedItem, updatedItem.reminder);
      }
      setConflictWarning(null);
      setPendingEdit(null);
      setEditError(null);
      setIsEditingAction(false);
      return;
    }

    if (pendingCommitment) {
      const res = addCommitment(pendingCommitment, true);
      if (res.success && res.commitment) {
        attachBudgetToCommitment(res.commitment);
      }
      if (pendingCommitment.reminder && pendingCommitment.reminder !== 'none') {
        scheduleBrowserReminder({ ...pendingCommitment, id: 'new', user_id: '' } as Commitment, pendingCommitment.reminder);
      }
      try {
        confetti({ particleCount: 30, spread: 45, origin: { y: 0.85 } });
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
    setCategory(getDefaultCategoryForSpace(activeSpace?.space_type));
    setCategoryManuallyPicked(false);
    setReminder('1h');
    setBudgetAttachMode('none');
    setAttachBudgetLimit('');
    setAttachExistingBudgetId('');
    setListAttachMode('none');
    setAttachExistingListName('');
    setTargetSpaceId(activeSpaceId !== 'all' ? activeSpaceId : '');
    setShowAddSheet(false);
  };

  const handleShareWhatsApp = (c: Commitment, isReminder = false) => {
    const text = formatCommitmentWhatsAppMessage(c, activePartnerName, isReminder);
    const url = createWhatsAppShareUrl(text);
    window.open(url, '_blank');
    setActiveActionCommitment(null);
  };

  const handleScheduleReminder = async (c: Commitment, opt: ReminderOption = '1h') => {
    const granted = await requestNotificationPermission();
    if (granted) {
      scheduleBrowserReminder(c, opt);
      sendLocalNotification(`Reminder Active: ${c.title}`, {
        body: `Alert set for ${getReminderLabel(opt)}. Synk will notify you on this device.`,
      });
    } else {
      alert('Notification permissions are not enabled in your browser settings. You can download the phone calendar alarm (.ics) below.');
    }
  };

  const handleDownloadCalendar = (c: Commitment) => {
    downloadIcsWithAlarm(c, c.reminder || '1h');
  };

  const handleUpdateReminderOption = (c: Commitment, opt: ReminderOption) => {
    updateCommitment(c.id, { reminder: opt });
    setActiveActionCommitment({ ...c, reminder: opt });
    if (opt !== 'none') {
      scheduleBrowserReminder(c, opt);
    }
  };

  const getDateBadge = (isoString: string) => {
    const d = new Date(isoString);
    return {
      weekday: d.toLocaleDateString('en-US', { weekday: 'short' }),
      day: d.getDate(),
      month: d.toLocaleDateString('en-US', { month: 'short' }),
      time: d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
    };
  };

  // Month navigation
  const year = currentMonthDate.getFullYear();
  const month = currentMonthDate.getMonth();
  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const adjustedFirstDay = (firstDayOfMonth + 6) % 7;

  return (
    <div className="space-y-4">
      {/* SECTION HEADER & CLEAN ACTIONS */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="min-w-0">
          <h2 className="text-base font-extrabold text-[#111315] tracking-tight">
            {upcomingCommitments.length > 0 || pastCommitments.length === 0 ? 'Upcoming Plans' : 'Plans'}
          </h2>
          <p className="text-xs text-[#7E8695] mt-0.5">
            {upcomingCommitments.length === 0 && pastCommitments.length === 0
              ? '0 plans'
              : upcomingCommitments.length > 0 && pastCommitments.length > 0
                ? `${upcomingCommitments.length} upcoming · ${pastCommitments.length} past`
                : upcomingCommitments.length > 0
                  ? `${upcomingCommitments.length} ${upcomingCommitments.length === 1 ? 'upcoming plan' : 'upcoming plans'}`
                  : `${pastCommitments.length} ${pastCommitments.length === 1 ? 'past plan' : 'past plans'}`}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Subtle View Toggle */}
          <div className="flex items-center bg-[#EAECEF]/80 p-0.5 rounded-full">
            <button
              onClick={() => setViewMode('schedule')}
              className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                viewMode === 'schedule'
                  ? 'bg-white text-[#111315] shadow-xs'
                  : 'text-[#7E8695] hover:text-[#111315]'
              }`}
            >
              List
            </button>
            <button
              onClick={() => setViewMode('calendar')}
              className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                viewMode === 'calendar'
                  ? 'bg-white text-[#111315] shadow-xs'
                  : 'text-[#7E8695] hover:text-[#111315]'
              }`}
            >
              Month
            </button>
          </div>

          {/* Primary Add Plan Button */}
          <button
            onClick={openAddSheet}
            disabled={spaces.length === 0}
            className="flex items-center gap-1 px-3.5 py-2 rounded-full bg-[#181A1D] text-white text-xs font-bold whitespace-nowrap shadow-soft active:scale-95 transition-transform disabled:opacity-50 disabled:pointer-events-none"
          >
            <Plus className="w-3.5 h-3.5 stroke-[3] shrink-0" />
            <span>Add Plan</span>
          </button>
        </div>
      </div>

      {/* FEATURED HERO CARD (Only ever shows live or upcoming plans, never past plans) */}
      {viewMode === 'schedule' && upcomingCommitments.length > 0 && (() => {
        const heroPlan = upcomingCommitments[0];
        const heroBadge = getPlanBadgeMeta(heroPlan, getSpaceTypeForId(heroPlan.space_id));
        const heroTiming = getPlanTimingState(heroPlan, nowMs);
        return (
        <div
          onClick={() => openActionSheet(heroPlan)}
          className="relative overflow-hidden bg-white rounded-[28px] p-4 shadow-card border border-black/[0.03] cursor-pointer active:scale-[0.99] transition-transform"
        >
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#7E8695] mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span>
                {heroTiming === 'ongoing'
                  ? 'Happening Now'
                  : heroPlan.source === 'booking'
                    ? 'Booking Request'
                    : 'Up Next'}
              </span>
              <span className={`text-[10px] font-bold normal-case tracking-normal px-2 py-0.5 rounded-full shrink-0 ${heroBadge.badgeClass}`}>
                {heroBadge.label}
              </span>
              {overlappingIds.has(heroPlan.id) && (
                <span className="text-[10px] font-bold normal-case tracking-normal px-2 py-0.5 rounded-full bg-[#FFF0F4] text-[#D32F2F] inline-flex items-center gap-1 shrink-0">
                  <AlertCircle className="w-2.5 h-2.5 text-[#FF3B69]" />
                  <span>Time Clash</span>
                </span>
              )}
              {activeSpaceId === 'all' && (
                <span className="text-[10px] font-bold normal-case tracking-normal px-2 py-0.5 rounded-full bg-[#F4F6F8] text-[#7E8695] truncate">
                  {spaces.find((s) => s.id === heroPlan.space_id)?.name || 'Space'}
                </span>
              )}
            </div>
            {heroTiming === 'ongoing' ? (
              <span className="text-[#00BA88] font-bold text-[11px] flex items-center gap-1.5 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[#00BA88] animate-pulse" />
                Live
              </span>
            ) : heroPlan.status === 'pending' ? (
              <span className="text-[#D97706] font-bold text-[11px] flex items-center gap-1.5 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[#D97706]" />
                Pending
              </span>
            ) : (
              <span className="text-[#00BA88] font-bold text-[11px] flex items-center gap-1.5 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[#00BA88]" />
                Confirmed
              </span>
            )}
          </div>

          <div className="flex items-start gap-3.5">
            {/* Solid High-Contrast Calendar Block */}
            <div
              className={`w-14 h-16 rounded-2xl flex flex-col items-center justify-center shrink-0 shadow-sm text-white ${
                heroPlan.status === 'pending'
                  ? 'bg-[#D97706]'
                  : 'bg-[#00BA88]'
              }`}
            >
              <span className="text-[9px] font-bold uppercase tracking-wider opacity-90">
                {getDateBadge(heroPlan.start_time).weekday}
              </span>
              <span className="text-xl font-black leading-none my-0.5">
                {getDateBadge(heroPlan.start_time).day}
              </span>
              <span className="text-[9px] font-bold uppercase tracking-wider opacity-90">
                {getDateBadge(heroPlan.start_time).month}
              </span>
            </div>

            {/* Details */}
            <div className="flex-1 min-w-0">
              <h3 className="text-base font-extrabold text-[#111315] tracking-tight truncate">
                {heroPlan.title}
              </h3>

              {heroPlan.source === 'booking' && (
                <div className="text-xs font-bold text-[#D97706] mt-0.5">
                  Proposed by {heroPlan.proposer_name || 'Visitor'}
                </div>
              )}

              <div className="flex items-center gap-1.5 text-xs text-[#7E8695] mt-1 min-w-0">
                <Clock className="w-3.5 h-3.5 text-[#A3AAB8] shrink-0" />
                <span className="font-semibold text-[#111315] shrink-0">
                  {getDateBadge(heroPlan.start_time).time}
                </span>
                {heroPlan.location && (
                  <>
                    <span className="shrink-0">·</span>
                    <span className="truncate">{heroPlan.location}</span>
                  </>
                )}
              </div>

              {(() => {
                const linked = canShowBudgetFor(heroPlan.space_id) ? getLinkedBudget(heroPlan.id) : null;
                const listText = onOpenQuickList ? getQuickListChipText(heroPlan) : null;
                if (!linked && !listText) return null;
                return (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {listText && heroPlan.quick_list_name && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenQuickList?.(heroPlan.quick_list_name || '', heroPlan.space_id);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EEF4FF] text-[#3563E9] text-[11px] font-bold active:scale-95 transition-transform max-w-full"
                    >
                      <ShoppingCart className="w-3 h-3 shrink-0" />
                      <span className="truncate">{listText}</span>
                    </button>
                  )}
                  {linked && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenBudget?.(linked.id, linked.space_id);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E6F8F3] text-[#00BA88] text-[11px] font-bold active:scale-95 transition-transform"
                  >
                    <Calculator className="w-3 h-3" />
                    <span>
                      {getBudgetAmountText(linked)
                        ? `Budget: ${getBudgetAmountText(linked)}`
                        : 'Open Budget'}
                    </span>
                  </button>
                  )}
                  </div>
                );
              })()}

              <div
                className="mt-3 flex items-center gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                {heroPlan.source === 'booking' && heroPlan.status === 'pending' ? (
                  <>
                    <button
                      onClick={() => updateCommitment(heroPlan.id, { status: 'locked' })}
                      className="px-3.5 py-1.5 rounded-full bg-[#00BA88] text-white text-[11px] font-bold whitespace-nowrap hover:bg-[#009b70] active:scale-95 transition-all shadow-sm flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                      <span>Approve</span>
                    </button>
                    <button
                      onClick={() => deleteCommitment(heroPlan.id)}
                      className="px-3.5 py-1.5 rounded-full bg-[#FFF0F4] text-[#FF3B69] text-[11px] font-bold whitespace-nowrap hover:bg-[#ffe2ea] active:scale-95 transition-all"
                    >
                      Decline
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => openActionSheet(heroPlan)}
                      className="px-3.5 py-1.5 rounded-full bg-[#F4F6F8] text-[#111315] text-[11px] font-bold whitespace-nowrap hover:bg-[#EAECEF] active:scale-95 transition-all"
                    >
                      Manage
                    </button>
                    <button
                      onClick={() => handleShareWhatsApp(heroPlan, false)}
                      className="px-3.5 py-1.5 rounded-full bg-[#E6F8F3] text-[#111315] text-[11px] font-bold whitespace-nowrap flex items-center gap-1.5 hover:bg-[#d6f6e1] active:scale-95 transition-all"
                    >
                      <WhatsAppIcon className="w-3.5 h-3.5 text-[#25D366] shrink-0" />
                      <span>WhatsApp</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* Compact Universal Category Filter Pills (shown when 3+ plans exist or a filter is active) */}
      {(planFilter !== 'all' || commitments.filter((c) => activeSpaceId === 'all' || c.space_id === activeSpaceId).length >= 3) && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {[
            { id: 'all' as PlanFilterKey, label: 'All' },
            ...PLAN_CATEGORY_OPTIONS.map((opt) => ({
              id: opt.value as PlanFilterKey,
              label: opt.filterLabel,
            })),
          ].map((pill) => (
            <button
              key={pill.id}
              onClick={() => setPlanFilter(pill.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold shrink-0 whitespace-nowrap transition-all ${
                planFilter === pill.id
                  ? 'bg-[#181A1D] text-white shadow-sm'
                  : 'bg-white text-[#7E8695] hover:text-[#111315] border border-black/[0.04]'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      )}

      {/* CALENDAR VIEW */}
      {viewMode === 'calendar' && (
        <div className="bg-white rounded-[32px] p-5 shadow-card border border-black/[0.02] space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-extrabold text-[#111315]">
              {currentMonthDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </h4>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setCurrentMonthDate(new Date(year, month - 1, 1))}
                className="p-1.5 rounded-full bg-[#F4F6F8] text-[#7E8695] active:scale-90"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => setCurrentMonthDate(new Date(year, month + 1, 1))}
                className="p-1.5 rounded-full bg-[#F4F6F8] text-[#7E8695] active:scale-90"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 text-center text-[10px] font-bold text-[#A3AAB8] uppercase">
            <span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span><span>Su</span>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: adjustedFirstDay }).map((_, idx) => (
              <div key={`empty-${idx}`} className="h-9" />
            ))}

            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const dateString = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
              const isSelected = selectedCalendarDate === dateString;
              const dayPlans = filteredCommitments.filter((c) => c.start_time.startsWith(dateString));

              return (
                <button
                  key={dateString}
                  onClick={() => setSelectedCalendarDate(dateString)}
                  className={`h-9 rounded-2xl flex flex-col items-center justify-center relative transition-all active:scale-95 ${
                    isSelected
                      ? 'bg-[#181A1D] text-white font-bold shadow-sm'
                      : 'bg-[#F9FAFB] text-[#111315] hover:bg-[#F4F6F8] text-xs font-semibold'
                  }`}
                >
                  <span>{dayNum}</span>
                  {dayPlans.length > 0 && (
                    <span className="w-1.5 h-1.5 rounded-full mt-0.5 bg-[#00BA88]" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-[#F4F6F8] flex items-center justify-between text-xs">
            <span className="text-[#7E8695]">
              Selected: <span className="font-bold text-[#111315]">{selectedCalendarDate}</span>
            </span>
            <button
              onClick={() => {
                setStartTime(`${selectedCalendarDate}T19:00`);
                setEndTime(`${selectedCalendarDate}T21:00`);
                openAddSheet();
              }}
              disabled={spaces.length === 0}
              className="text-[#00BA88] font-bold text-xs hover:underline disabled:opacity-50 disabled:pointer-events-none"
            >
              + Add for date
            </button>
          </div>
        </div>
      )}

      {/* COMMITMENTS LIST (Clean, calm, airy, with Upcoming vs Past separation) */}
      <div className="space-y-3">
        {(() => {
          const renderPlanCard = (c: Commitment) => {
            const dateBadge = getDateBadge(c.start_time);
            const isLocked = c.status === 'locked';
            const badgeMeta = getPlanBadgeMeta(c, getSpaceTypeForId(c.space_id));
            const timing = getPlanTimingState(c, nowMs);
            const isPast = timing === 'past';
            const isOngoing = timing === 'ongoing';

            return (
              <div
                key={c.id}
                onClick={() => openActionSheet(c)}
                className={`bg-white rounded-[26px] p-4 shadow-card border border-black/[0.015] flex items-center justify-between gap-3 transition-all active:scale-[0.99] cursor-pointer hover:border-black/[0.06] ${
                  isPast ? 'opacity-80 hover:opacity-100' : ''
                }`}
              >
                {/* Left: Clean Date Tile */}
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`w-11 h-12 rounded-2xl flex flex-col items-center justify-center shrink-0 shadow-sm ${
                      isPast
                        ? 'bg-[#EAECEF] text-[#6B7280]'
                        : isOngoing
                          ? 'bg-[#00BA88] text-white'
                          : isLocked
                            ? 'bg-[#181A1D] text-white'
                            : 'bg-[#FEF3C7] text-[#D97706]'
                    }`}
                  >
                    <span className="text-[8px] font-bold uppercase tracking-wider opacity-90">
                      {dateBadge.weekday}
                    </span>
                    <span className="text-base font-extrabold leading-tight">
                      {dateBadge.day}
                    </span>
                    {isPast && (
                      <span className="text-[7px] font-bold uppercase tracking-wider opacity-80 leading-none">
                        {dateBadge.month}
                      </span>
                    )}
                  </div>

                  {/* Details */}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h4
                        className={`text-sm font-extrabold tracking-tight truncate ${
                          isPast ? 'text-[#555A64]' : 'text-[#111315]'
                        }`}
                      >
                        {c.title}
                      </h4>
                      {isPast && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F3F4F6] text-[#6B7280] shrink-0">
                          {formatPastRelativeLabel(c.end_time || c.start_time, nowMs)}
                        </span>
                      )}
                      {isOngoing && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E6F8F3] text-[#00BA88] shrink-0">
                          Happening Now
                        </span>
                      )}
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${badgeMeta.badgeClass}`}>
                        {badgeMeta.label}
                      </span>
                      {!isPast && overlappingIds.has(c.id) && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FFF0F4] text-[#D32F2F] inline-flex items-center gap-1 shrink-0">
                          <AlertCircle className="w-2.5 h-2.5 text-[#FF3B69]" />
                          <span>Time Clash</span>
                        </span>
                      )}
                      {activeSpaceId === 'all' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F6F8] text-[#7E8695] shrink-0">
                          {spaces.find((s) => s.id === c.space_id)?.name || 'Space'}
                        </span>
                      )}
                      {onOpenQuickList && getQuickListChipText(c) && c.quick_list_name && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenQuickList(c.quick_list_name || '', c.space_id);
                          }}
                          className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#EEF4FF] text-[#3563E9] shrink-0 max-w-[140px] active:scale-95 transition-transform"
                        >
                          <ShoppingCart className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">{getQuickListChipText(c)}</span>
                        </button>
                      )}
                      {(() => {
                        const linked = canShowBudgetFor(c.space_id) ? getLinkedBudget(c.id) : null;
                        if (!linked) return null;
                        return (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenBudget?.(linked.id, linked.space_id);
                            }}
                            className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E6F8F3] text-[#00BA88] shrink-0 active:scale-95 transition-transform"
                          >
                            <Calculator className="w-2.5 h-2.5" />
                            <span>
                              {getBudgetAmountText(linked) || 'Open Budget'}
                            </span>
                          </button>
                        );
                      })()}
                    </div>
                    {c.source === 'booking' && (
                      <div className="text-[10px] text-[#D97706] font-bold mt-0.5">
                        Proposed by {c.proposer_name || 'Visitor'}
                      </div>
                    )}
                    <div className="flex items-center gap-2 text-[11px] text-[#7E8695] mt-0.5 flex-wrap">
                      <span className={`font-semibold ${isPast ? 'text-[#6B7280]' : 'text-[#111315]'}`}>
                        {dateBadge.time}
                      </span>
                      {c.location && (
                        <>
                          <span>·</span>
                          <span className="truncate">{c.location}</span>
                        </>
                      )}
                      {!isPast && c.reminder && c.reminder !== 'none' && (
                        <span className="text-[9px] font-bold text-[#00BA88] bg-[#E6F8F3] px-1.5 py-0.5 rounded-full flex items-center gap-0.5">
                          <Bell className="w-2.5 h-2.5 stroke-[2.5]" />
                          <span>{getReminderLabel(c.reminder)}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Actions */}
                {!isPast && c.source === 'booking' && c.status === 'pending' ? (
                  <div
                    className="flex items-center gap-1.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      onClick={() => updateCommitment(c.id, { status: 'locked' })}
                      className="px-2.5 py-1 rounded-full bg-[#00BA88] text-white text-[11px] font-bold active:scale-95 shadow-sm"
                      title="Approve booking"
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => deleteCommitment(c.id)}
                      className="px-2.5 py-1 rounded-full bg-[#FFF0F4] text-[#FF3B69] text-[11px] font-bold active:scale-95"
                      title="Decline booking"
                    >
                      Decline
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      openActionSheet(c);
                    }}
                    className="p-2 rounded-full text-[#A3AAB8] hover:text-[#111315] hover:bg-[#F4F6F8] shrink-0 active:scale-90 transition-transform"
                    title="Manage plan"
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          };

          if (viewMode === 'calendar') {
            if (calendarDayCommitments.length === 0) {
              return (
                <div className="text-center py-8 px-5 rounded-[28px] bg-white shadow-card border border-black/[0.02] text-[#7E8695] space-y-2">
                  <p className="text-xs font-extrabold text-[#111315]">
                    No plans on {selectedCalendarDate}
                  </p>
                  <p className="text-[11px] text-[#7E8695]">
                    Tap &ldquo;+ Add for date&rdquo; above to schedule something.
                  </p>
                </div>
              );
            }
            return calendarDayCommitments.map(renderPlanCard);
          }

          if (upcomingCommitments.length === 0 && pastCommitments.length === 0) {
            return (
              <div className="text-center py-12 px-5 rounded-[32px] bg-white shadow-card border border-black/[0.02] text-[#7E8695] space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-[#E6F8F3] flex items-center justify-center text-[#00BA88] mx-auto">
                  <Calendar className="w-6 h-6 stroke-[2]" />
                </div>
                <div>
                  <p className="text-sm font-extrabold text-[#111315]">
                    {planFilter !== 'all' ? 'No matching plans in this category' : 'No plans yet'}
                  </p>
                  <p className="text-xs mt-1 text-[#7E8695] max-w-xs mx-auto">
                    {planFilter !== 'all'
                      ? 'Try switching back to All or add a new plan here.'
                      : activeSpace?.space_type === 'couple'
                        ? 'Add your first date night, outing, or shared plan so nothing overlaps.'
                        : 'Add appointments, errands, work meetings, or personal plans to stay organized.'}
                  </p>
                </div>
                <div className="flex flex-col items-center gap-2 pt-1">
                  {planFilter !== 'all' ? (
                    <button
                      onClick={() => setPlanFilter('all')}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-95 transition-transform shadow-soft"
                    >
                      <span>Show All Plans</span>
                    </button>
                  ) : (
                    <button
                      onClick={openAddSheet}
                      disabled={spaces.length === 0}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-95 transition-transform shadow-soft disabled:opacity-50 disabled:pointer-events-none"
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[3]" />
                      <span>Add First Plan</span>
                    </button>
                  )}
                  {planFilter === 'all' && spaces.some((s) => s.space_type === 'couple') && activeSpace?.space_type !== 'couple' && (
                    <button
                      onClick={() => {
                        const coupleSpace = spaces.find((s) => s.space_type === 'couple');
                        if (coupleSpace) setActiveSpaceId(coupleSpace.id);
                        else setActiveSpaceId('all');
                      }}
                      className="text-[11px] font-bold text-[#00BA88] hover:underline"
                    >
                      Switch to Date Space
                    </button>
                  )}
                </div>
              </div>
            );
          }

          return (
            <>
              {/* Remaining upcoming plans (first one is in the Hero Card above) */}
              {upcomingCommitments.length === 0 ? (
                <div className="p-5 rounded-[28px] bg-white shadow-card border border-black/[0.02] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[#111315]">No upcoming plans</p>
                    <p className="text-[11px] text-[#7E8695] mt-0.5">
                      Your previous plans have passed. Ready to schedule what&apos;s next?
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openAddSheet}
                    disabled={spaces.length === 0}
                    className="px-3.5 py-2 rounded-full bg-[#181A1D] text-white text-xs font-bold shrink-0 active:scale-95 transition-transform disabled:opacity-50"
                  >
                    + Add
                  </button>
                </div>
              ) : (
                upcomingCommitments.slice(1).map(renderPlanCard)
              )}

              {/* Past Plans Section */}
              {pastCommitments.length > 0 && (
                <div className="pt-2 space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-[#6B7280] uppercase tracking-wider">
                        Past Plans
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#EAECEF] text-[#6B7280]">
                        {pastCommitments.length}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPastPlans((prev) => !prev)}
                      className="text-[11px] font-bold text-[#7E8695] hover:text-[#111315]"
                    >
                      {showPastPlans ? 'Hide' : 'Show'}
                    </button>
                  </div>

                  {showPastPlans && (
                    <div className="space-y-2.5">
                      {pastCommitments.map(renderPlanCard)}
                    </div>
                  )}
                </div>
              )}
            </>
          );
        })()}
      </div>

      {/* COMMITMENT ACTION SHEET (Manage & Edit Plan) */}
      {activeActionCommitment && (
        <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm flex flex-col justify-end p-3 sm:p-4 pb-4 sm:pb-12 overflow-y-auto">
          <div className="absolute inset-0" onClick={closeActionSheet} />

          <div className="relative bg-white rounded-[32px] p-5 sm:p-6 max-w-md w-full mx-auto shadow-2xl space-y-4 max-h-[85dvh] overflow-y-auto overscroll-contain my-auto sm:my-0">
            <div className="w-12 h-1.5 rounded-full bg-[#EAECEF] mx-auto -mt-2 mb-2" />

            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-extrabold text-[#111315]">
                    {isEditingAction ? 'Edit Plan Date & Details' : activeActionCommitment.title}
                  </h3>
                  {!isEditingAction && getPlanTimingState(activeActionCommitment, nowMs) === 'past' && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F3F4F6] text-[#6B7280]">
                      {formatPastRelativeLabel(
                        activeActionCommitment.end_time || activeActionCommitment.start_time,
                        nowMs
                      )}
                    </span>
                  )}
                  {!isEditingAction && getPlanTimingState(activeActionCommitment, nowMs) === 'ongoing' && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E6F8F3] text-[#00BA88]">
                      Happening Now
                    </span>
                  )}
                </div>
                {!isEditingAction && activeActionCommitment.source === 'booking' && (
                  <div className="text-xs font-bold text-[#D97706] mt-0.5">
                    Booking Request from {activeActionCommitment.proposer_name || 'Visitor'}
                  </div>
                )}
                {!isEditingAction && (
                  <p className="text-xs text-[#7E8695] mt-0.5">
                    {getDateBadge(activeActionCommitment.start_time).weekday}, {getDateBadge(activeActionCommitment.start_time).month} {getDateBadge(activeActionCommitment.start_time).day} · {getDateBadge(activeActionCommitment.start_time).time} - {getDateBadge(activeActionCommitment.end_time).time}
                  </p>
                )}
                {!isEditingAction && activeActionCommitment.location && (
                  <p className="text-xs text-[#7E8695] mt-0.5">{activeActionCommitment.location}</p>
                )}
              </div>
              <button
                type="button"
                onClick={closeActionSheet}
                className="p-1.5 rounded-full text-[#7E8695] hover:bg-[#F4F6F8] shrink-0"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isEditingAction ? (
              <form onSubmit={handleEditSubmit} className="space-y-3 pt-1">
                {editError && (
                  <div className="p-3 rounded-2xl bg-[#FFF0F4] text-[#FF3B69] text-xs font-bold">
                    {editError}
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Title</label>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2.5 text-xs text-[#111315] focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1.5">Category</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {PLAN_CATEGORY_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setEditCategory(opt.value)}
                        className={`py-2 px-2.5 rounded-xl border text-[11px] font-bold transition-all text-center ${
                          editCategory === opt.value
                            ? opt.activeButtonClass
                            : 'border-[#EAECEF] bg-[#F9FAFB] text-[#7E8695] hover:text-[#111315]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Start Date & Time</label>
                      <input
                        type="datetime-local"
                        value={editStartTime}
                        onChange={(e) => {
                          setEditStartTime(e.target.value);
                          setEditError(null);
                        }}
                        className="w-full bg-[#F4F6F8] rounded-2xl px-3.5 py-2.5 text-xs text-[#111315] focus:outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label
                        className={`block text-[11px] font-bold mb-1 ${
                          isEditTimeInvalid ? 'text-[#FF3B69]' : 'text-[#7E8695]'
                        }`}
                      >
                        End Date & Time
                      </label>
                      <input
                        type="datetime-local"
                        value={editEndTime}
                        min={editStartTime || undefined}
                        onChange={(e) => {
                          setEditEndTime(e.target.value);
                          setEditError(null);
                        }}
                        aria-invalid={isEditTimeInvalid}
                        className={`w-full rounded-2xl px-3.5 py-2.5 text-xs focus:outline-none transition-all ${
                          isEditTimeInvalid
                            ? 'bg-[#FFF0F4] text-[#B91C1C] ring-2 ring-[#FF3B69] border border-[#FF3B69]/40'
                            : 'bg-[#F4F6F8] text-[#111315]'
                        }`}
                        required
                      />
                    </div>
                  </div>

                  {isEditTimeInvalid && (
                    <div className="p-2.5 rounded-2xl bg-[#FFF0F4] border border-[#FF3B69]/30 text-[#D32F2F] text-[11px] font-bold flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <AlertCircle className="w-3.5 h-3.5 text-[#FF3B69] shrink-0" />
                        <span>End time must be after start time.</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditEndTime(addHoursToLocalDateTimeInput(editStartTime, 2));
                          setEditError(null);
                        }}
                        className="px-2.5 py-1 rounded-full bg-white text-[#111315] text-[10px] font-extrabold border border-black/[0.06] shrink-0 active:scale-95"
                      >
                        Set +2h
                      </button>
                    </div>
                  )}

                  {!isEditTimeInvalid && liveEditClash.hasConflict && (
                    <div className="p-2.5 rounded-2xl bg-[#FFF0F4] border border-[#FF3B69]/30 text-[#D32F2F] text-[11px] font-bold flex items-start gap-2 leading-snug">
                      <AlertCircle className="w-3.5 h-3.5 text-[#FF3B69] shrink-0 mt-0.5" />
                      <span>{liveEditClash.message}</span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Location</label>
                  <input
                    type="text"
                    placeholder="e.g. Trattoria Bella"
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Notes (Optional)</label>
                  <textarea
                    rows={2}
                    placeholder="Any extra details..."
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none resize-none"
                  />
                </div>

                {activeActionCommitment.status !== 'pending' && (
                  <div>
                    <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Status</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setEditStatus('locked')}
                        className={`py-2.5 px-3 rounded-2xl border text-xs font-bold transition-all ${
                          editStatus === 'locked'
                            ? 'border-[#00BA88] bg-[#00BA88]/10 text-[#00BA88]'
                            : 'border-[#EAECEF] bg-[#F9FAFB] text-[#7E8695]'
                        }`}
                      >
                        Locked In
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditStatus('soft')}
                        className={`py-2.5 px-3 rounded-2xl border text-xs font-bold transition-all ${
                          editStatus === 'soft'
                            ? 'border-[#F59E0B] bg-[#F59E0B]/10 text-[#F59E0B]'
                            : 'border-[#EAECEF] bg-[#F9FAFB] text-[#7E8695]'
                        }`}
                      >
                        Soft Plan
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingAction(false);
                      setEditError(null);
                    }}
                    className="px-4 py-3 rounded-full bg-[#F4F6F8] text-[#7E8695] text-xs font-bold active:scale-95"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isEditTimeInvalid}
                    className="flex-1 py-3 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98 shadow-lg disabled:opacity-45 disabled:pointer-events-none"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            ) : (
              <>
                {/* Reminder Setting & Options */}
                <div className="bg-[#F4F6F8] rounded-2xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#111315] flex items-center gap-1.5">
                      <Bell className="w-3.5 h-3.5 text-[#00BA88]" />
                      <span>Set Reminder Timing</span>
                    </span>
                    <span className="text-[10px] text-[#00BA88] font-bold">
                      {getReminderLabel(activeActionCommitment.reminder || '1h')}
                    </span>
                  </div>
                  
                  <div className="grid grid-cols-5 gap-1 pt-1">
                    {(['none', '15m', '1h', '2h', '1d'] as ReminderOption[]).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => handleUpdateReminderOption(activeActionCommitment, opt)}
                        className={`py-1.5 rounded-lg text-[10px] font-bold transition-all text-center ${
                          (activeActionCommitment.reminder || '1h') === opt
                            ? 'bg-[#181A1D] text-white shadow-sm'
                            : 'bg-white text-[#7E8695] hover:text-[#111315]'
                        }`}
                      >
                        {opt === 'none' ? 'Off' : opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  {activeActionCommitment.source === 'booking' && activeActionCommitment.status === 'pending' && (
                    <div className="grid grid-cols-2 gap-2 pb-1">
                      <button
                        onClick={() => {
                          updateCommitment(activeActionCommitment.id, { status: 'locked' });
                          closeActionSheet();
                        }}
                        className="p-3.5 rounded-2xl bg-[#00BA88] text-white font-bold text-xs flex items-center justify-center gap-1.5 active:scale-98 transition-transform shadow-md"
                      >
                        <Check className="w-4 h-4 stroke-[3]" />
                        <span>Approve Booking</span>
                      </button>
                      <button
                        onClick={() => {
                          deleteCommitment(activeActionCommitment.id);
                          closeActionSheet();
                        }}
                        className="p-3.5 rounded-2xl bg-[#FFF0F4] text-[#FF3B69] font-bold text-xs flex items-center justify-center gap-1.5 active:scale-98 transition-transform"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Decline</span>
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => startEditingCommitment(activeActionCommitment)}
                    className="w-full p-3.5 rounded-2xl bg-[#181A1D] text-white font-bold text-xs flex items-center justify-center gap-2 active:scale-98 transition-transform shadow-sm"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span>Edit Date & Details</span>
                  </button>

                  {onOpenQuickList && canShowQuickListFor(activeActionCommitment.space_id) && (() => {
                    const target = activeActionCommitment;
                    if (target.quick_list_name) {
                      const summary = summarizeQuickList(quickShoppingItems, target.space_id, target.quick_list_name);
                      return (
                        <div className="flex items-stretch gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              closeActionSheet();
                              onOpenQuickList(target.quick_list_name || '', target.space_id);
                            }}
                            className="flex-1 min-w-0 p-3.5 rounded-2xl bg-[#EEF4FF] text-[#111315] font-bold text-xs flex items-center justify-between gap-2 active:scale-98 transition-transform"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <ShoppingCart className="w-4 h-4 text-[#3563E9] shrink-0" />
                              <span className="truncate">Open List: {target.quick_list_name}</span>
                            </div>
                            <span className="text-[11px] font-extrabold text-[#3563E9] shrink-0 tabular-nums">
                              {summary.total === 0
                                ? 'Empty'
                                : summary.pending === 0
                                  ? 'All done'
                                  : `${summary.pending} left`}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => detachQuickListFromPlan(target)}
                            className="px-3 rounded-2xl bg-[#F9FAFB] text-[#7E8695] hover:text-[#FF3B69] active:scale-95 transition-transform"
                            aria-label="Detach quick list from this plan"
                            title="Detach list (items are kept)"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    }
                    const existingLists = listQuickListNames(quickShoppingItems, target.space_id);
                    const newListName = cleanQuickListName(target.title);
                    return (
                      <div className="rounded-2xl bg-[#F9FAFB] overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setShowListPicker((v) => !v)}
                          className="w-full p-3.5 text-[#111315] font-bold text-xs flex items-center justify-between gap-2 hover:bg-[#F4F6F8] active:scale-98 transition-transform"
                        >
                          <div className="flex items-center gap-2">
                            <ShoppingCart className="w-4 h-4 text-[#3563E9]" />
                            <span>Attach a Quick List</span>
                          </div>
                          <span className="text-[10px] font-bold text-[#3563E9]">
                            {showListPicker ? 'Cancel' : '+ Attach'}
                          </span>
                        </button>
                        {showListPicker && (
                          <div className="px-3 pb-3 space-y-1.5">
                            {newListName && !existingLists.some((n) => n.toLowerCase() === newListName.toLowerCase()) && (
                              <button
                                type="button"
                                onClick={() => {
                                  attachQuickListToPlan(target, newListName);
                                  closeActionSheet();
                                  onOpenQuickList(newListName, target.space_id);
                                }}
                                className="w-full text-left px-3 py-2.5 rounded-xl bg-white border border-black/[0.04] text-[11px] font-bold text-[#111315] flex items-center gap-2 active:scale-98"
                              >
                                <Plus className="w-3.5 h-3.5 text-[#3563E9] shrink-0" />
                                <span className="truncate">New list: {newListName}</span>
                              </button>
                            )}
                            {existingLists.map((name) => {
                              const summary = summarizeQuickList(quickShoppingItems, target.space_id, name);
                              return (
                                <button
                                  key={name}
                                  type="button"
                                  onClick={() => attachQuickListToPlan(target, name)}
                                  className="w-full text-left px-3 py-2.5 rounded-xl bg-white border border-black/[0.04] text-[11px] font-bold text-[#111315] flex items-center justify-between gap-2 active:scale-98"
                                >
                                  <span className="truncate">{name}</span>
                                  <span className="text-[10px] text-[#7E8695] shrink-0">
                                    {summary.pending} left
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {onOpenBudget && canShowBudgetFor(activeActionCommitment.space_id) && (() => {
                    const linked = getLinkedBudget(activeActionCommitment.id);
                    if (linked) {
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            closeActionSheet();
                            onOpenBudget(linked.id, linked.space_id);
                          }}
                          className="w-full p-3.5 rounded-2xl bg-[#E6F8F3] text-[#111315] font-bold text-xs flex items-center justify-between gap-2 active:scale-98 transition-transform"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Calculator className="w-4 h-4 text-[#00BA88] shrink-0" />
                            <span className="truncate">Open Budget: {linked.title}</span>
                          </div>
                          <span className="text-[11px] font-extrabold text-[#00BA88] shrink-0 tabular-nums">
                            {getBudgetAmountText(linked) || 'Set amount'}
                          </span>
                        </button>
                      );
                    }
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          const target = activeActionCommitment;
                          const startIso = target.start_time.split('T')[0];
                          const endIso = target.end_time.split('T')[0];
                          const res = addBudgetPlan({
                            space_id: target.space_id,
                            title: `${target.title} Budget`,
                            budget_limit: 0,
                            start_date: startIso,
                            end_date: endIso !== startIso ? endIso : null,
                            commitment_id: target.id,
                          });
                          if (res.success && res.budget) {
                            closeActionSheet();
                            onOpenBudget(res.budget.id, res.budget.space_id);
                          }
                        }}
                        className="w-full p-3.5 rounded-2xl bg-[#F9FAFB] text-[#111315] font-bold text-xs flex items-center justify-between gap-2 hover:bg-[#F4F6F8] active:scale-98 transition-transform"
                      >
                        <div className="flex items-center gap-2">
                          <Calculator className="w-4 h-4 text-[#00BA88]" />
                          <span>Attach a Budget Plan</span>
                        </div>
                        <span className="text-[10px] font-bold text-[#00BA88]">+ Create</span>
                      </button>
                    );
                  })()}

                  {onDiscussInChat &&
                    spaces.some(
                      (s) =>
                        s.id === activeActionCommitment.space_id &&
                        (s.space_type === 'couple' || s.space_type === 'circle')
                    ) && (
                      <button
                        type="button"
                        onClick={() => {
                          const target = activeActionCommitment;
                          closeActionSheet();
                          onDiscussInChat(target);
                        }}
                        className="w-full p-3.5 rounded-2xl bg-[#E6F8F3] text-[#00BA88] font-bold text-xs flex items-center gap-2 active:scale-98 transition-transform"
                      >
                        <MessageCircle className="w-4 h-4 stroke-[2.2]" />
                        <span>Tag & Discuss in Space Chat</span>
                      </button>
                    )}

                  <button
                    onClick={() => handleDownloadCalendar(activeActionCommitment)}
                    className="w-full p-3.5 rounded-2xl bg-[#F9FAFB] text-[#111315] font-bold text-xs flex items-center justify-between hover:bg-[#F4F6F8] active:scale-98 transition-transform"
                  >
                    <div className="flex items-center gap-2">
                      <Download className="w-4 h-4 stroke-[2.2] text-[#00BA88]" />
                      <span>Add to Phone Calendar & Alarms</span>
                    </div>
                    <span className="text-[10px] font-mono bg-white px-2 py-0.5 rounded-md text-[#00BA88] border border-[#00BA88]/20">.ICS</span>
                  </button>

                  <button
                    onClick={() => handleShareWhatsApp(activeActionCommitment, true)}
                    className="w-full p-3.5 rounded-2xl bg-[#F9FAFB] text-[#111315] font-bold text-xs flex items-center gap-2 hover:bg-[#F4F6F8] active:scale-98 transition-transform"
                  >
                    <WhatsAppIcon className="w-4 h-4 text-[#25D366]" />
                    <span>
                      {getSpaceTypeForId(activeActionCommitment.space_id) === 'personal'
                        ? 'Send WhatsApp Reminder'
                        : `Send WhatsApp Reminder Nudge to ${activePartnerName || 'Partner'}`}
                    </span>
                  </button>

                  <button
                    onClick={() => handleShareWhatsApp(activeActionCommitment, false)}
                    className="w-full p-3.5 rounded-2xl bg-[#F9FAFB] text-[#111315] font-bold text-xs flex items-center gap-2 hover:bg-[#F4F6F8] active:scale-98 transition-transform"
                  >
                    <WhatsAppIcon className="w-4 h-4 text-[#25D366]" />
                    <span>
                      {getSpaceTypeForId(activeActionCommitment.space_id) === 'personal'
                        ? 'Share Plan on WhatsApp'
                        : `Send WhatsApp Invite to ${activePartnerName || 'Partner'}`}
                    </span>
                  </button>

                  <button
                    onClick={() => handleScheduleReminder(activeActionCommitment, activeActionCommitment.reminder || '1h')}
                    className="w-full p-3.5 rounded-2xl bg-[#F9FAFB] text-[#111315] font-bold text-xs flex items-center gap-2 hover:bg-[#F4F6F8] active:scale-98 transition-transform"
                  >
                    <Bell className="w-4 h-4 text-[#7E8695]" />
                    <span>Test In-App / Browser Notification</span>
                  </button>

                  <button
                    onClick={() => {
                      toggleCommitmentStatus(activeActionCommitment.id);
                      closeActionSheet();
                    }}
                    className="w-full p-3.5 rounded-2xl bg-[#F9FAFB] text-[#111315] font-bold text-xs flex items-center justify-between hover:bg-[#F4F6F8]"
                  >
                    <span>Status</span>
                    <span className="text-[#00BA88] uppercase text-[10px] font-mono">
                      {activeActionCommitment.status === 'locked' ? 'Locked In · Tap to soften' : 'Soft Plan · Tap to lock'}
                    </span>
                  </button>

                  <button
                    onClick={() => {
                      deleteCommitment(activeActionCommitment.id);
                      closeActionSheet();
                    }}
                    className="w-full p-3.5 rounded-2xl bg-[#FFF0F4] text-[#FF3B69] font-bold text-xs flex items-center gap-2 active:scale-98 transition-transform"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Remove Plan</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* CLASH ALERT SHEET */}
      {conflictWarning && (
        <div className="fixed inset-0 z-[80] bg-black/50 backdrop-blur-sm flex flex-col justify-end p-3 sm:p-4 pb-4 sm:pb-12 overflow-y-auto">
          <div className="relative bg-white rounded-[32px] p-5 sm:p-6 shadow-2xl max-w-md w-full mx-auto space-y-4 border border-black/[0.04] max-h-[85dvh] overflow-y-auto overscroll-contain my-auto sm:my-0">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[#FFF0F4] flex items-center justify-center text-[#FF3B69] shrink-0">
                <AlertCircle className="w-6 h-6 stroke-[2.5]" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#111315]">
                  {conflictWarning.isSoftConflict ? 'Time Overlap Across Spaces' : 'Time Conflict!'}
                </h3>
                <p className="text-xs text-[#7E8695]">
                  {conflictWarning.spaceName
                    ? `Clashes with a plan in ${conflictWarning.spaceName}`
                    : 'You already have plans around this time'}
                </p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#FFF0F4] text-xs leading-relaxed text-[#D32F2F] font-semibold">
              {conflictWarning.message}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setConflictWarning(null);
                  setPendingCommitment(null);
                  setPendingEdit(null);
                }}
                className="w-full py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98 shadow-md"
              >
                Change Time
              </button>
              <button
                type="button"
                onClick={handleForceCommitment}
                className="w-full py-3.5 rounded-full bg-[#F4F6F8] text-[#555A64] hover:text-[#111315] text-xs font-bold active:scale-98"
              >
                Book Anyway
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD COMMITMENT SHEET */}
      {showAddSheet && (
        <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm flex flex-col justify-end p-3 sm:p-4 pb-4 sm:pb-10 overflow-y-auto">
          <div className="absolute inset-0" onClick={() => setShowAddSheet(false)} />

          <div className="relative bg-white rounded-[32px] p-5 sm:p-6 max-w-md w-full mx-auto shadow-2xl space-y-4 max-h-[85dvh] overflow-y-auto overscroll-contain my-auto sm:my-0">
            <div className="w-12 h-1.5 rounded-full bg-[#EAECEF] mx-auto -mt-2 mb-2" />

            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#111315]">Add a Plan</h3>
              <button
                type="button"
                onClick={() => setShowAddSheet(false)}
                className="text-xs font-bold text-[#7E8695]"
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-3 pt-1">
              {activeSpaceId === 'all' && (
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Space</label>
                  <select
                    value={targetSpaceId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setTargetSpaceId(nextId);
                      if (!categoryManuallyPicked) {
                        const inferred = inferCategoryFromText(title);
                        setCategory(inferred || getDefaultCategoryForSpace(getSpaceTypeForId(nextId)));
                      }
                    }}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] focus:outline-none"
                    required
                  >
                    <option value="" disabled>Select a space...</option>
                    {spaces.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.space_type})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {(activeSpace?.space_type === 'couple' || spaces.find((s) => s.id === (activeSpaceId !== 'all' ? activeSpaceId : targetSpaceId))?.space_type === 'couple') && (
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1.5">
                    Couple Date Inspiration
                  </label>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                    {COUPLE_DATE_IDEAS.map((idea) => (
                      <button
                        key={idea.id}
                        type="button"
                        onClick={() => {
                          setTitle(idea.title);
                          setLocation(idea.location);
                          setCategory(idea.category);
                          setCategoryManuallyPicked(true);
                        }}
                        className="px-2.5 py-1 rounded-full bg-[#F4F6F8] hover:bg-[#EAECEF] text-[#111315] text-[11px] font-bold whitespace-nowrap active:scale-95 transition-all"
                      >
                        {idea.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Title</label>
                <input
                  type="text"
                  placeholder={
                    (activeSpace?.space_type === 'couple' ||
                      getSpaceTypeForId(activeSpaceId !== 'all' ? activeSpaceId : targetSpaceId) === 'couple')
                      ? 'e.g. Dinner date, Picnic, Movie night'
                      : 'e.g. Dentist appointment, Mama fua, Gym'
                  }
                  value={title}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    setTitle(nextTitle);
                    if (!categoryManuallyPicked) {
                      const inferred = inferCategoryFromText(nextTitle);
                      const effSpaceType =
                        getSpaceTypeForId(activeSpaceId !== 'all' ? activeSpaceId : targetSpaceId) ||
                        activeSpace?.space_type;
                      setCategory(inferred || getDefaultCategoryForSpace(effSpaceType));
                    }
                  }}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1.5">Category</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {PLAN_CATEGORY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setCategory(opt.value);
                        setCategoryManuallyPicked(true);
                      }}
                      className={`py-2 px-2.5 rounded-xl border text-[11px] font-bold transition-all text-center ${
                        category === opt.value
                          ? opt.activeButtonClass
                          : 'border-[#EAECEF] bg-[#F9FAFB] text-[#7E8695] hover:text-[#111315]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Start Time</label>
                    <input
                      type="datetime-local"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full bg-[#F4F6F8] rounded-2xl px-3.5 py-2.5 text-xs text-[#111315] focus:outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label
                      className={`block text-[11px] font-bold mb-1 ${
                        isAddTimeInvalid ? 'text-[#FF3B69]' : 'text-[#7E8695]'
                      }`}
                    >
                      End Time
                    </label>
                    <input
                      type="datetime-local"
                      value={endTime}
                      min={startTime || undefined}
                      onChange={(e) => setEndTime(e.target.value)}
                      aria-invalid={isAddTimeInvalid}
                      className={`w-full rounded-2xl px-3.5 py-2.5 text-xs focus:outline-none transition-all ${
                        isAddTimeInvalid
                          ? 'bg-[#FFF0F4] text-[#B91C1C] ring-2 ring-[#FF3B69] border border-[#FF3B69]/40'
                          : 'bg-[#F4F6F8] text-[#111315]'
                      }`}
                      required
                    />
                  </div>
                </div>

                {isAddTimeInvalid && (
                  <div className="p-2.5 rounded-2xl bg-[#FFF0F4] border border-[#FF3B69]/30 text-[#D32F2F] text-[11px] font-bold flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <AlertCircle className="w-3.5 h-3.5 text-[#FF3B69] shrink-0" />
                      <span>End time must be after start time.</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEndTime(addHoursToLocalDateTimeInput(startTime, 2))}
                      className="px-2.5 py-1 rounded-full bg-white text-[#111315] text-[10px] font-extrabold border border-black/[0.06] shrink-0 active:scale-95"
                    >
                      Set +2h
                    </button>
                  </div>
                )}

                {!isAddTimeInvalid && liveAddClash.hasConflict && (
                  <div className="p-2.5 rounded-2xl bg-[#FFF0F4] border border-[#FF3B69]/30 text-[#D32F2F] text-[11px] font-bold flex items-start gap-2 leading-snug">
                    <AlertCircle className="w-3.5 h-3.5 text-[#FF3B69] shrink-0 mt-0.5" />
                    <span>{liveAddClash.message}</span>
                  </div>
                )}

                {!isAddTimeInvalid && parsedAddEnd && parsedAddEnd.getTime() <= nowMs && (
                  <div className="p-2.5 rounded-2xl bg-[#FFF8E7] border border-[#FDE68A] text-[#92400E] text-[11px] font-bold flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                    <span>Heads up: This date and time is already in the past.</span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Location</label>
                <input
                  type="text"
                  placeholder={
                    (activeSpace?.space_type === 'couple' ||
                      getSpaceTypeForId(activeSpaceId !== 'all' ? activeSpaceId : targetSpaceId) === 'couple')
                      ? 'e.g. Serene Gardens, Cinema'
                      : 'e.g. Afya Center, Home, Office'
                  }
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

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1 flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <Bell className="w-3 h-3 text-[#00BA88]" />
                    <span>Reminder & Alarm</span>
                  </span>
                  <span className="text-[10px] text-[#A3AAB8] font-normal">Native calendar & in-app</span>
                </label>
                <div className="grid grid-cols-5 gap-1">
                  {(['none', '15m', '1h', '2h', '1d'] as ReminderOption[]).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setReminder(opt)}
                      className={`py-2 rounded-xl border text-[11px] font-bold transition-all text-center ${
                        reminder === opt
                          ? 'border-[#00BA88] bg-[#00BA88]/10 text-[#00BA88]'
                          : 'border-[#EAECEF] bg-[#F9FAFB] text-[#7E8695]'
                      }`}
                    >
                      {opt === 'none' ? 'None' : opt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Optional Attach Quick List to this Plan */}
              {(() => {
                const formSpaceId = activeSpaceId !== 'all' ? activeSpaceId : targetSpaceId;
                if (!formSpaceId || !canShowQuickListFor(formSpaceId)) return null;
                const existingLists = listQuickListNames(quickShoppingItems, formSpaceId);
                return (
                  <div className="bg-[#F9FAFB] rounded-2xl p-3 space-y-2.5 border border-black/[0.03]">
                    <span className="text-[11px] font-extrabold text-[#111315] flex items-center gap-1.5">
                      <ShoppingCart className="w-3.5 h-3.5 text-[#3563E9]" />
                      <span>Attach a Quick List (optional)</span>
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { id: 'none' as const, label: 'None' },
                        { id: 'create' as const, label: 'New List' },
                        { id: 'existing' as const, label: 'Link Existing' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setListAttachMode(opt.id)}
                          disabled={opt.id === 'existing' && existingLists.length === 0}
                          className={`py-2 px-2 rounded-xl text-[11px] font-bold transition-all disabled:opacity-40 ${
                            listAttachMode === opt.id
                              ? 'bg-[#181A1D] text-white shadow-xs'
                              : 'bg-white text-[#555A64] border border-black/[0.04]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    {listAttachMode === 'create' && (
                      <p className="text-[10px] text-[#7E8695] px-0.5">
                        Creates a Quick List named after this plan
                        {cleanQuickListName(title) ? ` ("${cleanQuickListName(title)}")` : ''} for things to buy or bring.
                      </p>
                    )}
                    {listAttachMode === 'existing' && (
                      <select
                        value={attachExistingListName}
                        onChange={(e) => setAttachExistingListName(e.target.value)}
                        className="w-full bg-white border border-black/[0.05] rounded-xl px-3.5 py-2.5 text-xs text-[#111315] focus:outline-none"
                      >
                        <option value="">Choose a Quick List...</option>
                        {existingLists.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                );
              })()}

              {/* Optional Attach Budget to this Plan */}
              {canShowBudgetFor(activeSpaceId !== 'all' ? activeSpaceId : targetSpaceId) && (
              <div className="bg-[#F9FAFB] rounded-2xl p-3 space-y-2.5 border border-black/[0.03]">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold text-[#111315] flex items-center gap-1.5">
                    <Calculator className="w-3.5 h-3.5 text-[#00BA88]" />
                    <span>Attach a Budget (optional)</span>
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'none' as const, label: 'None' },
                    { id: 'create' as const, label: 'New Budget' },
                    { id: 'existing' as const, label: 'Link Existing' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBudgetAttachMode(opt.id)}
                      className={`py-2 px-2 rounded-xl text-[11px] font-bold transition-all ${
                        budgetAttachMode === opt.id
                          ? 'bg-[#181A1D] text-white shadow-xs'
                          : 'bg-white text-[#555A64] border border-black/[0.04]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {budgetAttachMode === 'create' && (
                  <div>
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="any"
                      value={attachBudgetLimit}
                      onChange={(e) => setAttachBudgetLimit(e.target.value)}
                      placeholder={`Spending limit in ${getCurrencyPref()} (optional)`}
                      className="w-full bg-white border border-black/[0.05] rounded-xl px-3.5 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                    />
                    <p className="text-[10px] text-[#7E8695] mt-1 px-0.5">
                      Creates a budget tied to this plan so you can add itemized costs right away.
                    </p>
                  </div>
                )}

                {budgetAttachMode === 'existing' && (
                  <select
                    value={attachExistingBudgetId}
                    onChange={(e) => setAttachExistingBudgetId(e.target.value)}
                    className="w-full bg-white border border-black/[0.05] rounded-xl px-3.5 py-2.5 text-xs text-[#111315] focus:outline-none"
                  >
                    <option value="">Choose an existing budget...</option>
                    {budgetPlans
                      .filter(
                        (b) =>
                          activeSpaceId === 'all' ||
                          b.space_id === (activeSpaceId !== 'all' ? activeSpaceId : targetSpaceId)
                      )
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.title}
                        </option>
                      ))}
                  </select>
                )}
              </div>
              )}

              <button
                type="submit"
                disabled={isAddTimeInvalid}
                className="w-full py-4 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98 transition-transform mt-3 shadow-lg disabled:opacity-45 disabled:pointer-events-none"
              >
                Save Plan
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
