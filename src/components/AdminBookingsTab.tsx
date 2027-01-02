'use client';

import { useState } from 'react';
import { INTL_LOCALE_MAP, type Locale } from '@/lib/i18n';
import { PORTAL_STRINGS } from '@/lib/portalI18n';

export interface AdminBookingInquiry {
  id: string;
  hotelId: string;
  hotelName: string;
  hotelSlug: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string | null;
  checkinDate: string;
  checkoutDate: string;
  guestsCount: number;
  estimatedTotal: number;
  status: string;
  sourceChannel: string;
  createdAt: string;
}

interface Props {
  bookings: AdminBookingInquiry[];
  isLoading: boolean;
  onRefresh: () => void;
  onUpdateStatus: (id: string, status: 'PENDING' | 'CONFIRMED' | 'CANCELLED') => Promise<void>;
  locale?: Locale;
}

const BADGE: Record<string, string> = {
  CONFIRMED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  CANCELLED: 'bg-red-500/15 text-red-300 border-red-500/30',
  PENDING: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
};

const STATUSES = ['PENDING', 'CONFIRMED', 'CANCELLED'] as const;

export function AdminBookingsTab({
  bookings,
  isLoading,
  onRefresh,
  onUpdateStatus,
  locale = 'el',
}: Props) {
  const t = PORTAL_STRINGS[locale];
  const intlLocale = INTL_LOCALE_MAP[locale];
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'CONFIRMED' | 'CANCELLED'>('ALL');
  const [search, setSearch] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const filtered = bookings.filter((b) => {
    if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    return (
      !q ||
      b.guestName.toLowerCase().includes(q) ||
      b.guestEmail.toLowerCase().includes(q) ||
      b.hotelName.toLowerCase().includes(q) ||
      b.id.toLowerCase().includes(q)
    );
  });

  const setStatus = async (id: string, st: 'PENDING' | 'CONFIRMED' | 'CANCELLED') => {
    setUpdatingId(id);
    try {
      await onUpdateStatus(id, st);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-dark-card p-4 rounded-xl border border-dark-border">
        <input
          type="text"
          placeholder={t.bookingsSearch}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="px-3 py-2 text-sm bg-dark-bg border border-dark-border rounded-lg text-text-primary focus:outline-none focus:border-accent w-full sm:w-96"
        />
        <div className="flex flex-wrap items-center gap-2 justify-end">
          <div className="flex rounded-lg border border-dark-border bg-dark-bg p-1 text-xs overflow-x-auto max-w-full">
            {(['ALL', ...STATUSES] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-md whitespace-nowrap ${statusFilter === st ? 'bg-accent text-white font-medium' : 'text-text-muted hover:text-text-primary'}`}
              >
                {st === 'ALL' ? t.all : st}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="px-3 py-2 text-xs rounded-lg border border-dark-border bg-dark-bg text-text-muted hover:text-text-primary disabled:opacity-50 whitespace-nowrap"
          >
            {isLoading ? t.loadingDots : t.refresh}
          </button>
        </div>
      </div>
      <div className="bg-dark-card border border-dark-border rounded-xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-dark-border bg-dark-bg/50 text-xs text-text-muted uppercase tracking-wider">
                <th className="p-4">{t.bookingsColCode}</th>
                <th className="p-4">{t.bookingsColGuest}</th>
                <th className="p-4">{t.bookingsColDates}</th>
                <th className="p-4">{t.bookingsColTotal}</th>
                <th className="p-4">{t.status}</th>
                <th className="p-4 text-right">{t.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-dark-border text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-text-muted">
                    {t.bookingsEmpty}
                  </td>
                </tr>
              ) : (
                filtered.map((b) => (
                  <tr key={b.id} className="hover:bg-dark-bg/30">
                    <td className="p-4">
                      <div className="font-semibold">{b.hotelName}</div>
                      <div className="text-[11px] font-mono text-text-muted">{b.id}</div>
                      <div className="text-[10px] text-text-muted">{b.sourceChannel} • {new Date(b.createdAt).toLocaleString(intlLocale)}</div>
                    </td>
                    <td className="p-4">
                      <div className="font-medium">{b.guestName}</div>
                      <div className="text-xs text-text-muted">{b.guestEmail}</div>
                      {b.guestPhone && <div className="text-xs text-text-muted">{b.guestPhone}</div>}
                    </td>
                    <td className="p-4 text-xs">
                      <div className="font-mono whitespace-nowrap">{b.checkinDate} → {b.checkoutDate}</div>
                      <div className="text-text-muted">{t.guestsCount(b.guestsCount)}</div>
                    </td>
                    <td className="p-4 font-semibold text-emerald-400 whitespace-nowrap">{b.estimatedTotal.toFixed(2)} €</td>
                    <td className="p-4">
                      <span className={`inline-block text-[11px] font-semibold px-2.5 py-1 rounded-full border ${BADGE[b.status] || 'border-dark-border text-text-muted'}`}>{b.status}</span>
                    </td>
                    <td className="p-4 text-right space-x-1 whitespace-nowrap">
                      {STATUSES.map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={updatingId === b.id || b.status === st}
                          onClick={() => void setStatus(b.id, st)}
                          className={`px-2 py-1 rounded text-[11px] border ${b.status === st ? 'bg-accent/20 text-accent border-accent/40' : 'bg-dark-bg text-text-muted border-dark-border hover:text-text-primary'} disabled:opacity-40`}
                        >
                          {st}
                        </button>
                      ))}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}