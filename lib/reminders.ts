import { Linking, Share } from 'react-native';
import { formatINR } from './money';

export interface ReminderUnpaidVisit {
  visitDate: string;
  disease: string;
  pending: number;
}

export interface BuildReminderParams {
  ownerName: string;
  totalPending: number;
  unpaidVisits?: ReminderUnpaidVisit[];
}

/**
 * Formats a clear, polite pending dues reminder message in integer rupees.
 */
export function buildDueReminderMessage({
  ownerName,
  totalPending,
  unpaidVisits = [],
}: BuildReminderParams): string {
  const lines: string[] = [
    `Namaste ${ownerName},`,
    `Pending veterinary visit dues: ${formatINR(totalPending)}`,
  ];

  const activeUnpaid = unpaidVisits.filter((visit) => visit.pending > 0);
  if (activeUnpaid.length > 0) {
    lines.push('');
    for (const visit of activeUnpaid.slice(0, 6)) {
      lines.push(`• ${visit.visitDate} (${visit.disease}): ${formatINR(visit.pending)}`);
    }
    if (activeUnpaid.length > 6) {
      lines.push(`• ...and ${activeUnpaid.length - 6} more visit(s)`);
    }
  }

  lines.push('', 'Please settle when convenient. Thank you!');
  return lines.join('\n');
}

/**
 * Opens WhatsApp pre-filled with the reminder message for an Indian 10-digit mobile number,
 * falling back cleanly to the native Android/iOS Share sheet if WhatsApp is unavailable.
 */
export async function sendDueReminder(
  mobile: string,
  params: BuildReminderParams
): Promise<'whatsapp' | 'share' | 'failed'> {
  const message = buildDueReminderMessage(params);
  const digits = mobile.replace(/\D/g, '');
  const phoneWithCountry = digits.length === 10 ? `91${digits}` : digits;

  if (phoneWithCountry) {
    const whatsappUrl = `https://wa.me/${phoneWithCountry}?text=${encodeURIComponent(message)}`;
    try {
      await Linking.openURL(whatsappUrl);
      return 'whatsapp';
    } catch {
      // Fall through to native share sheet if WhatsApp/browser fails.
    }
  }

  try {
    await Share.share({ message });
    return 'share';
  } catch {
    return 'failed';
  }
}
