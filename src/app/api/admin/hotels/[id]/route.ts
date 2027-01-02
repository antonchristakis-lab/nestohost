import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { verifyAdminEmail } from '@/lib/adminAuth';
import {
  HOTEL_SLUG_RE,
  isValidHttpUrl,
  parseAmenitiesInput,
  serializeAdminHotel,
} from '@/lib/adminHotelHelpers';
import { isValidHexColor, normalizeHexColor } from '@/lib/hotelTypes';
import { isLocale, normalizeLocale } from '@/lib/i18n';
import { prisma } from '@/lib/prisma';
import { generateMultiLanguageTranslations } from '@/lib/translate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * `PATCH /api/admin/hotels/[id]`: Ενημερώνει επιλεγμένα πεδία ενός ξενοδοχείου.
 */
export async function PATCH(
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
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }

    const data: Prisma.HotelUpdateInput = {};
    const requiredStringFields = [
      'name',
      'description',
      'address',
      'phone',
      'email',
      'checkinTime',
      'checkoutTime',
      'cancellationPolicy',
    ] as const;

    for (const field of requiredStringFields) {
      if (body[field] !== undefined) {
        if (typeof body[field] !== 'string' || !body[field].trim()) {
          return NextResponse.json(
            { error: `Field "${field}" must be a non-empty string.` },
            { status: 400 }
          );
        }
        data[field] = body[field].trim();
      }
    }

    if (body.slug !== undefined) {
      if (typeof body.slug !== 'string') {
        return NextResponse.json({ error: 'Field "slug" must be a string.' }, { status: 400 });
      }
      const slug = body.slug.trim().toLowerCase();
      if (!HOTEL_SLUG_RE.test(slug)) {
        return NextResponse.json(
          { error: 'Slug must contain only lowercase letters, numbers, and single hyphens.' },
          { status: 400 }
        );
      }
      data.slug = slug;
    }

    if (body.amenities !== undefined) {
      const amenities = parseAmenitiesInput(body.amenities);
      if (amenities === null) {
        return NextResponse.json(
          { error: 'Field "amenities" must be an array of strings or a comma-separated string.' },
          { status: 400 }
        );
      }
      data.amenities = amenities;
    }

    if (body.bookingUrl !== undefined) {
      if (body.bookingUrl === null) {
        data.bookingUrl = null;
      } else if (typeof body.bookingUrl === 'string') {
        const trimmedUrl = body.bookingUrl.trim();
        if (!trimmedUrl) {
          data.bookingUrl = null;
        } else if (!isValidHttpUrl(trimmedUrl)) {
          return NextResponse.json(
            { error: 'bookingUrl must be a valid http:// or https:// URL.' },
            { status: 400 }
          );
        } else {
          data.bookingUrl = trimmedUrl;
        }
      } else {
        return NextResponse.json(
          { error: 'Field "bookingUrl" must be a string or null.' },
          { status: 400 }
        );
      }
    }

    if (body.defaultLanguage !== undefined) {
      if (!isLocale(body.defaultLanguage)) {
        return NextResponse.json(
          { error: 'Invalid defaultLanguage. Allowed: el, en, de, it, es, pt, fr, hr, sr.' },
          { status: 400 }
        );
      }
      data.defaultLanguage = body.defaultLanguage.trim().toLowerCase();
    }

    if (body.primaryColor !== undefined) {
      if (!isValidHexColor(body.primaryColor)) {
        return NextResponse.json(
          { error: 'primaryColor must be a valid hex color (e.g. #2563eb).' },
          { status: 400 }
        );
      }
      data.primaryColor = normalizeHexColor(body.primaryColor);
    }

    if (body.isActive !== undefined) {
      if (typeof body.isActive !== 'boolean') {
        return NextResponse.json({ error: 'Field "isActive" must be a boolean.' }, { status: 400 });
      }
      data.isActive = body.isActive;
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: 'No valid fields provided for update.' }, { status: 400 });
    }

    const shouldRetranslate =
      data.description !== undefined ||
      data.amenities !== undefined ||
      data.cancellationPolicy !== undefined ||
      data.defaultLanguage !== undefined;

    if (shouldRetranslate) {
      const existingHotel = await prisma.hotel.findUnique({
        where: { id: hotelId },
        select: {
          description: true,
          amenities: true,
          cancellationPolicy: true,
          defaultLanguage: true,
        },
      });
      if (!existingHotel) {
        return NextResponse.json({ error: 'Hotel not found.' }, { status: 404 });
      }

      const sourceLocale = normalizeLocale(
        typeof data.defaultLanguage === 'string'
          ? data.defaultLanguage
          : existingHotel.defaultLanguage,
        'en'
      );
      const nextDescription =
        typeof data.description === 'string' ? data.description : existingHotel.description;
      const nextAmenities = Array.isArray(data.amenities)
        ? data.amenities
        : existingHotel.amenities;
      const nextCancellationPolicy =
        typeof data.cancellationPolicy === 'string'
          ? data.cancellationPolicy
          : existingHotel.cancellationPolicy;

      const translations = await generateMultiLanguageTranslations(
        {
          description: nextDescription,
          amenities: nextAmenities,
          cancellationPolicy: nextCancellationPolicy,
        },
        sourceLocale
      );
      data.translations = translations as unknown as Prisma.InputJsonValue;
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
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2025') {
        return NextResponse.json({ error: 'Hotel not found.' }, { status: 404 });
      }
      if (error.code === 'P2002') {
        return NextResponse.json(
          { error: 'A hotel with this slug already exists.' },
          { status: 409 }
        );
      }
    }
    console.error('Admin PATCH hotel error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * `DELETE /api/admin/hotels/[id]`: Διαγράφει ένα ξενοδοχείο (μαζί με τα RoomType
 * και BookingInquiry του μέσω `onDelete: Cascade`).
 */
export async function DELETE(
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

    await prisma.hotel.delete({
      where: { id: hotelId },
    });

    return NextResponse.json({ ok: true, id: hotelId });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ error: 'Hotel not found.' }, { status: 404 });
    }
    console.error('Admin DELETE hotel error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
