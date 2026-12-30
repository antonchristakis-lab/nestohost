'use client';

import type { HotelDTO } from '@/lib/hotelTypes';
import type { HotelUiStrings } from '@/lib/hotelChatStrings';

interface HotelCardProps {
  hotel: HotelDTO;
  strings: HotelUiStrings;
  onSelect: (hotel: HotelDTO) => void;
}

export function HotelCard({ hotel, strings, onSelect }: HotelCardProps) {
  return (
    <article className="bg-dark-card border border-dark-border rounded-2xl p-6 flex flex-col justify-between hover:border-accent/60 transition-colors shadow-xl">
      <div>
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            <h2 className="text-xl font-bold text-text-primary">{hotel.name}</h2>
            <p className="text-xs text-text-muted mt-1">{hotel.address}</p>
          </div>
          <div className="text-right shrink-0">
            <span className="inline-block text-xs font-semibold px-2.5 py-1 rounded-full bg-dark-bg border border-dark-border text-text-primary">
              {strings.roomsTotal(hotel.totalRooms)}
            </span>
            {hotel.minPricePerNight !== null && (
              <div className="text-xs font-semibold text-emerald-400 mt-1.5">
                {strings.fromPrice(hotel.minPricePerNight, hotel.currency)}
              </div>
            )}
          </div>
        </div>

        <p className="text-sm text-text-muted leading-relaxed mb-4">
          {hotel.description}
        </p>

        <div className="text-xs text-text-muted bg-dark-bg/70 border border-dark-border rounded-xl px-3.5 py-2.5 mb-4 flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong className="text-text-primary">{strings.checkInOut}:</strong>{' '}
            {hotel.checkinTime} / {hotel.checkoutTime}
          </span>
          <span>{hotel.phone}</span>
        </div>

        <div className="mb-4 flex flex-wrap gap-1.5">
          {hotel.amenities.map((amenity) => (
            <span
              key={amenity}
              className="text-[11px] px-2.5 py-1 rounded-full bg-dark-bg border border-dark-border text-text-muted"
            >
              {amenity}
            </span>
          ))}
        </div>

        <div className="border-t border-dark-border pt-4 mb-5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-text-muted mb-2">
            {strings.roomTypesLabel}
          </div>
          <div className="space-y-2">
            {hotel.roomTypes.map((rt) => (
              <div
                key={rt.id}
                className="flex items-center justify-between text-xs bg-dark-bg/60 border border-dark-border/70 rounded-lg px-3 py-2"
              >
                <div>
                  <span className="font-semibold text-text-primary">{rt.name}</span>
                  <span className="text-text-muted ml-2">
                    ({rt.totalRooms}× • {strings.upToGuests(rt.maxGuests)})
                  </span>
                </div>
                <span className="font-semibold text-emerald-400 whitespace-nowrap">
                  {rt.basePricePerNight} {rt.currency}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onSelect(hotel)}
        className="w-full py-3 rounded-xl bg-accent hover:bg-accent/90 text-white text-sm font-semibold transition-colors shadow-lg"
      >
        {strings.startChat}
      </button>
    </article>
  );
}
