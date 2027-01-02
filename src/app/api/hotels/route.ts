import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { isLocale, normalizeLocale } from '@/lib/i18n';
import {
  normalizeHexColor,
  resolveHotelFields,
  resolveRoomTypeFields,
  type HotelTranslationsMap,
  type RoomTypeTranslationsMap,
} from '@/lib/hotelTypes';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * `GET /api/hotels`: Επιστρέφει όλα τα ενεργά ξενοδοχεία από την PostgreSQL
 * μαζί με τους τύπους δωματίων, `primaryColor`, `translations` και προαιρετικά
 * μεταφρασμένα πεδία αν δοθεί `?lang=...`.
 */
export async function GET(req: NextRequest) {
  try {
    const rawLang = req.nextUrl.searchParams.get('lang')?.trim();
    const requestedLocale = rawLang && isLocale(rawLang) ? rawLang : null;

    const hotels = await prisma.hotel.findMany({
      where: { isActive: true },
      include: {
        roomTypes: {
          orderBy: { basePricePerNight: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    });

    const formatted = hotels.map((hotel) => {
      const targetLocale = requestedLocale ?? normalizeLocale(hotel.defaultLanguage, 'en');
      const localizedHotel = requestedLocale
        ? resolveHotelFields(hotel, targetLocale)
        : {
            description: hotel.description,
            amenities: hotel.amenities,
            cancellationPolicy: hotel.cancellationPolicy,
          };

      const roomTypes = hotel.roomTypes.map((rt) => {
        const localizedRoom = requestedLocale
          ? resolveRoomTypeFields(rt, targetLocale)
          : { name: rt.name, description: rt.description };
        return {
          id: rt.id,
          name: localizedRoom.name,
          description: localizedRoom.description,
          maxGuests: rt.maxGuests,
          totalRooms: rt.totalRooms,
          basePricePerNight: Number(rt.basePricePerNight),
          currency: rt.currency,
          translations:
            rt.translations && typeof rt.translations === 'object' && !Array.isArray(rt.translations)
              ? (rt.translations as RoomTypeTranslationsMap)
              : null,
        };
      });

      const totalRooms = roomTypes.reduce((sum, rt) => sum + rt.totalRooms, 0);
      const minPricePerNight =
        roomTypes.length > 0
          ? Math.min(...roomTypes.map((rt) => rt.basePricePerNight))
          : null;
      const currency = roomTypes[0]?.currency ?? 'EUR';

      return {
        id: hotel.id,
        name: hotel.name,
        slug: hotel.slug,
        description: localizedHotel.description,
        address: hotel.address,
        phone: hotel.phone,
        email: hotel.email,
        checkinTime: hotel.checkinTime,
        checkoutTime: hotel.checkoutTime,
        amenities: localizedHotel.amenities,
        cancellationPolicy: localizedHotel.cancellationPolicy,
        bookingUrl: hotel.bookingUrl,
        defaultLanguage: normalizeLocale(hotel.defaultLanguage, 'en'),
        primaryColor: normalizeHexColor(hotel.primaryColor),
        translations:
          hotel.translations &&
          typeof hotel.translations === 'object' &&
          !Array.isArray(hotel.translations)
            ? (hotel.translations as HotelTranslationsMap)
            : null,
        isActive: hotel.isActive,
        totalRooms,
        minPricePerNight,
        currency,
        roomTypes,
      };
    });

    return NextResponse.json({ hotels: formatted });
  } catch (error) {
    console.error('GET /api/hotels error:', error);
    return NextResponse.json(
      { error: 'Failed to load hotels from database.' },
      { status: 500 }
    );
  }
}
