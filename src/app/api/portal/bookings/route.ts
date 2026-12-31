import { NextRequest, NextResponse } from 'next/server';
import { ownerErrorResponse, verifyOwner } from '@/lib/ownerAuth';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_STATUSES = ['PENDING', 'CONFIRMED', 'CANCELLED'] as const;

/**
 * `GET /api/portal/bookings`: Επιστρέφει τα `BookingInquiry` ΜΟΝΟ για τα
 * ξενοδοχεία που ανήκουν στον συνδεδεμένο ιδιοκτήτη.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await verifyOwner(req);
    if (!auth.authorized) {
      return ownerErrorResponse(auth);
    }

    const requestedHotelId = req.nextUrl.searchParams.get('hotelId')?.trim() || '';
    if (requestedHotelId && !auth.hotelIds.includes(requestedHotelId)) {
      return NextResponse.json(
        { error: 'Forbidden: You do not have access to this hotel.', code: 'TENANT_FORBIDDEN' },
        { status: 403 }
      );
    }

    const rawStatus = req.nextUrl.searchParams.get('status')?.trim().toUpperCase() || '';
    const statusFilter =
      rawStatus && (ALLOWED_STATUSES as readonly string[]).includes(rawStatus)
        ? rawStatus
        : undefined;

    const inquiries = await prisma.bookingInquiry.findMany({
      where: {
        hotelId: requestedHotelId ? requestedHotelId : { in: auth.hotelIds },
        ...(statusFilter ? { status: statusFilter } : {}),
      },
      include: {
        hotel: {
          select: { id: true, name: true, slug: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    const bookings = inquiries.map((b) => ({
      id: b.id,
      hotelId: b.hotelId,
      hotelName: b.hotel.name,
      hotelSlug: b.hotel.slug,
      guestName: b.guestName,
      guestEmail: b.guestEmail,
      guestPhone: b.guestPhone,
      checkinDate: b.checkinDate.toISOString().slice(0, 10),
      checkoutDate: b.checkoutDate.toISOString().slice(0, 10),
      guestsCount: b.guestsCount,
      estimatedTotal: Number(b.estimatedTotal),
      status: b.status,
      sourceChannel: b.sourceChannel,
      createdAt: b.createdAt.toISOString(),
    }));

    return NextResponse.json({ bookings });
  } catch (error) {
    console.error('Portal GET bookings error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
