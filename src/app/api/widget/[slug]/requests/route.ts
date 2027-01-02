import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { GUEST_REQUEST_CATEGORIES } from '@/lib/guestRequestTypes';
import { normalizeLocale } from '@/lib/i18n';
import { sendHotelierAlert } from '@/lib/notifications';
import { translateTextToHotelLanguage } from '@/lib/translate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_MESSAGE_LENGTH = 1000;
const MAX_UNIT_LENGTH = 40;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 10;

const rateLimits = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimits.get(ip);
  if (!entry || now > entry.resetAt) {
    rateLimits.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX) {
    return false;
  }
  entry.count += 1;
  return true;
}

function safeDecodeSlug(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return raw.trim();
  }
}

/**
 * `POST /api/widget/[slug]/requests`: Καταχωρίζει ένα νέο αίτημα επισκέπτη
 * (`GuestRequest`) για ενεργό ξενοδοχείο με status πάντα `OPEN` server-side.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const clientIp =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip')?.trim() ||
      'unknown';
    if (!checkRateLimit(clientIp)) {
      return NextResponse.json(
        { error: 'Too many requests. Please try again in a minute.', code: 'RATE_LIMITED' },
        { status: 429 }
      );
    }

    const slug = safeDecodeSlug(params?.slug);
    if (!slug) {
      return NextResponse.json({ error: 'Missing hotel slug.' }, { status: 400 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }

    const rawCategory =
      typeof body.category === 'string' && body.category.trim()
        ? body.category.trim().toUpperCase()
        : 'OTHER';
    if (!(GUEST_REQUEST_CATEGORIES as readonly string[]).includes(rawCategory)) {
      return NextResponse.json(
        {
          error: `Invalid category. Allowed: ${GUEST_REQUEST_CATEGORIES.join(', ')}.`,
        },
        { status: 400 }
      );
    }

    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!message) {
      return NextResponse.json(
        { error: 'Message is required.' },
        { status: 400 }
      );
    }
    if (message.length > MAX_MESSAGE_LENGTH) {
      return NextResponse.json(
        { error: `Message must be at most ${MAX_MESSAGE_LENGTH} characters.` },
        { status: 400 }
      );
    }

    const rawUnit = typeof body.unit === 'string' ? body.unit.trim() : '';
    const unit = rawUnit ? rawUnit.slice(0, MAX_UNIT_LENGTH) : null;

    const hotel = await prisma.hotel.findFirst({
      where: { slug, isActive: true },
      select: {
        id: true,
        name: true,
        slug: true,
        defaultLanguage: true,
        notificationChannel: true,
        telegramChatId: true,
        whatsappPhone: true,
      },
    });
    if (!hotel) {
      return NextResponse.json(
        { error: 'Hotel not found or inactive.' },
        { status: 404 }
      );
    }

    const hotelLocale = normalizeLocale(hotel.defaultLanguage, 'en');
    const translatedMessage = await translateTextToHotelLanguage(message, hotelLocale);

    const created = await prisma.guestRequest.create({
      data: {
        hotelId: hotel.id,
        unit,
        category: rawCategory,
        message: translatedMessage,
        status: 'OPEN',
      },
    });

    try {
      await sendHotelierAlert(hotel, {
        id: created.id,
        hotelName: hotel.name,
        unit: created.unit,
        category: created.category,
        message: created.message,
        createdAt: created.createdAt,
        locale: hotelLocale,
      });
    } catch (alertError) {
      console.error('Hotelier alert error in widget guest request:', alertError);
    }

    return NextResponse.json(
      {
        ok: true,
        request: {
          id: created.id,
          hotelId: created.hotelId,
          hotelName: hotel.name,
          hotelSlug: hotel.slug,
          unit: created.unit,
          category: created.category,
          message: created.message,
          status: created.status,
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Widget POST guest request error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
