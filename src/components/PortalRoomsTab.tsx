'use client';

import { useState } from 'react';
import type { HotelRoomTypeDTO } from '@/lib/hotelTypes';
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
}

export function PortalRoomsTab({ hotel, idToken, onRefresh, onToast }: Props) {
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
      onToast(editingRoomId ? 'Ο τύπος δωματίου ενημερώθηκε!' : 'Ο τύπος δωματίου προστέθηκε!');
      closeForm();
    } catch (err: any) {
      setError(err?.message || 'Σφάλμα αποθήκευσης δωματίου.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (rt: HotelRoomTypeDTO) => {
    if (!window.confirm(`Να διαγραφεί ο τύπος δωματίου "${rt.name}";`)) return;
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
      onToast(`Ο τύπος δωματίου "${rt.name}" διαγράφηκε.`);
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
          <h2 className="text-sm font-bold text-text-primary">Τύποι Δωματίων — {hotel.name}</h2>
          <p className="text-xs text-text-muted">
            {hotel.roomTypes.length} τύποι • {hotel.totalRooms} δωμάτια συνολικά
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2 text-xs font-semibold rounded-lg bg-accent hover:bg-accent/90 text-white transition-colors"
        >
          + Προσθήκη Δωματίου
        </button>
      </div>

      {isFormOpen && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="bg-dark-card border border-dark-border rounded-xl p-5 shadow-xl space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-text-primary">
              {editingRoomId ? `✏️ Επεξεργασία: ${form.name}` : '➕ Νέος Τύπος Δωματίου'}
            </h3>
            <button type="button" onClick={closeForm} className="text-xs text-text-muted hover:text-text-primary">
              Ακύρωση
            </button>
          </div>
          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="sm:col-span-2">
              <label className={labelClass}>Όνομα Τύπου *</label>
              <input type="text" required value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Μέγ. Άτομα *</label>
              <input type="number" min={1} step={1} required value={form.maxGuests} onChange={(e) => setForm((p) => ({ ...p, maxGuests: e.target.value }))} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Πλήθος *</label>
              <input type="number" min={0} step={1} required value={form.totalRooms} onChange={(e) => setForm((p) => ({ ...p, totalRooms: e.target.value }))} className={inputClass} />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className={labelClass}>Τιμή/βράδυ *</label>
                <input type="number" min={0} step="0.01" required value={form.basePricePerNight} onChange={(e) => setForm((p) => ({ ...p, basePricePerNight: e.target.value }))} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Νόμ.</label>
                <input type="text" required maxLength={5} value={form.currency} onChange={(e) => setForm((p) => ({ ...p, currency: e.target.value.toUpperCase() }))} className={inputClass} />
              </div>
            </div>
          </div>
          <div>
            <label className={labelClass}>Περιγραφή *</label>
            <input type="text" required value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} className={inputClass} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={closeForm} className="px-3 py-1.5 text-xs rounded-lg border border-dark-border bg-dark-bg text-text-muted hover:text-text-primary">
              Ακύρωση
            </button>
            <button type="submit" disabled={isSaving} className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-accent text-white hover:bg-accent/90 disabled:opacity-50">
              {isSaving ? 'Αποθήκευση...' : editingRoomId ? 'Ενημέρωση' : 'Προσθήκη'}
            </button>
          </div>
        </form>
      )}

      <div className="bg-dark-card border border-dark-border rounded-xl overflow-hidden shadow-xl">
        {hotel.roomTypes.length === 0 ? (
          <div className="p-8 text-center text-sm text-text-muted">
            Δεν υπάρχουν καταχωρημένοι τύποι δωματίων ακόμα.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-dark-border bg-dark-bg/50 text-xs text-text-muted uppercase tracking-wider">
                  <th className="p-4">Τύπος</th>
                  <th className="p-4">Χωρητικότητα</th>
                  <th className="p-4">Πλήθος</th>
                  <th className="p-4">Τιμή/Βράδυ</th>
                  <th className="p-4 text-right">Ενέργειες</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dark-border">
                {hotel.roomTypes.map((rt) => (
                  <tr key={rt.id} className="hover:bg-dark-bg/30">
                    <td className="p-4">
                      <div className="font-semibold text-text-primary">{rt.name}</div>
                      <div className="text-xs text-text-muted max-w-md">{rt.description}</div>
                    </td>
                    <td className="p-4 text-xs whitespace-nowrap">έως {rt.maxGuests} άτομα</td>
                    <td className="p-4 text-xs whitespace-nowrap">{rt.totalRooms} δωμ.</td>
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
                        ✏️ Επεξεργασία
                      </button>
                      <button
                        type="button"
                        disabled={busyId === rt.id}
                        onClick={() => void handleDelete(rt)}
                        className="px-2.5 py-1 text-xs rounded border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 disabled:opacity-40"
                      >
                        🗑️ Διαγραφή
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
