'use client';

import { useState, useEffect } from 'react';
import type { AdminHotel } from './AdminHotelsTab';

interface Props {
  hotel: AdminHotel;
  onToast: (msg: string) => void;
}

export function PortalWidgetTab({ hotel, onToast }: Props) {
  const [origin, setOrigin] = useState('');
  const [accentColor, setAccentColor] = useState('#9D174D');
  const [copied, setCopied] = useState<'snippet' | 'url' | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const widgetPath = `/widget/${encodeURIComponent(hotel.slug)}`;
  const fullWidgetUrl = origin ? `${origin}${widgetPath}` : widgetPath;
  const embedSrc = origin ? `${origin}/embed.js` : '/embed.js';
  const embedSnippet = `<script src="${embedSrc}" data-hotel="${hotel.slug}" data-color="${accentColor}" async></script>`;

  const copyText = async (value: string, kind: 'snippet' | 'url') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      onToast(
        kind === 'snippet'
          ? 'Ο κώδικας embed αντιγράφηκε στο πρόχειρο!'
          : 'Το link του widget αντιγράφηκε!'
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
    </div>
  );
}
