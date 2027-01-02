import { NextRequest, NextResponse } from 'next/server';
import { ownerErrorResponse, verifyOwner } from '@/lib/ownerAuth';
import { ALERT_STRINGS } from '@/lib/alertStrings';
import { isLocale, normalizeLocale } from '@/lib/i18n';
import { sendHotelierAlert } from '@/lib/notifications';
import {
  isNotificationChannel,
  isValidWhatsappPhone,
  normalizeWhatsappPhone,
} from '@/lib/notificationTypes';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * `POST /api/portal/hotels/[hotelId]/notifications/test`: Στέλνει δοκιμαστική ειδοποίηση
 * στο επιλεγμένο κανάλι (δέχεται προαιρετικά προσωρινές τιμές από τη φόρμα για δοκιμή πριν την αποθήκευση).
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

    const hotel = await prisma.hotel.findUnique({
      where: { id: hotelId },
      select: {
        id: true,
        name: true,
        defaultLanguage: true,
        notificationChannel: true,
        telegramChatId: true,
        whatsappPhone: true,
      },
    });

    if (!hotel) {
      return NextResponse.json({ error: 'Hotel not found.' }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const payloadBody = body && typeof body === 'object' ? body : {};

    let defaultLanguage = normalizeLocale(hotel.defaultLanguage, 'en');
    if (payloadBody.defaultLanguage !== undefined) {
      if (!isLocale(payloadBody.defaultLanguage)) {
        return NextResponse.json(
          { error: 'Invalid defaultLanguage.' },
          { status: 400 }
        );
      }
      defaultLanguage = normalizeLocale(payloadBody.defaultLanguage, 'en');
    }

    let notificationChannel = hotel.notificationChannel;
    if (payloadBody.notificationChannel !== undefined) {
      if (!isNotificationChannel(payloadBody.notificationChannel)) {
        return NextResponse.json(
          { error: 'Μη έγκυρο κανάλι ειδοποιήσεων.' },
          { status: 400 }
        );
      }
      notificationChannel = payloadBody.notificationChannel.trim().toUpperCase();
    }

    let telegramChatId = hotel.telegramChatId;
    if (payloadBody.telegramChatId !== undefined) {
      telegramChatId =
        typeof payloadBody.telegramChatId === 'string' && payloadBody.telegramChatId.trim()
          ? payloadBody.telegramChatId.trim()
          : null;
    }

    let whatsappPhone = hotel.whatsappPhone;
    if (payloadBody.whatsappPhone !== undefined) {
      if (typeof payloadBody.whatsappPhone === 'string' && payloadBody.whatsappPhone.trim()) {
        if (!isValidWhatsappPhone(payloadBody.whatsappPhone)) {
          return NextResponse.json(
            {
              error:
                'Το WhatsApp τηλέφωνο πρέπει να είναι σε διεθνή μορφή (π.χ. +306912345678).',
            },
            { status: 400 }
          );
        }
        whatsappPhone = normalizeWhatsappPhone(payloadBody.whatsappPhone);
      } else {
        whatsappPhone = null;
      }
    }

    if (notificationChannel === 'NONE') {
      return NextResponse.json(
        {
          ok: false,
          error: 'Έχετε επιλέξει "Καμία ειδοποίηση". Επιλέξτε Telegram, WhatsApp ή Και τα δύο.',
        },
        { status: 400 }
      );
    }

    const alertCopy = ALERT_STRINGS[defaultLanguage];

    const dispatch = await sendHotelierAlert(
      {
        id: hotel.id,
        name: hotel.name,
        defaultLanguage,
        notificationChannel,
        telegramChatId,
        whatsappPhone,
      },
      {
        title: alertCopy.testTitle,
        hotelName: hotel.name,
        category: 'TEST',
        message: alertCopy.testMessage,
        createdAt: new Date(),
        locale: defaultLanguage,
      }
    );

    return NextResponse.json({
      ok: dispatch.anySent,
      result: dispatch,
    });
  } catch (error) {
    console.error('Portal POST test notification error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
