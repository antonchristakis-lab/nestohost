'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { onAuthStateChanged, signInAnonymously, type User as FirebaseUser } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import MessageBubble from './MessageBubble';
import LanguageDropdown from './LanguageDropdown';
import { GuestRequestButton } from '@/src/components/GuestRequestButton';
import { HOTEL_UI_STRINGS } from '@/lib/hotelChatStrings';
import {
  getContrastTextColor,
  normalizeHexColor,
  resolveHotelDTOForLocale,
  type HotelDTO,
} from '@/lib/hotelTypes';
import type { Locale } from '@/lib/i18n';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  toolCallsUsed?: string[];
}

interface ChatInterfaceProps {
  hotel: HotelDTO;
  language: Locale;
  onSelectLanguage: (locale: Locale) => void;
  onBack?: () => void;
  widgetMode?: boolean;
  unit?: string;
}

export default function ChatInterface({
  hotel,
  language,
  onSelectLanguage,
  onBack,
  widgetMode = false,
  unit,
}: ChatInterfaceProps) {
  const t = HOTEL_UI_STRINGS[language];
  const localizedHotel = resolveHotelDTOForLocale(hotel, language);
  const brandColor = normalizeHexColor(hotel.primaryColor);
  const brandTextColor = getContrastTextColor(brandColor);
  const welcomeMessage = t.welcome(localizedHotel);

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'assistant', content: welcomeMessage },
  ]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [quota, setQuota] = useState<{ remaining: number; limit: number } | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setFirebaseUser(user);
        setAuthReady(true);
        return;
      }
      try {
        const cred = await signInAnonymously(auth);
        setFirebaseUser(cred.user);
      } catch (err) {
        console.error('Anonymous sign-in failed:', err);
        setErrorMsg(t.errorGeneric);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, [t.errorGeneric]);

  const loadHistory = useCallback(
    async (user: FirebaseUser) => {
      try {
        const token = await user.getIdToken();
        const res = await fetch(
          `/api/chat?hotelId=${encodeURIComponent(hotel.id)}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (typeof data.remainingMessages === 'number' && typeof data.limit === 'number') {
          setQuota({ remaining: data.remainingMessages, limit: data.limit });
        }
        const stored: ChatMessage[] = Array.isArray(data?.chat?.messages)
          ? data.chat.messages
              .filter((m: any) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
              .map((m: any) => ({ role: m.role, content: m.content }))
          : [];
        if (stored.length > 0) {
          setMessages(stored);
        } else {
          setMessages([{ role: 'assistant', content: welcomeMessage }]);
        }
      } catch (err) {
        console.error('Load chat history error:', err);
      }
    },
    [hotel.id, welcomeMessage]
  );

  useEffect(() => {
    if (firebaseUser) {
      void loadHistory(firebaseUser);
    }
  }, [firebaseUser, loadHistory]);

  const handleNewChat = async () => {
    if (!window.confirm(t.clearConfirm)) return;
    setErrorMsg(null);
    setMessages([{ role: 'assistant', content: welcomeMessage }]);
    if (!firebaseUser) return;
    try {
      const token = await firebaseUser.getIdToken();
      await fetch(`/api/chat?hotelId=${encodeURIComponent(hotel.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch (err) {
      console.error('Clear chat error:', err);
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const trimmed = (textOverride ?? input).trim();
    if (!trimmed || isSending || !firebaseUser) return;

    setErrorMsg(null);
    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: trimmed }];
    setMessages(nextMessages);
    if (!textOverride) setInput('');
    setIsSending(true);

    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          hotelId: hotel.id,
          hotelSlug: hotel.slug,
          locale: language,
          greeting: welcomeMessage,
          messages: nextMessages.map((m) => ({ role: m.role, content: m.content })),
          saveHistory: true,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || t.errorGeneric);
      }

      if (typeof data.remainingMessages === 'number' && typeof data.limit === 'number') {
        setQuota({ remaining: data.remainingMessages, limit: data.limit });
      }

      const toolCallsUsed: string[] = Array.isArray(data.toolCallsUsed)
        ? data.toolCallsUsed
        : [];

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: typeof data.reply === 'string' ? data.reply : '',
          toolCallsUsed,
        },
      ]);
    } catch (err: any) {
      setErrorMsg(err?.message || t.errorGeneric);
    } finally {
      setIsSending(false);
    }
  };

  if (!authReady) {
    return (
      <div className="flex flex-col h-screen items-center justify-center bg-dark-bg text-text-primary gap-3">
        <div className="w-7 h-7 border-2 border-accent border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-text-muted">{t.connecting}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen bg-dark-bg text-text-primary">
      <header
        className="bg-dark-card border-b border-dark-border px-4 sm:px-6 py-3 shrink-0"
        style={{ borderTop: `3px solid ${brandColor}` }}
      >
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {!widgetMode && onBack && (
              <button
                type="button"
                onClick={onBack}
                className="text-xs px-3 py-1.5 rounded-lg border border-dark-border bg-dark-bg text-text-muted hover:text-text-primary hover:border-accent transition-colors whitespace-nowrap"
              >
                {t.backToHotels}
              </button>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="text-sm sm:text-base font-bold text-text-primary truncate">
                  🏨 {hotel.name}
                </h1>
                {unit && (
                  <span
                    className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border"
                    style={{
                      backgroundColor: `${brandColor}24`,
                      borderColor: `${brandColor}66`,
                      color: '#f8fafc',
                    }}
                  >
                    {unit}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-text-muted truncate">
                Check-in {hotel.checkinTime} • Check-out {hotel.checkoutTime} • {t.roomsTotal(hotel.totalRooms)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!widgetMode && quota && (
              <span className="hidden sm:inline-block text-[11px] px-2.5 py-1 rounded-full bg-dark-bg border border-dark-border text-text-muted">
                {t.quotaLabel(quota.remaining, quota.limit)}
              </span>
            )}
            {widgetMode && (
              <GuestRequestButton
                hotelSlug={hotel.slug}
                unit={unit}
                language={language}
                accentColor={brandColor}
              />
            )}
            <button
              type="button"
              onClick={() => void handleNewChat()}
              className="text-xs px-3 py-1.5 rounded-lg border border-dark-border bg-dark-bg text-text-muted hover:text-text-primary hover:border-accent transition-colors"
            >
              {t.newChat}
            </button>
            {!widgetMode && (
              <Link
                href="/admin"
                className="hidden md:inline-block text-xs px-3 py-1.5 rounded-lg border border-dark-border bg-dark-bg text-text-muted hover:text-text-primary hover:border-accent transition-colors"
              >
                {t.adminLink}
              </Link>
            )}
            <LanguageDropdown language={language} onSelectLanguage={onSelectLanguage} />
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="max-w-3xl mx-auto space-y-4">
          {messages.map((msg, idx) => (
            <div key={idx} className="space-y-1">
              <MessageBubble
                message={{ role: msg.role, content: msg.content }}
                language={language}
                accentColor={brandColor}
              />
              {msg.role === 'assistant' && msg.toolCallsUsed && msg.toolCallsUsed.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pl-1">
                  {Array.from(new Set(msg.toolCallsUsed)).map((tool) => (
                    <span
                      key={tool}
                      className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/25"
                    >
                      {tool === 'create_booking_inquiry'
                        ? `✅ ${t.toolBooking}`
                        : tool === 'create_guest_request'
                        ? `🛎️ ${t.toolRequest}`
                        : `🔍 ${t.toolAvailability}`}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}

          {isSending && (
            <div className="flex items-center gap-2 text-xs text-text-muted px-2 py-1">
              <div
                className="w-3.5 h-3.5 border-2 border-t-transparent rounded-full animate-spin"
                style={{ borderColor: brandColor, borderTopColor: 'transparent' }}
              />
              <span>{t.typing}</span>
            </div>
          )}

          {errorMsg && (
            <div className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-2.5">
              {errorMsg}
            </div>
          )}

          <div ref={endRef} />
        </div>
      </div>

      <footer className="bg-dark-card border-t border-dark-border px-4 sm:px-6 py-3 shrink-0">
        <div className="max-w-3xl mx-auto space-y-2.5">
          {messages.length <= 2 && (
            <div className="flex flex-wrap gap-1.5">
              {t.quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={isSending || !firebaseUser}
                  onClick={() => void sendMessage(prompt)}
                  className="text-[11px] px-3 py-1 rounded-full bg-dark-bg border border-dark-border text-text-muted hover:text-text-primary hover:border-accent transition-colors disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t.placeholder}
              disabled={isSending || !firebaseUser}
              className="flex-1 bg-dark-bg border border-dark-border rounded-xl px-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={isSending || !firebaseUser || !input.trim()}
              className="px-5 py-3 rounded-xl hover:opacity-90 text-sm font-semibold transition-opacity disabled:opacity-50 whitespace-nowrap"
              style={{ backgroundColor: brandColor, color: brandTextColor }}
            >
              {t.send}
            </button>
          </form>
        </div>
      </footer>
    </div>
  );
}
