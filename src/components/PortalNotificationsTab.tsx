'use client';

import { useEffect, useState } from 'react';
import {
  normalizeNotificationChannel,
  type NotificationChannel,
} from '@/lib/notificationTypes';
import type { AdminHotel } from './AdminHotelsTab';

interface Props {
  hotel: AdminHotel;
  idToken: string;
  onSaved: () => Promise<void>;
  onToast: (msg: string) => void;
}

interface ChannelOption {
  value: NotificationChannel;
  label: string;
  icon: string;
  description: string;
}

interface TestResultState {
  kind: 'success' | 'warning' | 'error';
  title: string;
  details: string[];
}

const CHANNEL_OPTIONS: ChannelOption[] = [
  {
    value: 'TELEGRAM',
    label: 'Telegram',
    icon: '✈️',
    description: 'Άμεσες ειδοποιήσεις μέσω @nestohost_bot στο Telegram.',
  },
  {
    value: 'WHATSAPP',
    label: 'WhatsApp',
    icon: '💬',
    description: 'Άμεσες ειδοποιήσεις στον αριθμό WhatsApp σας (Meta Cloud API).',
  },
  {
    value: 'BOTH',
    label: 'Και τα δύο',
    icon: '📲',
    description: 'Αποστολή ειδοποίησης ταυτόχρονα σε Telegram και WhatsApp.',
  },
  {
    value: 'NONE',
    label: 'Καμία',
    icon: '🔕',
    description: 'Προσωρινή απενεργοποίηση ειδοποιήσεων (παραμένουν στο Portal).',
  },
];

export function PortalNotificationsTab({ hotel, idToken, onSaved, onToast }: Props) {
  const [channel, setChannel] = useState<NotificationChannel>(() =>
    normalizeNotificationChannel(hotel.notificationChannel)
  );
  const [telegramChatId, setTelegramChatId] = useState(hotel.telegramChatId ?? '');
  const [whatsappPhone, setWhatsappPhone] = useState(hotel.whatsappPhone ?? '');
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<TestResultState | null>(null);

  useEffect(() => {
    setChannel(normalizeNotificationChannel(hotel.notificationChannel));
    setTelegramChatId(hotel.telegramChatId ?? '');
    setWhatsappPhone(hotel.whatsappPhone ?? '');
    setError(null);
    setTestResult(null);
  }, [hotel.id, hotel.notificationChannel, hotel.telegramChatId, hotel.whatsappPhone]);

  const showTelegramFields = channel === 'TELEGRAM' || channel === 'BOTH';
  const showWhatsappFields = channel === 'WHATSAPP' || channel === 'BOTH';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setTestResult(null);
    setIsSaving(true);
    try {
      const res = await fetch(
        `/api/portal/hotels/${encodeURIComponent(hotel.id)}/notifications`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + idToken,
          },
          body: JSON.stringify({
            notificationChannel: channel,
            telegramChatId: telegramChatId.trim() || null,
            whatsappPhone: whatsappPhone.trim() || null,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      await onSaved();
      onToast('Οι ρυθμίσεις ειδοποιήσεων αποθηκεύτηκαν!');
    } catch (err: any) {
      setError(err?.message || 'Σφάλμα αποθήκευσης ρυθμίσεων ειδοποιήσεων.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendTest = async () => {
    setError(null);
    setTestResult(null);
    setIsTesting(true);
    try {
      const res = await fetch(
        `/api/portal/hotels/${encodeURIComponent(hotel.id)}/notifications/test`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + idToken,
          },
          body: JSON.stringify({
            notificationChannel: channel,
            telegramChatId: telegramChatId.trim() || null,
            whatsappPhone: whatsappPhone.trim() || null,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTestResult({
          kind: 'error',
          title: 'Αδυναμία αποστολής δοκιμαστικής ειδοποίησης',
          details: [data.error || `HTTP ${res.status}`],
        });
        return;
      }

      const tg = data.result?.telegram;
      const wa = data.result?.whatsapp;
      const details: string[] = [];
      let allOk = true;
      let anyOk = false;

      if (tg?.attempted) {
        if (tg.ok) {
          anyOk = true;
          details.push('✅ Telegram: Η δοκιμαστική ειδοποίηση στάλθηκε επιτυχώς.');
        } else {
          allOk = false;
          details.push(`❌ Telegram: ${tg.reason || 'Αποτυχία αποστολής.'}`);
        }
      }
      if (wa?.attempted) {
        if (wa.ok) {
          anyOk = true;
          details.push('✅ WhatsApp: Η δοκιμαστική ειδοποίηση στάλθηκε επιτυχώς.');
        } else {
          allOk = false;
          details.push(`❌ WhatsApp: ${wa.reason || 'Αποτυχία αποστολής.'}`);
        }
      }

      if (anyOk && allOk) {
        setTestResult({
          kind: 'success',
          title: 'Η δοκιμαστική ειδοποίηση στάλθηκε!',
          details,
        });
        onToast('Η δοκιμαστική ειδοποίηση στάλθηκε επιτυχώς!');
      } else if (anyOk) {
        setTestResult({
          kind: 'warning',
          title: 'Μερική επιτυχία αποστολής',
          details,
        });
      } else {
        setTestResult({
          kind: 'error',
          title: 'Η δοκιμαστική ειδοποίηση δεν στάλθηκε',
          details: details.length > 0 ? details : ['Ελέγξτε τις ρυθμίσεις και τα API keys.'],
        });
      }
    } catch (err: any) {
      setTestResult({
        kind: 'error',
        title: 'Σφάλμα δικτύου',
        details: [err?.message || 'Δεν ήταν δυνατή η επικοινωνία με το server.'],
      });
    } finally {
      setIsTesting(false);
    }
  };

  const inputClass =
    'w-full bg-dark-bg border border-dark-border rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent';
  const labelClass = 'block text-xs font-medium text-text-muted mb-1';

  return (
    <div className="space-y-6">
      <div className="bg-dark-card border border-dark-border rounded-xl p-6 shadow-xl space-y-6">
        <div>
          <h2 className="text-base font-bold text-text-primary">
            🔔 Ρυθμίσεις Ειδοποιήσεων — {hotel.name}
          </h2>
          <p className="text-xs text-text-muted mt-1">
            Επιλέξτε πώς θέλετε να ενημερώνεστε άμεσα για νέα αιτήματα κρατήσεων και αιτήματα επισκεπτών.
          </p>
        </div>

        {error && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
            {error}
          </div>
        )}

        {testResult && (
          <div
            className={`rounded-lg border px-4 py-3 text-xs space-y-1.5 ${
              testResult.kind === 'success'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                : testResult.kind === 'warning'
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                : 'border-red-500/40 bg-red-500/10 text-red-200'
            }`}
          >
            <div className="font-semibold">{testResult.title}</div>
            <ul className="space-y-0.5 text-[11px]">
              {testResult.details.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>
        )}

        <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
          <div>
            <label className="block text-xs font-semibold text-text-primary mb-2.5">
              Κανάλι Ειδοποιήσεων
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {CHANNEL_OPTIONS.map((option) => {
                const selected = channel === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      setChannel(option.value);
                      setError(null);
                      setTestResult(null);
                    }}
                    className={`text-left rounded-xl border p-4 transition-colors ${
                      selected
                        ? 'border-accent bg-accent/15 text-text-primary'
                        : 'border-dark-border bg-dark-bg/60 text-text-muted hover:border-accent/50 hover:text-text-primary'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-sm font-bold text-text-primary">
                        {option.icon} {option.label}
                      </span>
                      <span
                        className={`w-4 h-4 rounded-full border flex items-center justify-center text-[10px] ${
                          selected
                            ? 'border-accent bg-accent text-white'
                            : 'border-dark-border bg-dark-bg'
                        }`}
                      >
                        {selected ? '✓' : ''}
                      </span>
                    </div>
                    <p className="text-[11px] leading-snug text-text-muted">
                      {option.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {showTelegramFields && (
            <div className="rounded-xl border border-dark-border bg-dark-bg/50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-text-primary">✈️ Ρυθμίσεις Telegram</h3>
                <a
                  href="https://t.me/nestohost_bot"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-medium text-accent hover:underline"
                >
                  Άνοιγμα @nestohost_bot ↗
                </a>
              </div>
              <div>
                <label htmlFor="telegram-chat-id" className={labelClass}>
                  Telegram Chat ID
                </label>
                <input
                  id="telegram-chat-id"
                  type="text"
                  value={telegramChatId}
                  onChange={(e) => setTelegramChatId(e.target.value)}
                  placeholder="π.χ. 123456789 ή -1001234567890"
                  className={`${inputClass} font-mono sm:max-w-md`}
                />
              </div>
              <div className="rounded-lg border border-dark-border bg-dark-card/70 p-3 text-[11px] text-text-muted space-y-1">
                <div className="font-semibold text-text-primary">
                  Πώς να βρείτε το Telegram Chat ID σας:
                </div>
                <ol className="list-decimal list-inside space-y-0.5">
                  <li>
                    Ανοίξτε το{' '}
                    <span className="font-mono text-text-primary">@nestohost_bot</span> στο Telegram και πατήστε{' '}
                    <strong>Start</strong>.
                  </li>
                  <li>
                    Μπορείτε επίσης να προσθέσετε το{' '}
                    <span className="font-mono text-text-primary">@nestohost_bot</span> σε ένα group της ομάδας σας.
                  </li>
                  <li>
                    Επικολλήστε παραπάνω το Chat ID (π.χ. από bot όπως το{' '}
                    <span className="font-mono">@userinfobot</span>). Αν μείνει κενό, χρησιμοποιείται το προεπιλεγμένο Chat ID συστήματος.
                  </li>
                </ol>
              </div>
            </div>
          )}

          {showWhatsappFields && (
            <div className="rounded-xl border border-dark-border bg-dark-bg/50 p-4 space-y-3">
              <h3 className="text-sm font-bold text-text-primary">💬 Ρυθμίσεις WhatsApp</h3>
              <div>
                <label htmlFor="whatsapp-phone" className={labelClass}>
                  WhatsApp Τηλέφωνο (διεθνής μορφή)
                </label>
                <input
                  id="whatsapp-phone"
                  type="tel"
                  value={whatsappPhone}
                  onChange={(e) => setWhatsappPhone(e.target.value)}
                  placeholder="+306912345678"
                  className={`${inputClass} font-mono sm:max-w-md`}
                />
                <p className="text-[11px] text-text-muted mt-1.5">
                  Συμπληρώστε τον αριθμό σε διεθνή μορφή E.164 με κωδικό χώρας (π.χ.{' '}
                  <span className="font-mono text-text-primary">+306912345678</span>). Οι αποστολές γίνονται μέσω Meta WhatsApp Cloud API.
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-dark-border">
            <button
              type="button"
              disabled={isTesting || channel === 'NONE'}
              onClick={() => void handleSendTest()}
              className="px-4 py-2 text-xs font-semibold rounded-lg border border-dark-border bg-dark-bg text-text-primary hover:border-accent transition-colors disabled:opacity-50"
            >
              {isTesting ? 'Αποστολή δοκιμής...' : '🧪 Αποστολή Δοκιμής'}
            </button>

            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 rounded-lg bg-accent hover:bg-accent/90 text-white text-sm font-semibold transition-colors disabled:opacity-50"
            >
              {isSaving ? 'Αποθήκευση...' : 'Αποθήκευση Ρυθμίσεων'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
