'use client';

import { useState } from 'react';
import ChatInterface from '@/components/ChatInterface';
import { DEFAULT_LOCALE, isLocale, type Locale } from '@/lib/i18n';
import type { HotelDTO } from '@/lib/hotelTypes';

interface WidgetChatClientProps {
  hotel: HotelDTO;
  initialLang?: string;
}

export function WidgetChatClient({ hotel, initialLang }: WidgetChatClientProps) {
  const [language, setLanguage] = useState<Locale>(
    initialLang && isLocale(initialLang) ? initialLang : DEFAULT_LOCALE
  );

  return (
    <div className="w-full h-screen overflow-hidden bg-dark-bg text-text-primary">
      <ChatInterface
        hotel={hotel}
        language={language}
        onSelectLanguage={setLanguage}
        widgetMode
      />
    </div>
  );
}
