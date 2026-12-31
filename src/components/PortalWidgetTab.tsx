'use client';

import { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import type { AdminHotel } from './AdminHotelsTab';

interface Props {
  hotel: AdminHotel;
  onToast: (msg: string) => void;
}

function sanitizeFileSegment(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/gi, '-')
    .replace(/^-+|-+$/g, '');
}

export function PortalWidgetTab({ hotel, onToast }: Props) {
  const [origin, setOrigin] = useState('');
  const [accentColor, setAccentColor] = useState('#9D174D');
  const [unit, setUnit] = useState('');
  const [qrPreviewDataUrl, setQrPreviewDataUrl] = useState<string>('');
  const [isGeneratingQr, setIsGeneratingQr] = useState(false);
  const [isDownloadingQr, setIsDownloadingQr] = useState(false);
  const [copied, setCopied] = useState<'snippet' | 'url' | 'qr-url' | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const widgetPath = `/widget/${encodeURIComponent(hotel.slug)}`;
  const fullWidgetUrl = origin ? `${origin}${widgetPath}` : widgetPath;
  const embedSrc = origin ? `${origin}/embed.js` : '/embed.js';
  const embedSnippet = `<script src="${embedSrc}" data-hotel="${hotel.slug}" data-color="${accentColor}" async></script>`;

  const trimmedUnit = unit.trim();
  const qrBaseUrl = `${origin || 'https://nestohost.com'}${widgetPath}`;
  const qrUrl = trimmedUnit
    ? `${qrBaseUrl}?unit=${encodeURIComponent(trimmedUnit)}`
    : qrBaseUrl;

  useEffect(() => {
    let cancelled = false;
    setIsGeneratingQr(true);
    QRCode.toDataURL(qrUrl, {
      width: 512,
      margin: 3,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#FFFFFF' },
    })
      .then((dataUrl) => {
        if (!cancelled) setQrPreviewDataUrl(dataUrl);
      })
      .catch((err) => {
        console.error('QR generation failed:', err);
        if (!cancelled) setQrPreviewDataUrl('');
      })
      .finally(() => {
        if (!cancelled) setIsGeneratingQr(false);
      });
    return () => {
      cancelled = true;
    };
  }, [qrUrl]);

  const handleDownloadQrPng = async () => {
    setIsDownloadingQr(true);
    try {
      const highResDataUrl = await QRCode.toDataURL(qrUrl, {
        width: 1024,
        margin: 4,
        errorCorrectionLevel: 'H',
        color: { dark: '#000000', light: '#FFFFFF' },
      });
      const safeSlug = sanitizeFileSegment(hotel.slug) || 'hotel';
      const safeUnit = trimmedUnit ? `-${sanitizeFileSegment(trimmedUnit) || 'unit'}` : '';
      const link = document.createElement('a');
      link.href = highResDataUrl;
      link.download = `qr-${safeSlug}${safeUnit}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      onToast('Το QR Code (PNG 1024×1024) κατέβηκε επιτυχώς!');
    } catch (err) {
      console.error('QR download failed:', err);
      onToast('Αποτυχία δημιουργίας αρχείου PNG.');
    } finally {
      setIsDownloadingQr(false);
    }
  };

  const copyText = async (value: string, kind: 'snippet' | 'url' | 'qr-url') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      onToast(
        kind === 'snippet'
          ? 'Ο κώδικας embed αντιγράφηκε στο πρόχειρο!'
          : 'Το URL αντιγράφηκε στο πρόχειρο!'
      );
      setTimeout(() => setCopied(null), 2000);
    } catch {
      onToast('Αποτυχία αυτόματης αντιγραφής — αντιγράψτε το κείμενο χειροκίνητα.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-dark-card border border-dark-border rounded-xl p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-text-primary">
              🧩 AI Concierge Widget — {hotel.name}
            </h2>
            <p className="text-xs text-text-muted mt-1">
              Ενσωματώστε το chat assistant στην ιστοσελίδα του ξενοδοχείου σας με μία γραμμή κώδικα.
            </p>
          </div>
          <span
            className={`text-xs font-semibold px-3 py-1 rounded-full border ${
              hotel.isActive
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
            }`}
          >
            {hotel.isActive ? 'Ενεργό' : 'Ανενεργό'}
          </span>
        </div>

        {!hotel.isActive && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            Το ξενοδοχείο είναι αυτή τη στιγμή <strong>ανενεργό</strong>. Όσο παραμένει ανενεργό, το{' '}
            <span className="font-mono">{widgetPath}</span> επιστρέφει σελίδα 404. Επικοινωνήστε με τον
            διαχειριστή για ενεργοποίηση.
          </div>
        )}

        <div className="bg-dark-bg/70 border border-dark-border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] uppercase tracking-wider text-text-muted mb-1">
              URL Προεπισκόπησης
            </div>
            <div className="text-xs font-mono text-text-primary break-all">{fullWidgetUrl}</div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void copyText(fullWidgetUrl, 'url')}
              className="px-3 py-1.5 text-xs rounded-lg border border-dark-border bg-dark-card text-text-primary hover:border-accent transition-colors"
            >
              {copied === 'url' ? '✓ Αντιγράφηκε' : 'Αντιγραφή Link'}
            </button>
            {hotel.isActive && (
              <a
                href={widgetPath}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-accent hover:bg-accent/90 text-white transition-colors"
              >
                Άνοιγμα Προεπισκόπησης ↗
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="bg-dark-card border border-dark-border rounded-xl p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-text-primary">Κώδικας Ενσωμάτωσης (Embed Snippet)</h3>
          <label className="flex items-center gap-2 text-xs text-text-muted">
            <span>Χρώμα κουμπιού:</span>
            <input
              type="color"
              value={accentColor}
              onChange={(e) => setAccentColor(e.target.value)}
              className="w-7 h-7 rounded border border-dark-border bg-dark-bg cursor-pointer"
            />
            <span className="font-mono text-text-primary">{accentColor}</span>
          </label>
        </div>

        <pre className="bg-dark-bg border border-dark-border rounded-xl p-4 text-xs font-mono text-emerald-300 overflow-x-auto whitespace-pre-wrap break-all">
          {embedSnippet}
        </pre>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-text-muted">
            Επικολλήστε το snippet λίγο πριν το <span className="font-mono">&lt;/body&gt;</span> στην ιστοσελίδα σας.
          </p>
          <button
            type="button"
            onClick={() => void copyText(embedSnippet, 'snippet')}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-accent hover:bg-accent/90 text-white transition-colors"
          >
            {copied === 'snippet' ? '✓ Αντιγράφηκε!' : '📋 Αντιγραφή Embed Code'}
          </button>
        </div>
      </div>

      {/* QR Code Card (generated locally in browser) */}
      <div className="bg-dark-card border border-dark-border rounded-xl p-6 shadow-xl space-y-5">
        <div>
          <h3 className="text-sm font-bold text-text-primary">
            📱 QR Code για Δωμάτια / Ρεσεψιόν
          </h3>
          <p className="text-xs text-text-muted mt-1">
            Παράγεται τοπικά στον browser (χωρίς εξωτερικά API). Εκτυπώστε το για το lobby, τη ρεσεψιόν ή κάθε δωμάτιο ξεχωριστά.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[auto,1fr] gap-6 items-start">
          {/* Live Preview */}
          <div className="flex flex-col items-center gap-2">
            <div className="bg-white p-3 rounded-xl border border-dark-border shadow-md w-52 h-52 flex items-center justify-center">
              {qrPreviewDataUrl ? (
                <img
                  src={qrPreviewDataUrl}
                  alt={`QR Code για ${hotel.name}${trimmedUnit ? ` (${trimmedUnit})` : ''}`}
                  className="w-full h-full object-contain"
                />
              ) : (
                <span className="text-xs text-gray-500">
                  {isGeneratingQr ? 'Δημιουργία QR...' : 'Μη διαθέσιμο'}
                </span>
              )}
            </div>
            <span className="text-[11px] text-text-muted">
              {trimmedUnit ? `Μονάδα: ${trimmedUnit}` : 'Γενικό QR ξενοδοχείου'}
            </span>
          </div>

          {/* Controls & Actions */}
          <div className="space-y-4 min-w-0">
            <div>
              <label className="block text-xs text-text-muted mb-1">
                Αριθμός Δωματίου / Μονάδας (προαιρετικό)
              </label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="π.χ. 101, Villa-A"
                className="w-full sm:max-w-xs bg-dark-bg border border-dark-border rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
              />
            </div>

            <div className="bg-dark-bg/70 border border-dark-border rounded-xl p-3.5 space-y-1">
              <div className="text-[11px] uppercase tracking-wider text-text-muted">
                URL που κωδικοποιεί το QR
              </div>
              <div className="text-xs font-mono text-emerald-300 break-all">{qrUrl}</div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void copyText(qrUrl, 'qr-url')}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-dark-border bg-dark-bg text-text-primary hover:border-accent transition-colors"
              >
                {copied === 'qr-url' ? '✓ Αντιγράφηκε!' : '📋 Αντιγραφή URL'}
              </button>
              <button
                type="button"
                disabled={!qrPreviewDataUrl || isDownloadingQr}
                onClick={() => void handleDownloadQrPng()}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-white hover:bg-gray-200 text-[#0B0B0F] shadow-sm transition-colors disabled:opacity-50"
              >
                {isDownloadingQr ? 'Προετοιμασία PNG...' : '⬇️ Λήψη QR (PNG)'}
              </button>
            </div>

            <p className="text-[11px] text-text-muted">
              Το αρχείο PNG εξάγεται σε ανάλυση 1024×1024 px με υψηλό error correction (H), κατάλληλο για εκτύπωση.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
