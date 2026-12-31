import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { verifyAdminEmail } from '@/lib/adminAuth';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * `GET /api/admin/hotels/[id]/owners`: Επιστρέφει τους εξουσιοδοτημένους
 * ιδιοκτήτες (`HotelOwner`) ενός ξενοδοχείου.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { authorized } = await verifyAdminEmail(req);
    if (!authorized) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const hotelId = typeof params?.id === 'string' ? params.id.trim() : '';
    if (!hotelId) {
      return NextResponse.json({ error: 'Missing hotel id.' }, { status: 400 });
    }

    const hotel = await prisma.hotel.findUnique({
      where: { id: hotelId },
      select: { id: true },
    });
    if (!hotel) {
      return NextResponse.json({ error: 'Hotel not found.' }, { status: 404 });
    }

    const owners = await prisma.hotelOwner.findMany({
      where: { hotelId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        hotelId: true,
        email: true,
        firebaseUid: true,
        isActive: true,
        createdAt: true,
      },
    });

    return NextResponse.json({
      owners: owners.map((o) => ({
        ...o,
        createdAt: o.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('Admin GET hotel owners error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * `POST /api/admin/hotels/[id]/owners`: Αναθέτει πρόσβαση `/portal` σε ένα email
 * για το συγκεκριμένο ξενοδοχείο.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { authorized } = await verifyAdminEmail(req);
    if (!authorized) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const hotelId = typeof params?.id === 'string' ? params.id.trim() : '';
    if (!hotelId) {
      return NextResponse.json({ error: 'Missing hotel id.' }, { status: 400 });
    }

    const body = await req.json().catch(() => null);
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const rawFirebaseUid =
      typeof body?.firebaseUid === 'string' ? body.firebaseUid.trim() : '';
    const firebaseUid = rawFirebaseUid || null;
    if (!email || !EMAIL_RE.test(email)) {
      return NextResponse.json({ error: 'A valid email address is required.' }, { status: 400 });
    }

    const hotel = await prisma.hotel.findUnique({
      where: { id: hotelId },
      select: { id: true },
    });
    if (!hotel) {
      return NextResponse.json({ error: 'Hotel not found.' }, { status: 404 });
    }

    const owner = await prisma.hotelOwner.create({
      data: {
        hotelId,
        email,
        firebaseUid,
        isActive: true,
      },
      select: {
        id: true,
        hotelId: true,
        email: true,
        firebaseUid: true,
        isActive: true,
        createdAt: true,
      },
    });

    return NextResponse.json(
      {
        owner: {
          ...owner,
          createdAt: owner.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json(
        { error: 'This email is already assigned to this hotel.' },
        { status: 409 }
      );
    }
    console.error('Admin POST hotel owner error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
