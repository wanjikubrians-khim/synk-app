import { Commitment, RestockItem } from '@/types';

/**
 * Builds a WhatsApp deep link URL to share or remind a partner/group
 */
export function createWhatsAppShareUrl(text: string, phone?: string): string {
  const encodedText = encodeURIComponent(text);
  if (phone) {
    const cleanPhone = phone.replace(/[^0-9]/g, '');
    return `https://wa.me/${cleanPhone}?text=${encodedText}`;
  }
  return `https://api.whatsapp.com/send?text=${encodedText}`;
}

export function formatCommitmentWhatsAppMessage(
  commitment: Commitment,
  partnerName?: string,
  isReminder: boolean = false
): string {
  const startDate = new Date(commitment.start_time);
  const dateStr = startDate.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
  const timeStr = startDate.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const greeting = partnerName ? `Hey ${partnerName}!` : 'Hey!';

  if (isReminder) {
    return (
      `${greeting} Gentle reminder about our plan:\n\n` +
      `*${commitment.title}*\n` +
      `When: ${dateStr} at ${timeStr}\n` +
      (commitment.location ? `Where: ${commitment.location}\n` : '') +
      (commitment.notes ? `Notes: ${commitment.notes}\n` : '') +
      `\nLocked in so we do not double-book! See you there.`
    );
  }

  return (
    `${greeting} Locked in a new date on our calendar:\n\n` +
    `*${commitment.title}*\n` +
    `When: ${dateStr} at ${timeStr}\n` +
    (commitment.location ? `Where: ${commitment.location}\n` : '') +
    (commitment.notes ? `Notes: ${commitment.notes}\n` : '') +
    `\nLocked in so neither of us double-books. Put it on your radar!`
  );
}

export function formatRestockWhatsAppMessage(
  items: RestockItem[],
  spaceName: string = 'Our Home'
): string {
  const neededItems = items.filter((i) => i.is_low && !i.is_completed);

  if (neededItems.length === 0) {
    return `Hey! Checked the restock list for ${spaceName} and pantry is currently fully stocked.`;
  }

  const listText = neededItems
    .map((item) => `- ${item.name} (${item.category}${item.quantity ? ` · ${item.quantity}` : ''})`)
    .join('\n');

  return (
    `Hey! Here is what we need from the supermarket for ${spaceName}:\n\n` +
    `${listText}\n\n` +
    `Can you grab these if you are passing by the store?`
  );
}
