import type { Prisma } from '@prisma/client';
import { normalizeLocale } from '@/lib/i18n';
import {
  normalizeHexColor,
  type HotelTranslationsMap,
  type RoomTypeTranslationsMap,
} from '@/lib/hotelTypes';
import { normalizeNotificationChannel } from '@/lib/notificationTypes';

export const HOTEL_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function parseAmenitiesInput(value: unknown): string[] | null {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return null;
}

export function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function serializeAdminHotel(hotel: {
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
  defaultLanguage?: string | null;
  primaryColor?: string | null;
  translations?: Prisma.JsonValue | null;
  notificationChannel?: string;
  telegramChatId?: string | null;
  whatsappPhone?: string | null;
  isActive: boolean;
  createdAt: Date;
  roomTypes: Array<{
    id: string;
    name: string;
    description: string;
    maxGuests: number;
    totalRooms: number;
    basePricePerNight: Prisma.Decimal;
    currency: string;
    translations?: Prisma.JsonValue | null;
  }>;
  _count?: { bookingInquiries: number };
}) {
  const roomTypes = hotel.roomTypes.map((rt) => ({
    id: rt.id,
    name: rt.name,
    description: rt.description,
    maxGuests: rt.maxGuests,
    totalRooms: rt.totalRooms,
    basePricePerNight: Number(rt.basePricePerNight),
    currency: rt.currency,
    translations:
      rt.translations && typeof rt.translations === 'object' && !Array.isArray(rt.translations)
        ? (rt.translations as RoomTypeTranslationsMap)
        : null,
  }));

  const totalRooms = roomTypes.reduce((sum, rt) => sum + rt.totalRooms, 0);
  const minPricePerNight =
    roomTypes.length > 0 ? Math.min(...roomTypes.map((rt) => rt.basePricePerNight)) : null;

  return {
    id: hotel.id,
    name: hotel.name,
    slug: hotel.slug,
    description: hotel.description,
    address: hotel.address,
    phone: hotel.phone,
    email: hotel.email,
    checkinTime: hotel.checkinTime,
    checkoutTime: hotel.checkoutTime,
    amenities: hotel.amenities,
    cancellationPolicy: hotel.cancellationPolicy,
    bookingUrl: hotel.bookingUrl,
    defaultLanguage: normalizeLocale(hotel.defaultLanguage, 'en'),
    primaryColor: normalizeHexColor(hotel.primaryColor),
    translations:
      hotel.translations &&
      typeof hotel.translations === 'object' &&
      !Array.isArray(hotel.translations)
        ? (hotel.translations as HotelTranslationsMap)
        : null,
    notificationChannel: normalizeNotificationChannel(hotel.notificationChannel),
    telegramChatId: hotel.telegramChatId ?? null,
    whatsappPhone: hotel.whatsappPhone ?? null,
    isActive: hotel.isActive,
    createdAt: hotel.createdAt.toISOString(),
    bookingsCount: hotel._count?.bookingInquiries ?? 0,
    totalRooms,
    minPricePerNight,
    currency: roomTypes[0]?.currency ?? 'EUR',
    roomTypes,
  };
}
