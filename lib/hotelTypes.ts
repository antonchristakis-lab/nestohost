import type { Locale } from '@/lib/i18n';

export const DEFAULT_PRIMARY_COLOR = '#2563eb';
export const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export interface HotelTranslationFields {
  description?: string;
  amenities?: string[];
  cancellationPolicy?: string;
}

export type HotelTranslationsMap = Partial<Record<Locale, HotelTranslationFields>>;

export interface RoomTypeTranslationFields {
  name?: string;
  description?: string;
}

export type RoomTypeTranslationsMap = Partial<Record<Locale, RoomTypeTranslationFields>>;

export interface HotelRoomTypeDTO {
  id: string;
  name: string;
  description: string;
  maxGuests: number;
  totalRooms: number;
  basePricePerNight: number;
  currency: string;
  translations?: RoomTypeTranslationsMap | null;
}

export interface HotelDTO {
  id: string;
  name: string;
  slug: string;
  description: string;
  address: string;
  phone: string;
  email: string;
  checkinTime: string;
  checkoutTime: string;
  amenities: string[];
  cancellationPolicy: string;
  bookingUrl: string | null;
  defaultLanguage?: Locale;
  primaryColor?: string;
  translations?: HotelTranslationsMap | null;
  isActive: boolean;
  totalRooms: number;
  minPricePerNight: number | null;
  currency: string;
  roomTypes: HotelRoomTypeDTO[];
}

export function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR_RE.test(value.trim());
}

export function normalizeHexColor(
  value: unknown,
  fallback: string = DEFAULT_PRIMARY_COLOR
): string {
  if (!isValidHexColor(value)) {
    return fallback;
  }
  const trimmed = value.trim().toLowerCase();
  if (trimmed.length === 4) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }
  return trimmed;
}

/**
 * Επιστρέφει `#0b0b0f` για πολύ ανοιχτά χρώματα ή `#ffffff` για σκούρα,
 * ώστε το κείμενο πάνω σε white-label κουμπιά/bubbles να έχει καλή αναγνωσιμότητα.
 */
export function getContrastTextColor(hexColor: string): '#0b0b0f' | '#ffffff' {
  const normalized = normalizeHexColor(hexColor);
  const r = parseInt(normalized.slice(1, 3), 16);
  const g = parseInt(normalized.slice(3, 5), 16);
  const b = parseInt(normalized.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.65 ? '#0b0b0f' : '#ffffff';
}

function asObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function resolveRoomTypeFields(
  room: {
    name: string;
    description: string;
    translations?: unknown;
  },
  locale: Locale
): { name: string; description: string } {
  const map = asObject(room.translations);
  const entry = map ? asObject(map[locale]) : null;
  const translatedName =
    entry && typeof entry.name === 'string' && entry.name.trim()
      ? entry.name.trim()
      : room.name;
  const translatedDescription =
    entry && typeof entry.description === 'string' && entry.description.trim()
      ? entry.description.trim()
      : room.description;

  return {
    name: translatedName,
    description: translatedDescription,
  };
}

export function resolveHotelFields(
  hotel: {
    description: string;
    amenities: string[];
    cancellationPolicy: string;
    translations?: unknown;
  },
  locale: Locale
): { description: string; amenities: string[]; cancellationPolicy: string } {
  const map = asObject(hotel.translations);
  const entry = map ? asObject(map[locale]) : null;
  const description =
    entry && typeof entry.description === 'string' && entry.description.trim()
      ? entry.description.trim()
      : hotel.description;
  const cancellationPolicy =
    entry &&
    typeof entry.cancellationPolicy === 'string' &&
    entry.cancellationPolicy.trim()
      ? entry.cancellationPolicy.trim()
      : hotel.cancellationPolicy;
  const rawAmenities = entry?.amenities;
  const amenities =
    Array.isArray(rawAmenities) &&
    rawAmenities.length > 0 &&
    rawAmenities.every((item) => typeof item === 'string' && item.trim().length > 0)
      ? rawAmenities.map((item) => (item as string).trim())
      : hotel.amenities;

  return {
    description,
    amenities,
    cancellationPolicy,
  };
}

export function resolveHotelDTOForLocale(hotel: HotelDTO, locale: Locale): HotelDTO {
  const localized = resolveHotelFields(hotel, locale);
  return {
    ...hotel,
    ...localized,
    primaryColor: normalizeHexColor(hotel.primaryColor),
    roomTypes: hotel.roomTypes.map((rt) => ({
      ...rt,
      ...resolveRoomTypeFields(rt, locale),
    })),
  };
}

