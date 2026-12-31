import { NextRequest, NextResponse } from 'next/server';
import { ownerErrorResponse, verifyOwner } from '@/lib/ownerAuth';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_STATUSES = ['PENDING', 'CONFIRMED', 'CANCELLED'] as const;

/**
 * `PATCH /api/portal/bookings/[id]`: Ενημερώνει το status ενός αιτήματος κράτησης
 * ΜΟΝΟ αν ανήκει σε ξενοδοχείο του συνδεδεμένου ιδιοκτήτη.
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await verifyOwner(req);
    if (!auth.authorized) {
      return ownerErrorResponse(auth);
    }

    const bookingId = typeof params?.id === 'string' ? params.id.trim() : '';
    const body = await req.json().catch(() => null);
    const status =
      typeof body?.status === 'string' ? body.status.trim().toUpperCase() : '';

    if (!bookingId || !(ALLOWED_STATUSES as readonly string[]).includes(status)) {
      return NextResponse.json(
        { error: 'Invalid booking id or status.' },
        { status: 400 }
      );
    }

    const existing = await prisma.bookingInquiry.findUnique({
      where: { id: bookingId },
      select: { id: true, hotelId: true },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Booking inquiry not found.' }, { status: 404 });
    }

    if (!auth.hotelIds.includes(existing.hotelId)) {
      return NextResponse.json(
        { error: 'Forbidden: You do not have access to this booking.', code: 'TENANT_FORBIDDEN' },
        { status: 403 }
      );
    }

    const updated = await prisma.bookingInquiry.update({
      where: { id: existing.id },
      data: { status },
      select: { id: true, status: true, hotelId: true },
    });

    return NextResponse.json({ ok: true, booking: updated });
  } catch (error) {
    console.error('Portal PATCH booking error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
