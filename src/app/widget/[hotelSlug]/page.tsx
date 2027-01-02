import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getHotelContext } from '@/lib/hotelTools';
import { WidgetChatClient } from '@/src/components/WidgetChatClient';
import type { HotelDTO } from '@/lib/hotelTypes';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface WidgetPageProps {
  params: { hotelSlug: string };
  searchParams?: { lang?: string; unit?: string };
}

function safeDecodeSlug(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return raw.trim();
  }
}

export async function generateMetadata({ params }: WidgetPageProps): Promise<Metadata> {
  const slug = safeDecodeSlug(params?.hotelSlug);
  if (!slug) {
    return { title: 'NestoHost' };
  }

  try {
    const hotelContext = await getHotelContext(slug);
    if (!hotelContext?.name) {
      return { title: 'NestoHost' };
    }
    return {
      title: `${hotelContext.name} — NestoHost`,
    };
  } catch {
    return { title: 'NestoHost' };
  }
}

export default async function HotelWidgetPage({ params, searchParams }: WidgetPageProps) {
  const slug = safeDecodeSlug(params?.hotelSlug);
  if (!slug) {
    notFound();
  }

  const hotelContext = await getHotelContext(slug);
  if (!hotelContext) {
    notFound();
  }

  const rawUnit = typeof searchParams?.unit === 'string' ? searchParams.unit.trim() : '';
  const unit = rawUnit ? rawUnit.slice(0, 40) : undefined;

  const minPricePerNight =
    hotelContext.roomTypes.length > 0
      ? Math.min(...hotelContext.roomTypes.map((rt) => rt.basePricePerNight))
      : null;

  const hotelDto: HotelDTO = {
    id: hotelContext.id,
    name: hotelContext.name,
    slug: hotelContext.slug,
    description: hotelContext.description,
    address: hotelContext.address,
    phone: hotelContext.phone,
    email: hotelContext.email,
    checkinTime: hotelContext.checkinTime,
    checkoutTime: hotelContext.checkoutTime,
    amenities: hotelContext.amenities,
    cancellationPolicy: hotelContext.cancellationPolicy,
    bookingUrl: hotelContext.bookingUrl,
    isActive: hotelContext.isActive,
    totalRooms: hotelContext.totalRooms,
    minPricePerNight,
    currency: hotelContext.roomTypes[0]?.currency ?? 'EUR',
    roomTypes: hotelContext.roomTypes,
  };

  return (
    <WidgetChatClient
      hotel={hotelDto}
      initialLang={searchParams?.lang || hotelContext.defaultLanguage}
      unit={unit}
    />
  );
}
