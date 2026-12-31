import { NextRequest, NextResponse } from 'next/server';
import { ownerErrorResponse, verifyOwner } from '@/lib/ownerAuth';
import { GUEST_REQUEST_STATUSES } from '@/lib/guestRequestTypes';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * `GET /api/portal/requests`: Επιστρέφει τα αιτήματα επισκεπτών (`GuestRequest`)
 * ΜΟΝΟ για τα ξενοδοχεία που ανήκουν στον συνδεδεμένο ιδιοκτήτη.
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
      rawStatus && (GUEST_REQUEST_STATUSES as readonly string[]).includes(rawStatus)
        ? rawStatus
        : undefined;

    const rows = await prisma.guestRequest.findMany({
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

    const requests = rows.map((r) => ({
      id: r.id,
      hotelId: r.hotelId,
      hotelName: r.hotel.name,
      hotelSlug: r.hotel.slug,
      unit: r.unit,
      category: r.category,
      message: r.message,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
    }));

    return NextResponse.json({ requests });
  } catch (error) {
    console.error('Portal GET guest requests error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
