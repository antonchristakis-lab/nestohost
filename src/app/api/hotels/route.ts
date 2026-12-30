import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * `GET /api/hotels`: Επιστρέφει όλα τα ενεργά ξενοδοχεία από την PostgreSQL
 * μαζί με τους τύπους δωματίων τους, το σύνολο δωματίων και την ελάχιστη τιμή ανά βράδυ.
 */
export async function GET() {
  try {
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
      const roomTypes = hotel.roomTypes.map((rt) => ({
        id: rt.id,
        name: rt.name,
        description: rt.description,
        maxGuests: rt.maxGuests,
        totalRooms: rt.totalRooms,
        basePricePerNight: Number(rt.basePricePerNight),
        currency: rt.currency,
      }));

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
        description: hotel.description,
        address: hotel.address,
        phone: hotel.phone,
        email: hotel.email,
        checkinTime: hotel.checkinTime,
        checkoutTime: hotel.checkoutTime,
        amenities: hotel.amenities,
        cancellationPolicy: hotel.cancellationPolicy,
        bookingUrl: hotel.bookingUrl,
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
