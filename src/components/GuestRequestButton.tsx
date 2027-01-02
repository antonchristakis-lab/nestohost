'use client';

import { useState } from 'react';
import {
  GUEST_REQUEST_CATEGORIES,
  GUEST_REQUEST_CATEGORY_LABELS_BY_LOCALE,
  type GuestRequestCategory,
} from '@/lib/guestRequestTypes';
import { getContrastTextColor, normalizeHexColor } from '@/lib/hotelTypes';
import type { Locale } from '@/lib/i18n';

interface Props {
  hotelSlug: string;
  unit?: string;
  language: Locale;
  accentColor?: string;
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
    unitPlaceholder: string;
    cancel: string;
    submit: string;
    sending: string;
    success: (code: string) => string;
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
    unitPlaceholder: 'π.χ. 101',
    cancel: 'Κλείσιμο',
    submit: 'Αποστολή αιτήματος',
    sending: 'Αποστολή...',
    success: (code) => `Το αίτημά σας καταχωρήθηκε με κωδικό ${code}.`,
  },
  en: {
    trigger: '🛎️ Request',
    title: 'New Guest Request',
    subtitle: 'Sent directly to the property team.',
    categoryLabel: 'Category',
    messageLabel: 'Request details',
    messagePlaceholder: 'e.g. Extra towels needed or A/C check...',
    unitLabel: 'Unit / Room',
    unitPlaceholder: 'e.g. 101',
    cancel: 'Close',
    submit: 'Submit request',
    sending: 'Sending...',
    success: (code) => `Your request was recorded with code ${code}.`,
  },
  de: {
    trigger: '🛎️ Anfrage',
    title: 'Neue Gästeanfrage',
    subtitle: 'Wird direkt an das Team weitergeleitet.',
    categoryLabel: 'Kategorie',
    messageLabel: 'Beschreibung',
    messagePlaceholder: 'z.B. Zusätzliche Handtücher oder Klimaanlagen-Check...',
    unitLabel: 'Zimmer / Einheit',
    unitPlaceholder: 'z.B. 101',
    cancel: 'Schließen',
    submit: 'Absenden',
    sending: 'Senden...',
    success: (code) => `Ihre Anfrage wurde mit dem Code ${code} gespeichert.`,
  },
  it: {
    trigger: '🛎️ Richiesta',
    title: 'Nuova Richiesta Ospite',
    subtitle: 'Inviata direttamente al team della struttura.',
    categoryLabel: 'Categoria',
    messageLabel: 'Dettagli richiesta',
    messagePlaceholder: 'es. Asciugamani extra o controllo aria condizionata...',
    unitLabel: 'Unità / Camera',
    unitPlaceholder: 'es. 101',
    cancel: 'Chiudi',
    submit: 'Invia richiesta',
    sending: 'Invio...',
    success: (code) => `La tua richiesta è stata registrata con codice ${code}.`,
  },
  es: {
    trigger: '🛎️ Solicitud',
    title: 'Nueva Solicitud de Huésped',
    subtitle: 'Enviada directamente al equipo del alojamiento.',
    categoryLabel: 'Categoría',
    messageLabel: 'Descripción',
    messagePlaceholder: 'ej. Toallas adicionales o revisión del aire acondicionado...',
    unitLabel: 'Habitación / Unidad',
    unitPlaceholder: 'ej. 101',
    cancel: 'Cerrar',
    submit: 'Enviar solicitud',
    sending: 'Enviando...',
    success: (code) => `Tu solicitud se ha registrado con el código ${code}.`,
  },
  pt: {
    trigger: '🛎️ Pedido',
    title: 'Novo Pedido de Hóspede',
    subtitle: 'Enviado diretamente para a equipa do alojamento.',
    categoryLabel: 'Categoria',
    messageLabel: 'Descrição do pedido',
    messagePlaceholder: 'ex. Toalhas extra ou verificação do ar condicionado...',
    unitLabel: 'Unidade / Quarto',
    unitPlaceholder: 'ex. 101',
    cancel: 'Fechar',
    submit: 'Enviar pedido',
    sending: 'A enviar...',
    success: (code) => `O seu pedido foi registado com o código ${code}.`,
  },
  fr: {
    trigger: '🛎️ Demande',
    title: 'Nouvelle Demande Client',
    subtitle: "Envoyée directement à l'équipe de l'établissement.",
    categoryLabel: 'Catégorie',
    messageLabel: 'Détails de la demande',
    messagePlaceholder: 'ex. Serviettes supplémentaires ou vérification de la climatisation...',
    unitLabel: 'Unité / Chambre',
    unitPlaceholder: 'ex. 101',
    cancel: 'Fermer',
    submit: 'Envoyer la demande',
    sending: 'Envoi...',
    success: (code) => `Votre demande a été enregistrée avec le code ${code}.`,
  },
  hr: {
    trigger: '🛎️ Zahtjev',
    title: 'Novi Zahtjev Gosta',
    subtitle: 'Šalje se izravno osoblju objekta.',
    categoryLabel: 'Kategorija',
    messageLabel: 'Opis zahtjeva',
    messagePlaceholder: 'npr. Dodatni ručnici ili provjera klima uređaja...',
    unitLabel: 'Jedinica / Soba',
    unitPlaceholder: 'npr. 101',
    cancel: 'Zatvori',
    submit: 'Pošalji zahtjev',
    sending: 'Slanje...',
    success: (code) => `Vaš zahtjev je zabilježen pod šifrom ${code}.`,
  },
  sr: {
    trigger: '🛎️ Zahtev',
    title: 'Novi Zahtev Gosta',
    subtitle: 'Šalje se direktno osoblju objekta.',
    categoryLabel: 'Kategorija',
    messageLabel: 'Opis zahteva',
    messagePlaceholder: 'npr. Dodatni peškiri ili provera klima uređaja...',
    unitLabel: 'Jedinica / Soba',
    unitPlaceholder: 'npr. 101',
    cancel: 'Zatvori',
    submit: 'Pošalji zahtev',
    sending: 'Slanje...',
    success: (code) => `Vaš zahtev je zabeležen pod šifrom ${code}.`,
  },
};

export function GuestRequestButton({ hotelSlug, unit, language, accentColor }: Props) {
  const t = STRINGS[language];
  const brandColor = normalizeHexColor(accentColor);
  const contrastText = getContrastTextColor(brandColor);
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
        className="text-xs px-3 py-1.5 rounded-lg border font-medium hover:opacity-90 transition-opacity whitespace-nowrap"
        style={{
          backgroundColor: `${brandColor}24`,
          borderColor: `${brandColor}66`,
          color: '#f8fafc',
        }}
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
                          {GUEST_REQUEST_CATEGORY_LABELS_BY_LOCALE[language][cat]}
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
                      placeholder={t.unitPlaceholder}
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
                    className="px-4 py-2 rounded-lg text-xs font-bold hover:opacity-90 transition-opacity disabled:opacity-50"
                    style={{ backgroundColor: brandColor, color: contrastText }}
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
