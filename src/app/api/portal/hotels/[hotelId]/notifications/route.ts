import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { ownerErrorResponse, verifyOwner } from '@/lib/ownerAuth';
import { serializeAdminHotel } from '@/lib/adminHotelHelpers';
import { isLocale } from '@/lib/i18n';
import {
  isNotificationChannel,
  isValidWhatsappPhone,
  normalizeWhatsappPhone,
} from '@/lib/notificationTypes';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * `PATCH /api/portal/hotels/[hotelId]/notifications`: Ενημερώνει τις ρυθμίσεις
 * ειδοποιήσεων (Telegram / WhatsApp) για ξενοδοχείο που ανήκει στον συνδεδεμένο ιδιοκτήτη.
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

    const data: Prisma.HotelUpdateInput = {};

    if (body.defaultLanguage !== undefined) {
      if (!isLocale(body.defaultLanguage)) {
        return NextResponse.json(
          {
            error:
              'Invalid defaultLanguage. Allowed: el, en, de, it, es, pt, fr, hr, sr.',
          },
          { status: 400 }
        );
      }
      data.defaultLanguage = body.defaultLanguage.trim().toLowerCase();
    }

    if (body.notificationChannel !== undefined) {
      if (!isNotificationChannel(body.notificationChannel)) {
        return NextResponse.json(
          { error: 'Μη έγκυρο κανάλι ειδοποιήσεων (TELEGRAM, WHATSAPP, BOTH, NONE).' },
          { status: 400 }
        );
      }
      data.notificationChannel = body.notificationChannel.trim().toUpperCase();
    }

    if (body.telegramChatId !== undefined) {
      if (body.telegramChatId === null) {
        data.telegramChatId = null;
      } else if (typeof body.telegramChatId === 'string') {
        const trimmed = body.telegramChatId.trim();
        data.telegramChatId = trimmed || null;
      } else {
        return NextResponse.json(
          { error: 'Το Telegram Chat ID πρέπει να είναι κείμενο ή κενό.' },
          { status: 400 }
        );
      }
    }

    if (body.whatsappPhone !== undefined) {
      if (body.whatsappPhone === null) {
        data.whatsappPhone = null;
      } else if (typeof body.whatsappPhone === 'string') {
        const trimmed = body.whatsappPhone.trim();
        if (!trimmed) {
          data.whatsappPhone = null;
        } else if (!isValidWhatsappPhone(trimmed)) {
          return NextResponse.json(
            {
              error:
                'Το WhatsApp τηλέφωνο πρέπει να είναι σε διεθνή μορφή (π.χ. +306912345678).',
            },
            { status: 400 }
          );
        } else {
          data.whatsappPhone = normalizeWhatsappPhone(trimmed);
        }
      } else {
        return NextResponse.json(
          { error: 'Το WhatsApp τηλέφωνο πρέπει να είναι κείμενο ή κενό.' },
          { status: 400 }
        );
      }
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        { error: 'Δεν δόθηκαν πεδία προς ενημέρωση.' },
        { status: 400 }
      );
    }

    const updated = await prisma.hotel.update({
      where: { id: hotelId },
      data,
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
    console.error('Portal PATCH hotel notifications error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
