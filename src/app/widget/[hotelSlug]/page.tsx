import { notFound } from 'next/navigation';
import { getHotelContext } from '@/lib/hotelTools';
import { WidgetChatClient } from '@/src/components/WidgetChatClient';
import type { HotelDTO } from '@/lib/hotelTypes';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface WidgetPageProps {
  params: { hotelSlug: string };
  searchParams?: { lang?: string };
}

export default async function HotelWidgetPage({ params, searchParams }: WidgetPageProps) {
  const slug = typeof params?.hotelSlug === 'string' ? decodeURIComponent(params.hotelSlug).trim() : '';
  if (!slug) {
    notFound();
  }

  const hotelContext = await getHotelContext(slug);
  if (!hotelContext) {
    notFound();
  }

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

  return <WidgetChatClient hotel={hotelDto} initialLang={searchParams?.lang} />;
}
