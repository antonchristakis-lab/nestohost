import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { ownerErrorResponse, verifyOwner } from '@/lib/ownerAuth';
import { normalizeLocale } from '@/lib/i18n';
import { prisma } from '@/lib/prisma';
import { generateMultiLanguageTranslations } from '@/lib/translate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * `PATCH /api/portal/rooms/[roomId]`: Ενημερώνει έναν τύπο δωματίου (`RoomType`)
 * ΜΟΝΟ αν ανήκει σε ξενοδοχείο του συνδεδεμένου ιδιοκτήτη.
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: { roomId: string } }
) {
  try {
    const auth = await verifyOwner(req);
    if (!auth.authorized) {
      return ownerErrorResponse(auth);
    }

    const roomId = typeof params?.roomId === 'string' ? params.roomId.trim() : '';
    if (!roomId) {
      return NextResponse.json({ error: 'Missing roomId.' }, { status: 400 });
    }

    const existing = await prisma.roomType.findUnique({
      where: { id: roomId },
      select: {
        id: true,
        hotelId: true,
        name: true,
        description: true,
        hotel: { select: { defaultLanguage: true } },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Room type not found.' }, { status: 404 });
    }
    if (!auth.hotelIds.includes(existing.hotelId)) {
      return NextResponse.json(
        { error: 'Forbidden: You do not have access to this room type.', code: 'TENANT_FORBIDDEN' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }

    const data: Prisma.RoomTypeUpdateInput = {};

    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || !body.name.trim()) {
        return NextResponse.json({ error: 'Field "name" must be a non-empty string.' }, { status: 400 });
      }
      data.name = body.name.trim();
    }

    if (body.description !== undefined) {
      if (typeof body.description !== 'string' || !body.description.trim()) {
        return NextResponse.json(
          { error: 'Field "description" must be a non-empty string.' },
          { status: 400 }
        );
      }
      data.description = body.description.trim();
    }

    if (body.maxGuests !== undefined) {
      const maxGuests = Number(body.maxGuests);
      if (!Number.isInteger(maxGuests) || maxGuests < 1) {
        return NextResponse.json({ error: 'maxGuests must be an integer >= 1.' }, { status: 400 });
      }
      data.maxGuests = maxGuests;
    }

    if (body.totalRooms !== undefined) {
      const totalRooms = Number(body.totalRooms);
      if (!Number.isInteger(totalRooms) || totalRooms < 0) {
        return NextResponse.json({ error: 'totalRooms must be an integer >= 0.' }, { status: 400 });
      }
      data.totalRooms = totalRooms;
    }

    if (body.basePricePerNight !== undefined) {
      const basePricePerNight = Number(body.basePricePerNight);
      if (!Number.isFinite(basePricePerNight) || basePricePerNight < 0) {
        return NextResponse.json(
          { error: 'basePricePerNight must be a non-negative number.' },
          { status: 400 }
        );
      }
      data.basePricePerNight = basePricePerNight.toFixed(2);
    }

    if (body.currency !== undefined) {
      if (typeof body.currency !== 'string' || !body.currency.trim()) {
        return NextResponse.json(
          { error: 'Field "currency" must be a non-empty string.' },
          { status: 400 }
        );
      }
      data.currency = body.currency.trim().toUpperCase();
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: 'No valid fields provided for update.' }, { status: 400 });
    }

    if (data.name !== undefined || data.description !== undefined) {
      const translations = await generateMultiLanguageTranslations(
        {
          name: typeof data.name === 'string' ? data.name : existing.name,
          description:
            typeof data.description === 'string' ? data.description : existing.description,
        },
        normalizeLocale(existing.hotel.defaultLanguage, 'en')
      );
      data.translations = translations as unknown as Prisma.InputJsonValue;
    }

    const updated = await prisma.roomType.update({
      where: { id: existing.id },
      data,
    });

    return NextResponse.json({
      roomType: {
        id: updated.id,
        hotelId: updated.hotelId,
        name: updated.name,
        description: updated.description,
        maxGuests: updated.maxGuests,
        totalRooms: updated.totalRooms,
        basePricePerNight: Number(updated.basePricePerNight),
        currency: updated.currency,
        translations: updated.translations ?? null,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2025') {
        return NextResponse.json({ error: 'Room type not found.' }, { status: 404 });
      }
      if (error.code === 'P2002') {
        return NextResponse.json(
          { error: 'A room type with this name already exists for this hotel.' },
          { status: 409 }
        );
      }
    }
    console.error('Portal PATCH room type error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * `DELETE /api/portal/rooms/[roomId]`: Διαγράφει έναν τύπο δωματίου (`RoomType`)
 * ΜΟΝΟ αν ανήκει σε ξενοδοχείο του συνδεδεμένου ιδιοκτήτη.
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: { roomId: string } }
) {
  try {
    const auth = await verifyOwner(req);
    if (!auth.authorized) {
      return ownerErrorResponse(auth);
    }

    const roomId = typeof params?.roomId === 'string' ? params.roomId.trim() : '';
    if (!roomId) {
      return NextResponse.json({ error: 'Missing roomId.' }, { status: 400 });
    }

    const existing = await prisma.roomType.findUnique({
      where: { id: roomId },
      select: { id: true, hotelId: true },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Room type not found.' }, { status: 404 });
    }
    if (!auth.hotelIds.includes(existing.hotelId)) {
      return NextResponse.json(
        { error: 'Forbidden: You do not have access to this room type.', code: 'TENANT_FORBIDDEN' },
        { status: 403 }
      );
    }

    await prisma.roomType.delete({ where: { id: existing.id } });
    return NextResponse.json({ ok: true, id: existing.id });
  } catch (error) {
    console.error('Portal DELETE room type error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
