import {
  GUEST_REQUEST_CATEGORY_LABELS,
  type GuestRequestCategory,
} from '@/lib/guestRequestTypes';
import {
  normalizeNotificationChannel,
  normalizeWhatsappPhone,
  type NotificationChannel,
} from '@/lib/notificationTypes';
import { sendTelegramAlert, type TelegramAlertPayload } from '@/lib/telegram';

const TWILIO_TIMEOUT_MS = 8000;

export type HotelierAlertPayload = TelegramAlertPayload;

export interface HotelNotificationConfig {
  id?: string;
  name?: string;
  notificationChannel?: string | null;
  telegramChatId?: string | null;
  whatsappPhone?: string | null;
}

export interface ChannelDeliveryResult {
  attempted: boolean;
  ok: boolean;
  reason?: string;
}

export interface NotificationDispatchResult {
  channel: NotificationChannel;
  anySent: boolean;
  telegram: ChannelDeliveryResult;
  whatsapp: ChannelDeliveryResult;
}

function formatTimestamp(value?: Date | string): string {
  const date = value instanceof Date ? value : value ? new Date(value) : new Date();
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;

  try {
    return new Intl.DateTimeFormat('el-GR', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'Europe/Athens',
    }).format(safeDate);
  } catch {
    return safeDate.toISOString();
  }
}

function formatCategoryLabel(category?: string | null): string | null {
  if (!category || !category.trim()) return null;
  const upper = category.trim().toUpperCase();
  return GUEST_REQUEST_CATEGORY_LABELS[upper as GuestRequestCategory] ?? category.trim();
}

export function formatWhatsAppAlertMessage(payload: HotelierAlertPayload): string {
  const title = payload.title?.trim() || 'Νέο Αίτημα Πελάτη';
  const lines: string[] = [
    `🚨 *${title}*`,
    `🏨 *Ξενοδοχείο:* ${payload.hotelName}`,
  ];

  const unit = payload.unit?.trim();
  if (unit) {
    lines.push(`🚪 *Δωμάτιο:* ${unit}`);
  }

  const categoryLabel = formatCategoryLabel(payload.category);
  if (categoryLabel) {
    lines.push(`🏷 *Κατηγορία:* ${categoryLabel}`);
  }

  lines.push(`📝 *Περιγραφή:* ${payload.message.trim()}`);

  const id = payload.id?.trim();
  if (id) {
    lines.push(`🆔 *Κωδικός:* ${id}`);
  }

  lines.push(`🕒 *Ώρα:* ${formatTimestamp(payload.createdAt)}`);

  return lines.join('\n');
}

function toTwilioWhatsAppAddress(rawPhone: string): string {
  return `whatsapp:${normalizeWhatsappPhone(rawPhone)}`;
}

/**
 * Στέλνει ειδοποίηση μέσω Twilio WhatsApp REST API.
 * Αν λείπουν τα Twilio env vars ή το τηλέφωνο, κάνει απλώς log χωρίς να κρασάρει.
 */
export async function sendWhatsAppAlert(
  phone: string | null | undefined,
  payload: HotelierAlertPayload
): Promise<boolean> {
  try {
    const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
    const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
    const fromRaw = process.env.TWILIO_WHATSAPP_FROM?.trim();

    if (!accountSid || !authToken || !fromRaw) {
      console.warn(
        'WhatsApp alert skipped: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, or TWILIO_WHATSAPP_FROM is not configured.'
      );
      return false;
    }

    const toRaw = typeof phone === 'string' ? normalizeWhatsappPhone(phone) : '';
    if (!toRaw) {
      console.warn('WhatsApp alert skipped: whatsappPhone is not configured for this hotel.');
      return false;
    }

    const fromAddress = fromRaw.toLowerCase().startsWith('whatsapp:')
      ? fromRaw
      : toTwilioWhatsAppAddress(fromRaw);
    const toAddress = toTwilioWhatsAppAddress(toRaw);

    const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`;
    const body = new URLSearchParams({
      From: fromAddress,
      To: toAddress,
      Body: formatWhatsAppAlertMessage(payload),
    });

    const authHeader = Buffer.from(`${accountSid}:${authToken}`).toString('base64');

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TWILIO_TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        console.error(
          `Twilio WhatsApp API error (HTTP ${response.status}):`,
          errorText || response.statusText
        );
        return false;
      }

      return true;
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    console.error('Failed to send WhatsApp alert:', error);
    return false;
  }
}

/**
 * Κεντρική συνάρτηση αποστολής ειδοποιήσεων ξενοδόχου ανάλογα με το `hotel.notificationChannel`
 * (`TELEGRAM`, `WHATSAPP`, `BOTH`, `NONE`). Δεν πετάει ποτέ εξαίρεση.
 */
export async function sendHotelierAlert(
  hotel: HotelNotificationConfig,
  payload: HotelierAlertPayload
): Promise<NotificationDispatchResult> {
  const channel = normalizeNotificationChannel(hotel.notificationChannel);
  const shouldSendTelegram = channel === 'TELEGRAM' || channel === 'BOTH';
  const shouldSendWhatsApp = channel === 'WHATSAPP' || channel === 'BOTH';

  const result: NotificationDispatchResult = {
    channel,
    anySent: false,
    telegram: { attempted: false, ok: false },
    whatsapp: { attempted: false, ok: false },
  };

  if (channel === 'NONE') {
    return result;
  }

  const tasks: Promise<void>[] = [];

  if (shouldSendTelegram) {
    result.telegram.attempted = true;
    tasks.push(
      (async () => {
        try {
          const ok = await sendTelegramAlert(payload, hotel.telegramChatId);
          result.telegram.ok = ok;
          if (!ok) {
            result.telegram.reason = !process.env.TELEGRAM_BOT_TOKEN?.trim()
              ? 'Λείπει το TELEGRAM_BOT_TOKEN στο server.'
              : !(hotel.telegramChatId?.trim() || process.env.TELEGRAM_CHAT_ID?.trim())
              ? 'Δεν έχει οριστεί Telegram Chat ID.'
              : 'Η αποστολή μέσω Telegram απέτυχε.';
          }
        } catch (error) {
          console.error('Telegram dispatch error in sendHotelierAlert:', error);
          result.telegram.ok = false;
          result.telegram.reason = 'Σφάλμα αποστολής Telegram.';
        }
      })()
    );
  }

  if (shouldSendWhatsApp) {
    result.whatsapp.attempted = true;
    tasks.push(
      (async () => {
        try {
          const ok = await sendWhatsAppAlert(hotel.whatsappPhone, payload);
          result.whatsapp.ok = ok;
          if (!ok) {
            const hasTwilioEnv =
              Boolean(process.env.TWILIO_ACCOUNT_SID?.trim()) &&
              Boolean(process.env.TWILIO_AUTH_TOKEN?.trim()) &&
              Boolean(process.env.TWILIO_WHATSAPP_FROM?.trim());
            result.whatsapp.reason = !hasTwilioEnv
              ? 'Λείπουν τα Twilio WhatsApp keys στο server.'
              : !hotel.whatsappPhone?.trim()
              ? 'Δεν έχει οριστεί WhatsApp τηλέφωνο.'
              : 'Η αποστολή μέσω WhatsApp (Twilio) απέτυχε.';
          }
        } catch (error) {
          console.error('WhatsApp dispatch error in sendHotelierAlert:', error);
          result.whatsapp.ok = false;
          result.whatsapp.reason = 'Σφάλμα αποστολής WhatsApp.';
        }
      })()
    );
  }

  await Promise.all(tasks);
  result.anySent = result.telegram.ok || result.whatsapp.ok;
  return result;
}
