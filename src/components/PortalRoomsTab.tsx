'use client';

import { useState } from 'react';
import type { HotelRoomTypeDTO } from '@/lib/hotelTypes';
import type { Locale } from '@/lib/i18n';
import { PORTAL_STRINGS } from '@/lib/portalI18n';
import type { AdminHotel } from './AdminHotelsTab';

interface RoomFormState {
  name: string;
  description: string;
  maxGuests: string;
  totalRooms: string;
  basePricePerNight: string;
  currency: string;
}

const EMPTY_FORM: RoomFormState = {
  name: '',
  description: '',
  maxGuests: '2',
  totalRooms: '1',
  basePricePerNight: '100',
  currency: 'EUR',
};

interface Props {
  hotel: AdminHotel;
  idToken: string;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
  locale?: Locale;
}

export function PortalRoomsTab({ hotel, idToken, onRefresh, onToast, locale = 'en' }: Props) {
  const t = PORTAL_STRINGS[locale];
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [form, setForm] = useState<RoomFormState>(EMPTY_FORM);
  const [isSaving, setIsSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const openCreate = () => {
    setEditingRoomId(null);
    setForm(EMPTY_FORM);
    setError(null);
    setIsFormOpen(true);
  };

  const openEdit = (rt: HotelRoomTypeDTO) => {
    setEditingRoomId(rt.id);
    setForm({
      name: rt.name,
      description: rt.description,
      maxGuests: String(rt.maxGuests),
      totalRooms: String(rt.totalRooms),
      basePricePerNight: String(rt.basePricePerNight),
      currency: rt.currency || 'EUR',
    });
    setError(null);
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setEditingRoomId(null);
    setForm(EMPTY_FORM);
    setError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSaving(true);
    try {
      const url = editingRoomId
        ? `/api/portal/rooms/${encodeURIComponent(editingRoomId)}`
        : `/api/portal/hotels/${encodeURIComponent(hotel.id)}/rooms`;
      const method = editingRoomId ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + idToken,
        },
        body: JSON.stringify({
          name: form.name.trim(),
          description: form.description.trim(),
          maxGuests: Number(form.maxGuests),
          totalRooms: Number(form.totalRooms),
          basePricePerNight: Number(form.basePricePerNight),
          currency: form.currency.trim().toUpperCase() || 'EUR',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

      await onRefresh();
      onToast(t.roomsSavedToast(Boolean(editingRoomId)));
      closeForm();
    } catch (err: any) {
      setError(err?.message || 'Σφάλμα αποθήκευσης δωματίου.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (rt: HotelRoomTypeDTO) => {
    if (!window.confirm(t.roomsDeleteConfirm(rt.name))) return;
    setBusyId(rt.id);
    try {
      const res = await fetch(`/api/portal/rooms/${encodeURIComponent(rt.id)}`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer ' + idToken },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (editingRoomId === rt.id) closeForm();
      await onRefresh();
      onToast(t.roomsDeletedToast(rt.name));
    } catch (err: any) {
      alert(err?.message || 'Σφάλμα διαγραφής δωματίου.');
    } finally {
      setBusyId(null);
    }
  };

  const inputClass =
    'w-full bg-dark-bg border border-dark-border rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent';
  const labelClass = 'block text-xs text-text-muted mb-1';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-dark-card p-4 rounded-xl border border-dark-border">
        <div>
          <h2 className="text-sm font-bold text-text-primary">{t.roomsTitle(hotel.name)}</h2>
          <p className="text-xs text-text-muted">
            {t.roomsSummary(hotel.roomTypes.length, hotel.totalRooms)}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2 text-xs font-semibold rounded-lg bg-accent hover:bg-accent/90 text-white transition-colors"
        >
          {t.roomsAddBtn}
        </button>
      </div>

      {isFormOpen && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="bg-dark-card border border-dark-border rounded-xl p-5 shadow-xl space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-text-primary">
              {editingRoomId ? t.roomsEditTitle(form.name) : t.roomsNewTitle}
            </h3>
            <button type="button" onClick={closeForm} className="text-xs text-text-muted hover:text-text-primary">
              {t.cancel}
            </button>
          </div>
          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="sm:col-span-2">
              <label className={labelClass}>{t.roomsFieldName}</label>
              <input type="text" required value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>{t.roomsFieldMaxGuests}</label>
              <input type="number" min={1} step={1} required value={form.maxGuests} onChange={(e) => setForm((p) => ({ ...p, maxGuests: e.target.value }))} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>{t.roomsFieldCount}</label>
              <input type="number" min={0} step={1} required value={form.totalRooms} onChange={(e) => setForm((p) => ({ ...p, totalRooms: e.target.value }))} className={inputClass} />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className={labelClass}>{t.roomsFieldPrice}</label>
                <input type="number" min={0} step="0.01" required value={form.basePricePerNight} onChange={(e) => setForm((p) => ({ ...p, basePricePerNight: e.target.value }))} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>{t.roomsFieldCurrency}</label>
                <input type="text" required maxLength={5} value={form.currency} onChange={(e) => setForm((p) => ({ ...p, currency: e.target.value.toUpperCase() }))} className={inputClass} />
              </div>
            </div>
          </div>
          <div>
            <label className={labelClass}>{t.roomsFieldDesc}</label>
            <input type="text" required value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} className={inputClass} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={closeForm} className="px-3 py-1.5 text-xs rounded-lg border border-dark-border bg-dark-bg text-text-muted hover:text-text-primary">
              {t.cancel}
            </button>
            <button type="submit" disabled={isSaving} className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-accent text-white hover:bg-accent/90 disabled:opacity-50">
              {isSaving ? t.saving : editingRoomId ? t.roomsUpdateBtn : t.roomsCreateBtn}
            </button>
          </div>
        </form>
      )}

      <div className="bg-dark-card border border-dark-border rounded-xl overflow-hidden shadow-xl">
        {hotel.roomTypes.length === 0 ? (
          <div className="p-8 text-center text-sm text-text-muted">
            {t.roomsEmpty}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-dark-border bg-dark-bg/50 text-xs text-text-muted uppercase tracking-wider">
                  <th className="p-4">{t.roomsColType}</th>
                  <th className="p-4">{t.roomsColCapacity}</th>
                  <th className="p-4">{t.roomsColCount}</th>
                  <th className="p-4">{t.roomsColPrice}</th>
                  <th className="p-4 text-right">{t.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dark-border">
                {hotel.roomTypes.map((rt) => (
                  <tr key={rt.id} className="hover:bg-dark-bg/30">
                    <td className="p-4">
                      <div className="font-semibold text-text-primary">{rt.name}</div>
                      <div className="text-xs text-text-muted max-w-md">{rt.description}</div>
                    </td>
                    <td className="p-4 text-xs whitespace-nowrap">{t.roomsUpTo(rt.maxGuests)}</td>
                    <td className="p-4 text-xs whitespace-nowrap">{t.roomsShort(rt.totalRooms)}</td>
                    <td className="p-4 font-semibold text-emerald-400 whitespace-nowrap">
                      {rt.basePricePerNight.toFixed(2)} {rt.currency}
                    </td>
                    <td className="p-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        disabled={busyId === rt.id}
                        onClick={() => openEdit(rt)}
                        className="px-2.5 py-1 text-xs rounded border border-dark-border bg-dark-bg text-text-primary hover:border-accent disabled:opacity-40"
                      >
                        {t.edit}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === rt.id}
                        onClick={() => void handleDelete(rt)}
                        className="px-2.5 py-1 text-xs rounded border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 disabled:opacity-40"
                      >
                        {t.delete}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
