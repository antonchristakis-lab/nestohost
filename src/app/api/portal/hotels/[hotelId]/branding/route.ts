import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { ownerErrorResponse, verifyOwner } from '@/lib/ownerAuth';
import { serializeAdminHotel } from '@/lib/adminHotelHelpers';
import { isValidHexColor, normalizeHexColor } from '@/lib/hotelTypes';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * `PATCH /api/portal/hotels/[hotelId]/branding`: Ενημερώνει το white-label χρώμα
 * (`primaryColor`) για ξενοδοχείο που ανήκει στον συνδεδεμένο ιδιοκτήτη.
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: { hotelId: string } }
) {
  try {
    const auth = await verifyOwner(req);
    if (!auth.authorized) {
      return ownerErrorResponse(auth);
    }

    const hotelId = typeof params?.hotelId === 'string' ? params.hotelId.trim() : '';
    if (!hotelId) {
      return NextResponse.json({ error: 'Missing hotelId.' }, { status: 400 });
    }

    if (!auth.hotelIds.includes(hotelId)) {
      return NextResponse.json(
        { error: 'Forbidden: You do not have access to this hotel.', code: 'TENANT_FORBIDDEN' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }

    if (!isValidHexColor(body.primaryColor)) {
      return NextResponse.json(
        { error: 'primaryColor must be a valid hex color (e.g. #2563eb).' },
        { status: 400 }
      );
    }

    const updated = await prisma.hotel.update({
      where: { id: hotelId },
      data: {
        primaryColor: normalizeHexColor(body.primaryColor),
      },
      include: {
        roomTypes: {
          orderBy: { basePricePerNight: 'asc' },
        },
        _count: {
          select: { bookingInquiries: true },
        },
      },
    });

    return NextResponse.json({ hotel: serializeAdminHotel(updated) });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ error: 'Hotel not found.' }, { status: 404 });
    }
    console.error('Portal PATCH hotel branding error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
