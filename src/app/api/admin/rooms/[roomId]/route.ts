import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { verifyAdminEmail } from '@/lib/adminAuth';
import { normalizeLocale } from '@/lib/i18n';
import { prisma } from '@/lib/prisma';
import { generateMultiLanguageTranslations } from '@/lib/translate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * `PATCH /api/admin/rooms/[roomId]`: Ενημερώνει πεδία ενός τύπου δωματίου (`RoomType`).
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: { roomId: string } }
) {
  try {
    const { authorized } = await verifyAdminEmail(req);
    if (!authorized) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const roomId = typeof params?.roomId === 'string' ? params.roomId.trim() : '';
    if (!roomId) {
      return NextResponse.json({ error: 'Missing roomId.' }, { status: 400 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }

    const data: Prisma.RoomTypeUpdateInput = {};

    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || !body.name.trim()) {
        return NextResponse.json(
          { error: 'Field "name" must be a non-empty string.' },
          { status: 400 }
        );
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
        return NextResponse.json(
          { error: 'maxGuests must be an integer >= 1.' },
          { status: 400 }
        );
      }
      data.maxGuests = maxGuests;
    }

    if (body.totalRooms !== undefined) {
      const totalRooms = Number(body.totalRooms);
      if (!Number.isInteger(totalRooms) || totalRooms < 0) {
        return NextResponse.json(
          { error: 'totalRooms must be an integer >= 0.' },
          { status: 400 }
        );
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
      const existingRoom = await prisma.roomType.findUnique({
        where: { id: roomId },
        select: {
          name: true,
          description: true,
          hotel: { select: { defaultLanguage: true } },
        },
      });
      if (!existingRoom) {
        return NextResponse.json({ error: 'Room type not found.' }, { status: 404 });
      }
      const translations = await generateMultiLanguageTranslations(
        {
          name: typeof data.name === 'string' ? data.name : existingRoom.name,
          description:
            typeof data.description === 'string' ? data.description : existingRoom.description,
        },
        normalizeLocale(existingRoom.hotel.defaultLanguage, 'en')
      );
      data.translations = translations as unknown as Prisma.InputJsonValue;
    }

    const updated = await prisma.roomType.update({
      where: { id: roomId },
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
    console.error('Admin PATCH room type error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * `DELETE /api/admin/rooms/[roomId]`: Διαγράφει έναν τύπο δωματίου (`RoomType`).
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: { roomId: string } }
) {
  try {
    const { authorized } = await verifyAdminEmail(req);
    if (!authorized) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const roomId = typeof params?.roomId === 'string' ? params.roomId.trim() : '';
    if (!roomId) {
      return NextResponse.json({ error: 'Missing roomId.' }, { status: 400 });
    }

    await prisma.roomType.delete({
      where: { id: roomId },
    });

    return NextResponse.json({ ok: true, id: roomId });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ error: 'Room type not found.' }, { status: 404 });
    }
    console.error('Admin DELETE room type error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
