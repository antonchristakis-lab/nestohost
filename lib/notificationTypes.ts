export const NOTIFICATION_CHANNELS = [
  'TELEGRAM',
  'WHATSAPP',
  'BOTH',
  'NONE',
] as const;

export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export const NOTIFICATION_CHANNEL_LABELS: Record<NotificationChannel, string> = {
  TELEGRAM: 'Telegram',
  WHATSAPP: 'WhatsApp',
  BOTH: 'Και τα δύο',
  NONE: 'Καμία ειδοποίηση',
};

const E164_PHONE_RE = /^\+[1-9]\d{6,14}$/;

export function isNotificationChannel(value: unknown): value is NotificationChannel {
  return (
    typeof value === 'string' &&
    (NOTIFICATION_CHANNELS as readonly string[]).includes(value.trim().toUpperCase())
  );
}

export function normalizeNotificationChannel(value: unknown): NotificationChannel {
  if (typeof value === 'string') {
    const upper = value.trim().toUpperCase();
    if ((NOTIFICATION_CHANNELS as readonly string[]).includes(upper)) {
      return upper as NotificationChannel;
    }
  }
  return 'TELEGRAM';
}

/**
 * Καθαρίζει κενά/παύλες/παρενθέσεις και αφαιρεί τυχόν πρόθεμα `whatsapp:`.
 */
export function normalizeWhatsappPhone(value: string): string {
  const withoutPrefix = value.trim().replace(/^whatsapp:/i, '').trim();
  const compact = withoutPrefix.replace(/[\s\-()]/g, '');
  if (!compact) return '';
  if (compact.startsWith('00')) {
    return `+${compact.slice(2)}`;
  }
  return compact;
}

/**
 * Ελέγχει διεθνή μορφή E.164 (π.χ. `+306912345678`).
 */
export function isValidWhatsappPhone(value: string): boolean {
  const normalized = normalizeWhatsappPhone(value);
  return E164_PHONE_RE.test(normalized);
}
