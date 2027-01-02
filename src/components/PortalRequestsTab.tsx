'use client';

import { useState } from 'react';
import {
  getGuestRequestCategoryLabel,
  getGuestRequestStatusLabel,
  type GuestRequestDTO,
  type GuestRequestStatus,
} from '@/lib/guestRequestTypes';
import { INTL_LOCALE_MAP, type Locale } from '@/lib/i18n';
import { PORTAL_STRINGS } from '@/lib/portalI18n';

interface Props {
  requests: GuestRequestDTO[];
  isLoading: boolean;
  onRefresh: () => void;
  onUpdateStatus: (id: string, status: GuestRequestStatus) => Promise<void>;
  locale?: Locale;
}

const STATUS_BADGE: Record<string, string> = {
  OPEN: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  IN_PROGRESS: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  DONE: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
};

const CATEGORY_BADGE: Record<string, string> = {
  HOUSEKEEPING: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  MAINTENANCE: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  RECEPTION: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  OTHER: 'bg-dark-bg text-text-muted border-dark-border',
};

export function PortalRequestsTab({
  requests,
  isLoading,
  onRefresh,
  onUpdateStatus,
  locale = 'en',
}: Props) {
  const t = PORTAL_STRINGS[locale];
  const intlLocale = INTL_LOCALE_MAP[locale];
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | 'IN_PROGRESS' | 'DONE'>('ALL');
  const [search, setSearch] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const filtered = requests.filter((r) => {
    if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    return (
      !q ||
      r.message.toLowerCase().includes(q) ||
      (r.unit && r.unit.toLowerCase().includes(q)) ||
      r.category.toLowerCase().includes(q) ||
      r.id.toLowerCase().includes(q)
    );
  });

  const setStatus = async (id: string, next: GuestRequestStatus) => {
    setUpdatingId(id);
    try {
      await onUpdateStatus(id, next);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-dark-card p-4 rounded-xl border border-dark-border">
        <input
          type="text"
          placeholder={t.requestsSearch}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="px-3 py-2 text-sm bg-dark-bg border border-dark-border rounded-lg text-text-primary focus:outline-none focus:border-accent w-full sm:w-96"
        />
        <div className="flex flex-wrap items-center gap-2 justify-end">
          <div className="flex rounded-lg border border-dark-border bg-dark-bg p-1 text-xs overflow-x-auto max-w-full">
            {([
              ['ALL', t.all],
              ['OPEN', getGuestRequestStatusLabel('OPEN', locale)],
              ['IN_PROGRESS', getGuestRequestStatusLabel('IN_PROGRESS', locale)],
              ['DONE', getGuestRequestStatusLabel('DONE', locale)],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === key
                    ? 'bg-accent text-white font-medium'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                {label}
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
                <th className="p-4">{t.requestsColUnitTime}</th>
                <th className="p-4">{t.requestsColCategory}</th>
                <th className="p-4">{t.requestsColMessage}</th>
                <th className="p-4">{t.status}</th>
                <th className="p-4 text-right">{t.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-dark-border text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-text-muted">
                    {t.requestsEmpty}
                  </td>
                </tr>
              ) : (
                filtered.map((r) => {
                  const catLabel = getGuestRequestCategoryLabel(r.category, locale) ?? r.category;
                  const statusLabel = getGuestRequestStatusLabel(r.status, locale);
                  const busy = updatingId === r.id;
                  return (
                    <tr key={r.id} className="hover:bg-dark-bg/30 align-top">
                      <td className="p-4 whitespace-nowrap">
                        {r.unit ? (
                          <span className="inline-block text-xs font-semibold px-2 py-0.5 rounded-full bg-accent/20 text-rose-200 border border-accent/40 mb-1">
                            {r.unit}
                          </span>
                        ) : (
                          <span className="inline-block text-[11px] text-text-muted mb-1">
                            {t.requestsGeneral}
                          </span>
                        )}
                        <div className="text-[11px] text-text-muted">
                          {new Date(r.createdAt).toLocaleString(intlLocale)}
                        </div>
                        <div className="text-[10px] font-mono text-text-muted">{r.id}</div>
                      </td>
                      <td className="p-4 whitespace-nowrap">
                        <span
                          className={`inline-block text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                            CATEGORY_BADGE[r.category] || CATEGORY_BADGE.OTHER
                          }`}
                        >
                          {catLabel}
                        </span>
                      </td>
                      <td className="p-4 text-sm text-text-primary max-w-md whitespace-pre-wrap break-words">
                        {r.message}
                      </td>
                      <td className="p-4 whitespace-nowrap">
                        <span
                          className={`inline-block text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                            STATUS_BADGE[r.status] || 'border-dark-border text-text-muted'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </td>
                      <td className="p-4 text-right whitespace-nowrap space-x-1.5">
                        {r.status !== 'DONE' ? (
                          <>
                            {r.status === 'OPEN' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void setStatus(r.id, 'IN_PROGRESS')}
                                className="px-2.5 py-1.5 rounded-lg text-[11px] border border-dark-border bg-dark-bg text-text-muted hover:text-text-primary disabled:opacity-40"
                              >
                                {t.requestsMarkProgress}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void setStatus(r.id, 'DONE')}
                              className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-40"
                            >
                              {t.requestsMarkDone}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void setStatus(r.id, 'OPEN')}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] border border-dark-border bg-dark-bg text-text-muted hover:text-text-primary disabled:opacity-40"
                          >
                            {t.requestsReopen}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
