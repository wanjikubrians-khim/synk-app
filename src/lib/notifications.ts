import { Commitment, ReminderOption } from '@/types';

export async function requestNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }

  if (Notification.permission === 'granted') {
    return true;
  }

  if (Notification.permission !== 'denied') {
    const permission = await Notification.requestPermission();
    return permission === 'granted';
  }

  return false;
}

export function sendLocalNotification(title: string, options?: NotificationOptions): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }

  if (Notification.permission === 'granted') {
    new Notification(title, {
      icon: '/favicon.ico',
      badge: '/favicon.ico',
      ...options,
    });
    return true;
  }

  return false;
}

export function getReminderMinutes(option?: ReminderOption): number {
  switch (option) {
    case '15m': return 15;
    case '30m': return 30;
    case '1h': return 60;
    case '2h': return 120;
    case '1d': return 1440;
    case 'at_time': return 0;
    default: return 60;
  }
}

export function getReminderLabel(option?: ReminderOption): string {
  switch (option) {
    case 'at_time': return 'At start';
    case '15m': return '15m before';
    case '30m': return '30m before';
    case '1h': return '1h before';
    case '2h': return '2h before';
    case '1d': return '1d before';
    default: return 'No reminder';
  }
}

/**
 * Generates an .ics calendar file containing VALARM for iPhone (Apple Calendar) & Android (Google Calendar)
 * Tapping this prompts the phone to add the event with the reminder alarm directly into their native calendar!
 */
export function downloadIcsWithAlarm(commitment: Commitment, reminderOption: ReminderOption = '1h') {
  if (typeof window === 'undefined') return;

  const reminderMinutes = getReminderMinutes(reminderOption);
  const startDate = new Date(commitment.start_time);
  const endDate = new Date(commitment.end_time);

  const formatIcsDate = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const startFormatted = formatIcsDate(startDate);
  const endFormatted = formatIcsDate(endDate);
  const nowFormatted = formatIcsDate(new Date());

  const alarmTrigger = reminderMinutes === 0 ? '-PT0M' : `-PT${reminderMinutes}M`;

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Synk//Date Commitment Hub//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:synk-${commitment.id}-${Date.now()}@synk.life`,
    `DTSTAMP:${nowFormatted}`,
    `DTSTART:${startFormatted}`,
    `DTEND:${endFormatted}`,
    `SUMMARY:${commitment.title.replace(/[,;]/g, ' ')}`,
    commitment.location ? `LOCATION:${commitment.location.replace(/[,;]/g, ' ')}` : '',
    commitment.notes ? `DESCRIPTION:${commitment.notes.replace(/[\n\r]/g, ' ')}` : '',
    'STATUS:CONFIRMED',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:Reminder: ${commitment.title.replace(/[,;]/g, ' ')}`,
    `TRIGGER:${alarmTrigger}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean).join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const slug = commitment.title.toLowerCase().replace(/[^a-z0-9]/g, '-') || 'synk-date';
  link.setAttribute('download', `${slug}.ics`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function scheduleBrowserReminder(commitment: Commitment, reminderOption: ReminderOption = '1h'): boolean {
  if (typeof window === 'undefined') return false;

  const reminderMinutes = getReminderMinutes(reminderOption);
  const startTimeMs = new Date(commitment.start_time).getTime();
  const alertTimeMs = startTimeMs - reminderMinutes * 60 * 1000;
  const nowMs = Date.now();

  const delayMs = alertTimeMs - nowMs;

  if (delayMs > 0 && delayMs < 2147483647) {
    setTimeout(() => {
      sendLocalNotification(`Reminder: ${commitment.title}`, {
        body: `Starts ${reminderMinutes === 0 ? 'now' : `in ${getReminderLabel(reminderOption)}`}${commitment.location ? ` at ${commitment.location}` : ''}.`,
      });
    }, delayMs);
  }
  return true;
}
