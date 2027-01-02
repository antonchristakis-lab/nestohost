'use client';

import { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { isValidHexColor, normalizeHexColor } from '@/lib/hotelTypes';
import type { Locale } from '@/lib/i18n';
import { PORTAL_STRINGS } from '@/lib/portalI18n';
import type { AdminHotel } from './AdminHotelsTab';

interface Props {
  hotel: AdminHotel;
  idToken?: string;
  onSaved?: () => Promise<void>;
  onToast: (msg: string) => void;
  locale?: Locale;
}

function sanitizeFileSegment(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/gi, '-')
    .replace(/^-+|-+$/g, '');
}

export function PortalWidgetTab({ hotel, idToken, onSaved, onToast, locale = 'en' }: Props) {
  const t = PORTAL_STRINGS[locale];
  const [origin, setOrigin] = useState('');
  const [accentColor, setAccentColor] = useState(() => normalizeHexColor(hotel.primaryColor));
  const [isSavingColor, setIsSavingColor] = useState(false);
  const [unit, setUnit] = useState('');
  const [qrPreviewDataUrl, setQrPreviewDataUrl] = useState<string>('');
  const [isGeneratingQr, setIsGeneratingQr] = useState(false);
  const [isDownloadingQr, setIsDownloadingQr] = useState(false);
  const [copied, setCopied] = useState<'snippet' | 'url' | 'qr-url' | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    setAccentColor(normalizeHexColor(hotel.primaryColor));
  }, [hotel.id, hotel.primaryColor]);

  const handleSavePrimaryColor = async () => {
    if (!idToken) return;
    if (!isValidHexColor(accentColor)) {
      onToast(t.colorSaveError);
      return;
    }
    setIsSavingColor(true);
    try {
      const res = await fetch(
        `/api/portal/hotels/${encodeURIComponent(hotel.id)}/branding`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + idToken,
          },
          body: JSON.stringify({ primaryColor: normalizeHexColor(accentColor) }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || t.colorSaveError);
      setAccentColor(normalizeHexColor(data?.hotel?.primaryColor ?? accentColor));
      onToast(t.colorSavedToast);
      if (onSaved) await onSaved();
    } catch (err: any) {
      onToast(err?.message || t.colorSaveError);
    } finally {
      setIsSavingColor(false);
    }
  };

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
      onToast(t.qrDownloadedToast);
    } catch (err) {
      console.error('QR download failed:', err);
      onToast(t.qrDownloadError);
    } finally {
      setIsDownloadingQr(false);
    }
  };

  const copyText = async (value: string, kind: 'snippet' | 'url' | 'qr-url') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      onToast(t.copied);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      onToast(t.copyError);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-dark-card border border-dark-border rounded-xl p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-text-primary">
              {t.widgetTitle(hotel.name)}
            </h2>
            <p className="text-xs text-text-muted mt-1">
              {t.widgetSubtitle}
            </p>
          </div>
          <span
            className={`text-xs font-semibold px-3 py-1 rounded-full border ${
              hotel.isActive
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
            }`}
          >
            {hotel.isActive ? t.activeLabel : t.inactiveLabel}
          </span>
        </div>

        {!hotel.isActive && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            {t.widgetInactiveNotice(widgetPath)}
          </div>
        )}

        <div className="bg-dark-bg/70 border border-dark-border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] uppercase tracking-wider text-text-muted mb-1">
              {t.widgetPreviewUrl}
            </div>
            <div className="text-xs font-mono text-text-primary break-all">{fullWidgetUrl}</div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void copyText(fullWidgetUrl, 'url')}
              className="px-3 py-1.5 text-xs rounded-lg border border-dark-border bg-dark-card text-text-primary hover:border-accent transition-colors"
            >
              {copied === 'url' ? t.copied : t.copyLink}
            </button>
            {hotel.isActive && (
              <a
                href={widgetPath}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-accent hover:bg-accent/90 text-white transition-colors"
              >
                {t.openPreview}
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="bg-dark-card border border-dark-border rounded-xl p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-text-primary">{t.embedTitle}</h3>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-xs text-text-muted">
              <span>{t.buttonColor}</span>
              <input
                type="color"
                value={normalizeHexColor(accentColor)}
                onChange={(e) => setAccentColor(e.target.value)}
                className="w-7 h-7 rounded border border-dark-border bg-dark-bg cursor-pointer"
              />
              <span className="font-mono text-text-primary">{normalizeHexColor(accentColor)}</span>
            </label>
            {idToken && (
              <button
                type="button"
                disabled={isSavingColor}
                onClick={() => void handleSavePrimaryColor()}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-dark-border bg-dark-bg text-text-primary hover:border-accent disabled:opacity-50 transition-colors"
              >
                {isSavingColor ? t.saving : t.saveColorBtn}
              </button>
            )}
          </div>
        </div>

        <pre className="bg-dark-bg border border-dark-border rounded-xl p-4 text-xs font-mono text-emerald-300 overflow-x-auto whitespace-pre-wrap break-all">
          {embedSnippet}
        </pre>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-text-muted">{t.embedHint}</p>
          <button
            type="button"
            onClick={() => void copyText(embedSnippet, 'snippet')}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-accent hover:bg-accent/90 text-white transition-colors"
          >
            {copied === 'snippet' ? t.copied : t.copyEmbed}
          </button>
        </div>
      </div>

      {/* QR Code Card (generated locally in browser) */}
      <div className="bg-dark-card border border-dark-border rounded-xl p-6 shadow-xl space-y-5">
        <div>
          <h3 className="text-sm font-bold text-text-primary">
            {t.qrTitle}
          </h3>
          <p className="text-xs text-text-muted mt-1">
            {t.qrSubtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[auto,1fr] gap-6 items-start">
          {/* Live Preview */}
          <div className="flex flex-col items-center gap-2">
            <div className="bg-white p-3 rounded-xl border border-dark-border shadow-md w-52 h-52 flex items-center justify-center">
              {qrPreviewDataUrl ? (
                <img
                  src={qrPreviewDataUrl}
                  alt={`QR Code ${hotel.name}${trimmedUnit ? ` (${trimmedUnit})` : ''}`}
                  className="w-full h-full object-contain"
                />
              ) : (
                <span className="text-xs text-gray-500">
                  {isGeneratingQr ? t.loadingDots : '—'}
                </span>
              )}
            </div>
            <span className="text-[11px] text-text-muted">
              {trimmedUnit ? t.qrUnitLabel(trimmedUnit) : t.qrGeneral}
            </span>
          </div>

          {/* Controls & Actions */}
          <div className="space-y-4 min-w-0">
            <div>
              <label className="block text-xs text-text-muted mb-1">
                {t.qrRoomInputLabel}
              </label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="101, Villa-A"
                className="w-full sm:max-w-xs bg-dark-bg border border-dark-border rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
              />
            </div>

            <div className="bg-dark-bg/70 border border-dark-border rounded-xl p-3.5 space-y-1">
              <div className="text-[11px] uppercase tracking-wider text-text-muted">
                {t.qrUrlHeading}
              </div>
              <div className="text-xs font-mono text-emerald-300 break-all">{qrUrl}</div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void copyText(qrUrl, 'qr-url')}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-dark-border bg-dark-bg text-text-primary hover:border-accent transition-colors"
              >
                {copied === 'qr-url' ? t.copied : t.copyUrl}
              </button>
              <button
                type="button"
                disabled={!qrPreviewDataUrl || isDownloadingQr}
                onClick={() => void handleDownloadQrPng()}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-white hover:bg-gray-200 text-[#0B0B0F] shadow-sm transition-colors disabled:opacity-50"
              >
                {isDownloadingQr ? t.preparingPng : t.downloadQr}
              </button>
            </div>

            <p className="text-[11px] text-text-muted">
              {t.qrHint}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
