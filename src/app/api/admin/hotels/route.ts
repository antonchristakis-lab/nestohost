import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { verifyAdminEmail } from '@/lib/adminAuth';
import {
  HOTEL_SLUG_RE,
  isValidHttpUrl,
  parseAmenitiesInput,
  serializeAdminHotel,
} from '@/lib/adminHotelHelpers';
import { DEFAULT_PRIMARY_COLOR, isValidHexColor, normalizeHexColor } from '@/lib/hotelTypes';
import { isLocale, normalizeLocale } from '@/lib/i18n';
import { prisma } from '@/lib/prisma';
import { generateMultiLanguageTranslations } from '@/lib/translate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * `GET /api/admin/hotels`: Επιστρέφει όλα τα ξενοδοχεία (ενεργά & ανενεργά)
 * μαζί με τους τύπους δωματίων τους και το πλήθος αιτημάτων κρατήσεων.
 */
export async function GET(req: NextRequest) {
  try {
    const { authorized } = await verifyAdminEmail(req);
    if (!authorized) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const hotels = await prisma.hotel.findMany({
      include: {
        roomTypes: {
          orderBy: { basePricePerNight: 'asc' },
        },
        _count: {
          select: { bookingInquiries: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ hotels: hotels.map(serializeAdminHotel) });
  } catch (error) {
    console.error('Admin GET hotels error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * `POST /api/admin/hotels`: Δημιουργεί ένα νέο ξενοδοχείο στην PostgreSQL.
 */
export async function POST(req: NextRequest) {
  try {
    const { authorized } = await verifyAdminEmail(req);
    if (!authorized) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const address = typeof body.address === 'string' ? body.address.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const checkinTime = typeof body.checkinTime === 'string' ? body.checkinTime.trim() : '';
    const checkoutTime = typeof body.checkoutTime === 'string' ? body.checkoutTime.trim() : '';
    const cancellationPolicy =
      typeof body.cancellationPolicy === 'string' ? body.cancellationPolicy.trim() : '';
    const isActive = typeof body.isActive === 'boolean' ? body.isActive : true;
    const defaultLanguage =
      body.defaultLanguage !== undefined
        ? isLocale(body.defaultLanguage)
          ? body.defaultLanguage.trim().toLowerCase()
          : null
        : 'en';
    if (defaultLanguage === null) {
      return NextResponse.json(
        { error: 'Invalid defaultLanguage. Allowed: el, en, de, it, es, pt, fr, hr, sr.' },
        { status: 400 }
      );
    }

    let primaryColor = DEFAULT_PRIMARY_COLOR;
    if (body.primaryColor !== undefined && body.primaryColor !== null && body.primaryColor !== '') {
      if (!isValidHexColor(body.primaryColor)) {
        return NextResponse.json(
          { error: 'primaryColor must be a valid hex color (e.g. #2563eb).' },
          { status: 400 }
        );
      }
      primaryColor = normalizeHexColor(body.primaryColor);
    }

    const amenities =
      body.amenities === undefined ? [] : parseAmenitiesInput(body.amenities);
    if (amenities === null) {
      return NextResponse.json(
        { error: 'amenities must be an array of strings or a comma-separated string.' },
        { status: 400 }
      );
    }

    let bookingUrl: string | null = null;
    if (body.bookingUrl !== undefined && body.bookingUrl !== null) {
      if (typeof body.bookingUrl !== 'string') {
        return NextResponse.json({ error: 'bookingUrl must be a string or null.' }, { status: 400 });
      }
      const trimmedUrl = body.bookingUrl.trim();
      if (trimmedUrl) {
        if (!isValidHttpUrl(trimmedUrl)) {
          return NextResponse.json(
            { error: 'bookingUrl must be a valid http:// or https:// URL.' },
            { status: 400 }
          );
        }
        bookingUrl = trimmedUrl;
      }
    }

    if (
      !name ||
      !slug ||
      !description ||
      !address ||
      !phone ||
      !email ||
      !checkinTime ||
      !checkoutTime ||
      !cancellationPolicy
    ) {
      return NextResponse.json({ error: 'Missing required hotel fields.' }, { status: 400 });
    }

    if (!HOTEL_SLUG_RE.test(slug)) {
      return NextResponse.json(
        { error: 'Slug must contain only lowercase letters, numbers, and single hyphens.' },
        { status: 400 }
      );
    }

    const translations = await generateMultiLanguageTranslations(
      {
        description,
        amenities,
        cancellationPolicy,
      },
      normalizeLocale(defaultLanguage, 'en')
    );

    const created = await prisma.hotel.create({
      data: {
        name,
        slug,
        description,
        address,
        phone,
        email,
        checkinTime,
        checkoutTime,
        amenities,
        cancellationPolicy,
        bookingUrl,
        defaultLanguage: normalizeLocale(defaultLanguage, 'en'),
        primaryColor,
        translations: translations as unknown as Prisma.InputJsonValue,
        isActive,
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

    return NextResponse.json({ hotel: serializeAdminHotel(created) }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json(
        { error: 'A hotel with this slug already exists.' },
        { status: 409 }
      );
    }
    console.error('Admin POST hotel error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
