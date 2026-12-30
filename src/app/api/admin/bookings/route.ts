import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebaseAdmin';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_STATUSES = ['PENDING', 'CONFIRMED', 'CANCELLED'] as const;

async function verifyAdminEmail(req: NextRequest): Promise<{ authorized: boolean; email?: string }> {
  const adminEmailEnv = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!adminEmailEnv) {
    return { authorized: false };
  }

  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { authorized: false };
  }

  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    return { authorized: false };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(idToken, true);
    const userEmail = decoded.email?.trim().toLowerCase();
    if (userEmail && userEmail === adminEmailEnv) {
      return { authorized: true, email: userEmail };
    }
    return { authorized: false };
  } catch (err) {
    console.error('Admin token verification failed:', err);
    return { authorized: false };
  }
}

/**
 * `GET /api/admin/bookings`: Επιστρέφει τη λίστα των `BookingInquiry` από την PostgreSQL
 * ταξινομημένα από το πιο πρόσφατο.
 */
export async function GET(req: NextRequest) {
  try {
    const { authorized } = await verifyAdminEmail(req);
    if (!authorized) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const inquiries = await prisma.bookingInquiry.findMany({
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
    console.error('Admin GET bookings error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * `PATCH /api/admin/bookings`: Ενημερώνει το status ενός αιτήματος κράτησης
 * (`PENDING`, `CONFIRMED`, `CANCELLED`).
 */
export async function PATCH(req: NextRequest) {
  try {
    const { authorized } = await verifyAdminEmail(req);
    if (!authorized) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    const status = typeof body?.status === 'string' ? body.status.trim().toUpperCase() : '';

    if (!id || !(ALLOWED_STATUSES as readonly string[]).includes(status)) {
      return NextResponse.json(
        { error: 'Invalid booking id or status.' },
        { status: 400 }
      );
    }

    const updated = await prisma.bookingInquiry.update({
      where: { id },
      data: { status },
      select: { id: true, status: true },
    });

    return NextResponse.json({ ok: true, booking: updated });
  } catch (error) {
    console.error('Admin PATCH booking error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
