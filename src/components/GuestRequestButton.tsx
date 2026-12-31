'use client';

import { useState } from 'react';
import {
  GUEST_REQUEST_CATEGORIES,
  type GuestRequestCategory,
} from '@/lib/guestRequestTypes';
import type { Locale } from '@/lib/i18n';

interface Props {
  hotelSlug: string;
  unit?: string;
  language: Locale;
}

const STRINGS: Record<
  Locale,
  {
    trigger: string;
    title: string;
    subtitle: string;
    categoryLabel: string;
    messageLabel: string;
    messagePlaceholder: string;
    unitLabel: string;
    cancel: string;
    submit: string;
    sending: string;
    success: (code: string) => string;
    categories: Record<GuestRequestCategory, string>;
  }
> = {
  el: {
    trigger: '🛎️ Αίτημα',
    title: 'Νέο Αίτημα Επισκέπτη',
    subtitle: 'Θα σταλεί άμεσα στην ομάδα του καταλύματος.',
    categoryLabel: 'Κατηγορία',
    messageLabel: 'Περιγραφή αιτήματος',
    messagePlaceholder: 'π.χ. Χρειαζόμαστε επιπλέον πετσέτες ή έλεγχο κλιματιστικού...',
    unitLabel: 'Μονάδα / Δωμάτιο',
    cancel: 'Κλείσιμο',
    submit: 'Αποστολή αιτήματος',
    sending: 'Αποστολή...',
    success: (code) => `Το αίτημά σας καταχωρήθηκε με κωδικό ${code}.`,
    categories: {
      HOUSEKEEPING: 'Καθαριότητα',
      MAINTENANCE: 'Συντήρηση',
      RECEPTION: 'Ρεσεψιόν',
      OTHER: 'Άλλο',
    },
  },
  en: {
    trigger: '🛎️ Request',
    title: 'New Guest Request',
    subtitle: 'Sent directly to the property team.',
    categoryLabel: 'Category',
    messageLabel: 'Request details',
    messagePlaceholder: 'e.g. Extra towels needed or A/C check...',
    unitLabel: 'Unit / Room',
    cancel: 'Close',
    submit: 'Submit request',
    sending: 'Sending...',
    success: (code) => `Your request was recorded with code ${code}.`,
    categories: {
      HOUSEKEEPING: 'Housekeeping',
      MAINTENANCE: 'Maintenance',
      RECEPTION: 'Reception',
      OTHER: 'Other',
    },
  },
  sv: {
    trigger: '🛎️ Förfrågan',
    title: 'Ny gästförfrågan',
    subtitle: 'Skickas direkt till boendets personal.',
    categoryLabel: 'Kategori',
    messageLabel: 'Beskrivning',
    messagePlaceholder: 't.ex. Extra handdukar eller kontroll av AC...',
    unitLabel: 'Rum / Enhet',
    cancel: 'Stäng',
    submit: 'Skicka',
    sending: 'Skickar...',
    success: (code) => `Din förfrågan registrerades med kod ${code}.`,
    categories: {
      HOUSEKEEPING: 'Städning',
      MAINTENANCE: 'Underhåll',
      RECEPTION: 'Reception',
      OTHER: 'Övrigt',
    },
  },
  de: {
    trigger: '🛎️ Anfrage',
    title: 'Neue Gästeanfrage',
    subtitle: 'Wird direkt an das Team weitergeleitet.',
    categoryLabel: 'Kategorie',
    messageLabel: 'Beschreibung',
    messagePlaceholder: 'z.B. Zusätzliche Handtücher oder Klimaanlagen-Check...',
    unitLabel: 'Zimmer / Einheit',
    cancel: 'Schließen',
    submit: 'Absenden',
    sending: 'Senden...',
    success: (code) => `Ihre Anfrage wurde mit dem Code ${code} gespeichert.`,
    categories: {
      HOUSEKEEPING: 'Reinigung',
      MAINTENANCE: 'Wartung',
      RECEPTION: 'Rezeption',
      OTHER: 'Sonstiges',
    },
  },
};

export function GuestRequestButton({ hotelSlug, unit, language }: Props) {
  const t = STRINGS[language];
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<GuestRequestCategory>('HOUSEKEEPING');
  const [unitInput, setUnitInput] = useState(unit ?? '');
  const [message, setMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successCode, setSuccessCode] = useState<string | null>(null);

  const handleOpen = () => {
    setError(null);
    setSuccessCode(null);
    setUnitInput((prev) => prev || unit || '');
    setOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = message.trim();
    if (!trimmed) return;
    setIsSending(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/widget/${encodeURIComponent(hotelSlug)}/requests`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category,
            message: trimmed,
            ...(unitInput.trim() ? { unit: unitInput.trim() } : {}),
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setSuccessCode(data?.request?.id ?? 'OK');
      setMessage('');
    } catch (err: any) {
      setError(err?.message || 'Error');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className="text-xs px-3 py-1.5 rounded-lg border border-accent/40 bg-accent/15 text-rose-200 hover:bg-accent/25 transition-colors whitespace-nowrap"
      >
        {t.trigger}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-dark-card border border-dark-border rounded-2xl p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-text-primary">{t.title}</h2>
                <p className="text-xs text-text-muted mt-0.5">{t.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-text-muted hover:text-text-primary text-sm px-2 py-1"
              >
                ✕
              </button>
            </div>

            {successCode ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 break-all">
                  ✅ {t.success(successCode)}
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="w-full py-2 rounded-lg bg-white text-[#0B0B0F] text-xs font-bold hover:bg-gray-200"
                >
                  {t.cancel}
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-text-muted mb-1">{t.categoryLabel}</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as GuestRequestCategory)}
                      className="w-full bg-dark-bg border border-dark-border rounded-lg px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-accent"
                    >
                      {GUEST_REQUEST_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {t.categories[cat]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-text-muted mb-1">{t.unitLabel}</label>
                    <input
                      type="text"
                      maxLength={40}
                      value={unitInput}
                      onChange={(e) => setUnitInput(e.target.value)}
                      placeholder="π.χ. 101"
                      className="w-full bg-dark-bg border border-dark-border rounded-lg px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-accent"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-text-muted mb-1">{t.messageLabel} *</label>
                  <textarea
                    rows={3}
                    required
                    maxLength={1000}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={t.messagePlaceholder}
                    className="w-full bg-dark-bg border border-dark-border rounded-lg px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>

                {error && (
                  <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                    {error}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="px-3.5 py-2 rounded-lg border border-dark-border bg-dark-bg text-xs text-text-muted hover:text-text-primary"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={isSending || !message.trim()}
                    className="px-4 py-2 rounded-lg bg-white text-[#0B0B0F] text-xs font-bold hover:bg-gray-200 disabled:opacity-50"
                  >
                    {isSending ? t.sending : t.submit}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
