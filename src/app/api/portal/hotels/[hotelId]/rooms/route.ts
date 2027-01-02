import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { ownerErrorResponse, verifyOwner } from '@/lib/ownerAuth';
import { normalizeLocale } from '@/lib/i18n';
import { prisma } from '@/lib/prisma';
import { generateMultiLanguageTranslations } from '@/lib/translate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * `POST /api/portal/hotels/[hotelId]/rooms`: Προσθέτει νέο τύπο δωματίου (`RoomType`)
 * ΜΟΝΟ αν το `hotelId` ανήκει στον συνδεδεμένο ιδιοκτήτη.
 */
export async function POST(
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

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const maxGuests = Number(body.maxGuests);
    const totalRooms = Number(body.totalRooms);
    const basePricePerNight = Number(body.basePricePerNight);
    const currency =
      typeof body.currency === 'string' && body.currency.trim()
        ? body.currency.trim().toUpperCase()
        : 'EUR';

    if (!name || !description) {
      return NextResponse.json(
        { error: 'Room type name and description are required.' },
        { status: 400 }
      );
    }

    if (!Number.isInteger(maxGuests) || maxGuests < 1) {
      return NextResponse.json(
        { error: 'maxGuests must be an integer >= 1.' },
        { status: 400 }
      );
    }

    if (!Number.isInteger(totalRooms) || totalRooms < 0) {
      return NextResponse.json(
        { error: 'totalRooms must be an integer >= 0.' },
        { status: 400 }
      );
    }

    if (!Number.isFinite(basePricePerNight) || basePricePerNight < 0) {
      return NextResponse.json(
        { error: 'basePricePerNight must be a non-negative number.' },
        { status: 400 }
      );
    }

    const existingHotel = await prisma.hotel.findUnique({
      where: { id: hotelId },
      select: { id: true, defaultLanguage: true },
    });
    if (!existingHotel) {
      return NextResponse.json({ error: 'Hotel not found.' }, { status: 404 });
    }

    const translations = await generateMultiLanguageTranslations(
      { name, description },
      normalizeLocale(existingHotel.defaultLanguage, 'en')
    );

    const created = await prisma.roomType.create({
      data: {
        hotelId,
        name,
        description,
        maxGuests,
        totalRooms,
        basePricePerNight: basePricePerNight.toFixed(2),
        currency,
        translations: translations as unknown as Prisma.InputJsonValue,
      },
    });

    return NextResponse.json(
      {
        roomType: {
          id: created.id,
          hotelId: created.hotelId,
          name: created.name,
          description: created.description,
          maxGuests: created.maxGuests,
          totalRooms: created.totalRooms,
          basePricePerNight: Number(created.basePricePerNight),
          currency: created.currency,
          translations: created.translations ?? null,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json(
        { error: 'A room type with this name already exists for this hotel.' },
        { status: 409 }
      );
    }
    console.error('Portal POST room type error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
