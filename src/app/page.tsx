'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import ChatInterface from '@/components/ChatInterface';
import LanguageDropdown from '@/components/LanguageDropdown';
import { HotelCard } from '@/src/components/HotelCard';
import { DEFAULT_LOCALE, Locale } from '@/lib/i18n';
import { HOTEL_UI_STRINGS } from '@/lib/hotelChatStrings';
import { resolveHotelDTOForLocale, type HotelDTO } from '@/lib/hotelTypes';

export default function Home() {
  const [language, setLanguage] = useState<Locale>(DEFAULT_LOCALE);
  const [hotels, setHotels] = useState<HotelDTO[]>([]);
  const [selectedHotel, setSelectedHotel] = useState<HotelDTO | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const t = HOTEL_UI_STRINGS[language];

  const loadHotels = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/hotels', { cache: 'no-store' });
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        throw new Error(payload.error || `HTTP ${res.status}`);
      }
      const data = await res.json();
      setHotels(Array.isArray(data.hotels) ? data.hotels : []);
    } catch (err: any) {
      setError(err?.message || 'Unexpected error');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHotels();
  }, [loadHotels]);

  if (selectedHotel) {
    return (
      <main className="min-h-screen bg-dark-bg text-text-primary flex flex-col">
        <ChatInterface
          hotel={selectedHotel}
          language={language}
          onSelectLanguage={setLanguage}
          onBack={() => setSelectedHotel(null)}
        />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-dark-bg text-text-primary flex flex-col">
      <header className="border-b border-dark-border bg-dark-card/80 backdrop-blur sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-accent/20 border border-accent/40 flex items-center justify-center text-lg">
              🏨
            </div>
            <div>
              <div className="text-sm font-bold tracking-wide text-text-primary">NestoHost</div>
              <div className="text-[11px] text-text-muted">Hotel AI Concierge Demo</div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="text-xs px-3 py-1.5 rounded-lg border border-dark-border bg-dark-bg text-text-muted hover:text-text-primary hover:border-accent transition-colors"
            >
              {t.adminLink}
            </Link>
            <LanguageDropdown language={language} onSelectLanguage={setLanguage} />
          </div>
        </div>
      </header>

      <section className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 flex-1">
        <div className="max-w-3xl mb-10">
          <span className="inline-block text-[11px] font-semibold tracking-wider px-3 py-1 rounded-full bg-accent/15 text-accent border border-accent/30 mb-4">
            {t.badge}
          </span>
          <h1 className="text-2xl sm:text-4xl font-bold text-text-primary leading-tight mb-3">
            {t.heroTitle}
          </h1>
          <p className="text-sm sm:text-base text-text-muted leading-relaxed">
            {t.heroSubtitle}
          </p>
        </div>

        {isLoading ? (
          <div className="flex items-center gap-3 text-sm text-text-muted py-12">
            <div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
            <span>{t.loading}</span>
          </div>
        ) : error ? (
          <div className="bg-dark-card border border-red-500/40 rounded-2xl p-6 max-w-xl">
            <h2 className="text-sm font-semibold text-red-300 mb-1">{t.errorTitle}</h2>
            <p className="text-xs text-text-muted mb-4">{error}</p>
            <button
              type="button"
              onClick={() => void loadHotels()}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-accent text-white hover:bg-accent/90 transition-colors"
            >
              {t.retry}
            </button>
          </div>
        ) : hotels.length === 0 ? (
          <div className="bg-dark-card border border-dark-border rounded-2xl p-8 text-center text-sm text-text-muted">
            {t.empty}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {hotels.map((hotel) => (
              <HotelCard
                key={hotel.id}
                hotel={resolveHotelDTOForLocale(hotel, language)}
                strings={t}
                onSelect={() => setSelectedHotel(hotel)}
              />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

