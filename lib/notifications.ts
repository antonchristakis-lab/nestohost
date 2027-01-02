import { ALERT_STRINGS } from '@/lib/alertStrings';
import { getGuestRequestCategoryLabel } from '@/lib/guestRequestTypes';
import { INTL_LOCALE_MAP, normalizeLocale, type Locale } from '@/lib/i18n';
import {
  normalizeNotificationChannel,
  normalizeWhatsappPhone,
  type NotificationChannel,
} from '@/lib/notificationTypes';
import { sendTelegramAlert, type TelegramAlertPayload } from '@/lib/telegram';

const WHATSAPP_TIMEOUT_MS = 8000;
const META_GRAPH_API_VERSION = 'v21.0';

export type HotelierAlertPayload = TelegramAlertPayload;

export interface HotelNotificationConfig {
  id?: string;
  name?: string;
  defaultLanguage?: string | null;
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

function formatTimestamp(value: Date | string | undefined, locale: Locale): string {
  const date = value instanceof Date ? value : value ? new Date(value) : new Date();
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;

  try {
    return new Intl.DateTimeFormat(INTL_LOCALE_MAP[locale], {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'Europe/Athens',
    }).format(safeDate);
  } catch {
    return safeDate.toISOString();
  }
}

export function formatWhatsAppAlertMessage(
  payload: HotelierAlertPayload,
  localeOverride?: Locale | string | null
): string {
  const locale = normalizeLocale(localeOverride ?? payload.locale, 'en');
  const s = ALERT_STRINGS[locale];
  const title = payload.title?.trim() || s.defaultTitle;
  const lines: string[] = [
    `🚨 *${title}*`,
    `🏨 *${s.hotel}:* ${payload.hotelName}`,
  ];

  const unit = payload.unit?.trim();
  if (unit) {
    lines.push(`🚪 *${s.room}:* ${unit}`);
  }

  const categoryLabel = getGuestRequestCategoryLabel(payload.category, locale);
  if (categoryLabel) {
    lines.push(`🏷 *${s.category}:* ${categoryLabel}`);
  }

  lines.push(`📝 *${s.description}:* ${payload.message.trim()}`);

  const id = payload.id?.trim();
  if (id) {
    lines.push(`🆔 *${s.code}:* ${id}`);
  }

  lines.push(`🕒 *${s.time}:* ${formatTimestamp(payload.createdAt, locale)}`);

  return lines.join('\n');
}

function sanitizeTemplateParam(value: string): string {
  return value
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Στέλνει ειδοποίηση μέσω του επίσημου Meta WhatsApp Cloud API.
 * Αν λείπουν τα WHATSAPP_ACCESS_TOKEN / WHATSAPP_PHONE_NUMBER_ID ή το τηλέφωνο,
 * κάνει απλώς log χωρίς να κρασάρει.
 */
export async function sendWhatsAppAlert(
  phone: string | null | undefined,
  payload: HotelierAlertPayload
): Promise<boolean> {
  try {
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();

    if (!accessToken || !phoneNumberId) {
      console.warn(
        'WhatsApp alert skipped: WHATSAPP_ACCESS_TOKEN or WHATSAPP_PHONE_NUMBER_ID is not configured.'
      );
      return false;
    }

    const toNormalized = typeof phone === 'string' ? normalizeWhatsappPhone(phone) : '';
    const toDigits = toNormalized.replace(/^\+/, '');
    if (!toDigits) {
      console.warn('WhatsApp alert skipped: whatsappPhone is not configured for this hotel.');
      return false;
    }

    const configuredTemplate = process.env.WHATSAPP_TEMPLATE_NAME?.trim();
    const isHelloWorld = !configuredTemplate || configuredTemplate === 'hello_world';
    const templateLang = process.env.WHATSAPP_TEMPLATE_LANG?.trim() || 'el';

    const template = isHelloWorld
      ? {
          name: 'hello_world',
          language: { code: 'en_US' },
        }
      : {
          name: configuredTemplate,
          language: { code: templateLang },
          components: [
            {
              type: 'body',
              parameters: [
                {
                  type: 'text',
                  text: sanitizeTemplateParam(payload.hotelName) || '-',
                },
                {
                  type: 'text',
                  text: sanitizeTemplateParam(payload.message) || '-',
                },
              ],
            },
          ],
        };

    const url = `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(phoneNumberId)}/messages`;
    const body = {
      messaging_product: 'whatsapp',
      to: toDigits,
      type: 'template',
      template,
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), WHATSAPP_TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        console.error(
          `Meta WhatsApp Cloud API error (HTTP ${response.status}):`,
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
  const hotelLocale = normalizeLocale(payload.locale ?? hotel.defaultLanguage, 'en');
  const s = ALERT_STRINGS[hotelLocale];
  const localizedPayload: HotelierAlertPayload = { ...payload, locale: hotelLocale };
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
          const ok = await sendTelegramAlert(localizedPayload, hotel.telegramChatId, hotelLocale);
          result.telegram.ok = ok;
          if (!ok) {
            result.telegram.reason = !process.env.TELEGRAM_BOT_TOKEN?.trim()
              ? s.errMissingTelegramToken
              : !(hotel.telegramChatId?.trim() || process.env.TELEGRAM_CHAT_ID?.trim())
              ? s.errMissingTelegramChatId
              : s.errTelegramFailed;
          }
        } catch (error) {
          console.error('Telegram dispatch error in sendHotelierAlert:', error);
          result.telegram.ok = false;
          result.telegram.reason = s.errTelegramFailed;
        }
      })()
    );
  }

  if (shouldSendWhatsApp) {
    result.whatsapp.attempted = true;
    tasks.push(
      (async () => {
        try {
          const ok = await sendWhatsAppAlert(hotel.whatsappPhone, localizedPayload);
          result.whatsapp.ok = ok;
          if (!ok) {
            const hasMetaEnv =
              Boolean(process.env.WHATSAPP_ACCESS_TOKEN?.trim()) &&
              Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID?.trim());
            result.whatsapp.reason = !hasMetaEnv
              ? s.errMissingMetaEnv
              : !hotel.whatsappPhone?.trim()
              ? s.errMissingWhatsappPhone
              : s.errMetaFailed;
          }
        } catch (error) {
          console.error('WhatsApp dispatch error in sendHotelierAlert:', error);
          result.whatsapp.ok = false;
          result.whatsapp.reason = s.errMetaFailed;
        }
      })()
    );
  }

  await Promise.all(tasks);
  result.anySent = result.telegram.ok || result.whatsapp.ok;
  return result;
}
