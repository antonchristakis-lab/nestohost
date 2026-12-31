import { NextRequest, NextResponse } from 'next/server';
import { ownerErrorResponse, verifyOwner } from '@/lib/ownerAuth';
import { serializeAdminHotel } from '@/lib/adminHotelHelpers';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * `GET /api/portal/me`: Επιστρέφει τα στοιχεία του συνδεδεμένου ιδιοκτήτη
 * και ΜΟΝΟ τα ξενοδοχεία που του ανήκουν (μαζί με roomTypes & bookingsCount).
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await verifyOwner(req);
    if (!auth.authorized) {
      return ownerErrorResponse(auth);
    }

    const hotels = await prisma.hotel.findMany({
      where: {
        id: { in: auth.hotelIds },
      },
      include: {
        roomTypes: {
          orderBy: { basePricePerNight: 'asc' },
        },
        _count: {
          select: { bookingInquiries: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    return NextResponse.json({
      owner: {
        uid: auth.uid,
        email: auth.email,
      },
      hotels: hotels.map(serializeAdminHotel),
    });
  } catch (error) {
    console.error('Portal GET /me error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
