import { ALERT_STRINGS } from '@/lib/alertStrings';
import { getGuestRequestCategoryLabel } from '@/lib/guestRequestTypes';
import { INTL_LOCALE_MAP, normalizeLocale, type Locale } from '@/lib/i18n';

const TELEGRAM_TIMEOUT_MS = 5000;

export interface TelegramAlertPayload {
  id?: string;
  title?: string;
  hotelName: string;
  unit?: string | null;
  category?: string | null;
  message: string;
  createdAt?: Date | string;
  locale?: Locale | string | null;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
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

export function formatTelegramAlertMessage(
  request: TelegramAlertPayload,
  localeOverride?: Locale | string | null
): string {
  const locale = normalizeLocale(localeOverride ?? request.locale, 'en');
  const s = ALERT_STRINGS[locale];
  const title = request.title?.trim() || s.defaultTitle;
  const lines: string[] = [
    `🚨 <b>${escapeHtml(title)}</b>`,
    `🏨 <b>${escapeHtml(s.hotel)}:</b> ${escapeHtml(request.hotelName)}`,
  ];

  const unit = request.unit?.trim();
  if (unit) {
    lines.push(`🚪 <b>${escapeHtml(s.room)}:</b> ${escapeHtml(unit)}`);
  }

  const categoryLabel = getGuestRequestCategoryLabel(request.category, locale);
  if (categoryLabel) {
    lines.push(`🏷 <b>${escapeHtml(s.category)}:</b> ${escapeHtml(categoryLabel)}`);
  }

  lines.push(`📝 <b>${escapeHtml(s.description)}:</b> ${escapeHtml(request.message.trim())}`);

  const id = request.id?.trim();
  if (id) {
    lines.push(`🆔 <b>${escapeHtml(s.code)}:</b> <code>${escapeHtml(id)}</code>`);
  }

  lines.push(`🕒 <b>${escapeHtml(s.time)}:</b> ${escapeHtml(formatTimestamp(request.createdAt, locale))}`);

  return lines.join('\n');
}

/**
 * Στέλνει ειδοποίηση μέσω του Telegram Bot API (`parse_mode: 'HTML'`).
 * Δεν πετάει εξαίρεση σε αποτυχία ώστε να μην επηρεάζεται η ροή προς τον πελάτη.
 */
export async function sendTelegramAlert(
  request: TelegramAlertPayload,
  chatIdOverride?: string | null,
  localeOverride?: Locale | string | null
): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = chatIdOverride?.trim() || process.env.TELEGRAM_CHAT_ID?.trim();

  if (!token || !chatId) {
    console.warn(
      'Telegram alert skipped: TELEGRAM_BOT_TOKEN or chat ID (hotel/env TELEGRAM_CHAT_ID) is not configured.'
    );
    return false;
  }

  const url = `https://api.telegram.org/bot${token}/sendMessage`;
  const text = formatTelegramAlertMessage(request, localeOverride);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TELEGRAM_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      console.error(
        `Telegram API error (HTTP ${response.status}):`,
        errorText || response.statusText
      );
      return false;
    }

    return true;
  } catch (error) {
    console.error('Failed to send Telegram alert:', error);
    return false;
  } finally {
    clearTimeout(timeout);
  }
}
