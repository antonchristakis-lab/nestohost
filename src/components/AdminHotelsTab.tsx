'use client';

import { useState } from 'react';
import {
  DEFAULT_PRIMARY_COLOR,
  normalizeHexColor,
  type HotelDTO,
  type HotelRoomTypeDTO,
} from '@/lib/hotelTypes';
import {
  LOCALE_FLAGS,
  LOCALE_NAMES,
  SUPPORTED_LOCALES,
  type Locale,
} from '@/lib/i18n';
import type { NotificationChannel } from '@/lib/notificationTypes';
import { AdminHotelOwnersSection } from './AdminHotelOwnersSection';

export interface AdminHotel extends HotelDTO {
  createdAt: string;
  bookingsCount: number;
  defaultLanguage: Locale;
  primaryColor: string;
  notificationChannel: NotificationChannel;
  telegramChatId: string | null;
  whatsappPhone: string | null;
}

interface HotelFormState {
  name: string;
  slug: string;
  description: string;
  address: string;
  phone: string;
  email: string;
  checkinTime: string;
  checkoutTime: string;
  amenities: string;
  cancellationPolicy: string;
  bookingUrl: string;
  defaultLanguage: Locale;
  primaryColor: string;
  isActive: boolean;
}

interface RoomFormState {
  name: string;
  description: string;
  maxGuests: string;
  totalRooms: string;
  basePricePerNight: string;
  currency: string;
}

interface Props {
  hotels: AdminHotel[];
  isLoading: boolean;
  idToken: string;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

const EMPTY_HOTEL_FORM: HotelFormState = {
  name: '',
  slug: '',
  description: '',
  address: '',
  phone: '',
  email: '',
  checkinTime: '15:00',
  checkoutTime: '11:00',
  amenities: '',
  cancellationPolicy: '',
  bookingUrl: '',
  defaultLanguage: 'en',
  primaryColor: DEFAULT_PRIMARY_COLOR,
  isActive: true,
};

const EMPTY_ROOM_FORM: RoomFormState = {
  name: '',
  description: '',
  maxGuests: '2',
  totalRooms: '1',
  basePricePerNight: '100',
  currency: 'EUR',
};

function slugifyName(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

export function AdminHotelsTab({ hotels, isLoading, idToken, onRefresh, onToast }: Props) {
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [formError, setFormError] = useState<string | null>(null);

  // Hotel form state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingHotelId, setEditingHotelId] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [hotelForm, setHotelForm] = useState<HotelFormState>(EMPTY_HOTEL_FORM);
  const [isSavingHotel, setIsSavingHotel] = useState(false);
  const [busyHotelId, setBusyHotelId] = useState<string | null>(null);

  // Room types state
  const [expandedHotelId, setExpandedHotelId] = useState<string | null>(null);
  const [roomFormHotelId, setRoomFormHotelId] = useState<string | null>(null);
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [roomForm, setRoomForm] = useState<RoomFormState>(EMPTY_ROOM_FORM);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [isSavingRoom, setIsSavingRoom] = useState(false);
  const [busyRoomId, setBusyRoomId] = useState<string | null>(null);

  const openCreateHotel = () => {
    setEditingHotelId(null);
    setHotelForm(EMPTY_HOTEL_FORM);
    setSlugTouched(false);
    setFormError(null);
    setIsFormOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEditHotel = (hotel: AdminHotel) => {
    setEditingHotelId(hotel.id);
    setHotelForm({
      name: hotel.name,
      slug: hotel.slug,
      description: hotel.description,
      address: hotel.address,
      phone: hotel.phone,
      email: hotel.email,
      checkinTime: hotel.checkinTime,
      checkoutTime: hotel.checkoutTime,
      amenities: hotel.amenities.join(', '),
      cancellationPolicy: hotel.cancellationPolicy,
      bookingUrl: hotel.bookingUrl ?? '',
      defaultLanguage: hotel.defaultLanguage ?? 'en',
      primaryColor: normalizeHexColor(hotel.primaryColor),
      isActive: hotel.isActive,
    });
    setSlugTouched(true);
    setFormError(null);
    setIsFormOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeHotelForm = () => {
    setIsFormOpen(false);
    setEditingHotelId(null);
    setHotelForm(EMPTY_HOTEL_FORM);
    setSlugTouched(false);
    setFormError(null);
  };

  const handleSaveHotel = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const payload = {
      name: hotelForm.name.trim(),
      slug: hotelForm.slug.trim().toLowerCase(),
      description: hotelForm.description.trim(),
      address: hotelForm.address.trim(),
      phone: hotelForm.phone.trim(),
      email: hotelForm.email.trim(),
      checkinTime: hotelForm.checkinTime.trim(),
      checkoutTime: hotelForm.checkoutTime.trim(),
      amenities: hotelForm.amenities
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean),
      cancellationPolicy: hotelForm.cancellationPolicy.trim(),
      bookingUrl: hotelForm.bookingUrl.trim() || null,
      defaultLanguage: hotelForm.defaultLanguage,
      primaryColor: normalizeHexColor(hotelForm.primaryColor),
      isActive: hotelForm.isActive,
    };

    if (!payload.name || !payload.slug) {
      setFormError('Συμπληρώστε όνομα και slug.');
      return;
    }

    setIsSavingHotel(true);
    try {
      const url = editingHotelId
        ? `/api/admin/hotels/${encodeURIComponent(editingHotelId)}`
        : '/api/admin/hotels';
      const method = editingHotelId ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + idToken,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      await onRefresh();
      onToast(
        editingHotelId
          ? 'Το ξενοδοχείο ενημερώθηκε επιτυχώς!'
          : 'Το νέο ξενοδοχείο δημιουργήθηκε επιτυχώς!'
      );
      closeHotelForm();
      if (!editingHotelId && data?.hotel?.id) {
        setExpandedHotelId(data.hotel.id);
      }
    } catch (err: any) {
      setFormError(err?.message || 'Σφάλμα αποθήκευσης ξενοδοχείου.');
    } finally {
      setIsSavingHotel(false);
    }
  };

  const handleToggleActive = async (hotel: AdminHotel) => {
    setBusyHotelId(hotel.id);
    try {
      const res = await fetch(`/api/admin/hotels/${encodeURIComponent(hotel.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + idToken,
        },
        body: JSON.stringify({ isActive: !hotel.isActive }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      await onRefresh();
      onToast(
        !hotel.isActive
          ? `Το ξενοδοχείο "${hotel.name}" ενεργοποιήθηκε.`
          : `Το ξενοδοχείο "${hotel.name}" απενεργοποιήθηκε.`
      );
    } catch (err: any) {
      alert(err?.message || 'Σφάλμα αλλαγής κατάστασης ξενοδοχείου.');
    } finally {
      setBusyHotelId(null);
    }
  };

  const handleDeleteHotel = async (hotel: AdminHotel) => {
    const extra =
      hotel.bookingsCount > 0
        ? `\nΠροσοχή: Θα διαγραφούν και ${hotel.bookingsCount} σχετικά αιτήματα κρατήσεων!`
        : '';
    if (
      !window.confirm(
        `Είστε σίγουρος/η ότι θέλετε να διαγράψετε το "${hotel.name}" και όλους τους τύπους δωματίων του;${extra}`
      )
    ) {
      return;
    }

    setBusyHotelId(hotel.id);
    try {
      const res = await fetch(`/api/admin/hotels/${encodeURIComponent(hotel.id)}`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer ' + idToken },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (editingHotelId === hotel.id) closeHotelForm();
      if (expandedHotelId === hotel.id) setExpandedHotelId(null);
      await onRefresh();
      onToast(`Το ξενοδοχείο "${hotel.name}" διαγράφηκε.`);
    } catch (err: any) {
      alert(err?.message || 'Σφάλμα διαγραφής ξενοδοχείου.');
    } finally {
      setBusyHotelId(null);
    }
  };

  const openCreateRoom = (hotelId: string) => {
    setExpandedHotelId(hotelId);
    setRoomFormHotelId(hotelId);
    setEditingRoomId(null);
    setRoomForm(EMPTY_ROOM_FORM);
    setRoomError(null);
  };

  const openEditRoom = (hotelId: string, room: HotelRoomTypeDTO) => {
    setExpandedHotelId(hotelId);
    setRoomFormHotelId(hotelId);
    setEditingRoomId(room.id);
    setRoomForm({
      name: room.name,
      description: room.description,
      maxGuests: String(room.maxGuests),
      totalRooms: String(room.totalRooms),
      basePricePerNight: String(room.basePricePerNight),
      currency: room.currency || 'EUR',
    });
    setRoomError(null);
  };

  const closeRoomForm = () => {
    setRoomFormHotelId(null);
    setEditingRoomId(null);
    setRoomForm(EMPTY_ROOM_FORM);
    setRoomError(null);
  };

  const handleSaveRoom = async (e: React.FormEvent, hotelId: string) => {
    e.preventDefault();
    setRoomError(null);

    const payload = {
      name: roomForm.name.trim(),
      description: roomForm.description.trim(),
      maxGuests: Number(roomForm.maxGuests),
      totalRooms: Number(roomForm.totalRooms),
      basePricePerNight: Number(roomForm.basePricePerNight),
      currency: roomForm.currency.trim().toUpperCase() || 'EUR',
    };

    if (!payload.name || !payload.description) {
      setRoomError('Συμπληρώστε όνομα και περιγραφή δωματίου.');
      return;
    }

    setIsSavingRoom(true);
    try {
      const url = editingRoomId
        ? `/api/admin/rooms/${encodeURIComponent(editingRoomId)}`
        : `/api/admin/hotels/${encodeURIComponent(hotelId)}/rooms`;
      const method = editingRoomId ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + idToken,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

      await onRefresh();
      onToast(
        editingRoomId
          ? 'Ο τύπος δωματίου ενημερώθηκε!'
          : 'Ο νέος τύπος δωματίου προστέθηκε!'
      );
      closeRoomForm();
    } catch (err: any) {
      setRoomError(err?.message || 'Σφάλμα αποθήκευσης τύπου δωματίου.');
    } finally {
      setIsSavingRoom(false);
    }
  };

  const handleDeleteRoom = async (room: HotelRoomTypeDTO) => {
    if (!window.confirm(`Να διαγραφεί ο τύπος δωματίου "${room.name}";`)) return;
    setBusyRoomId(room.id);
    try {
      const res = await fetch(`/api/admin/rooms/${encodeURIComponent(room.id)}`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer ' + idToken },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (editingRoomId === room.id) closeRoomForm();
      await onRefresh();
      onToast(`Ο τύπος δωματίου "${room.name}" διαγράφηκε.`);
    } catch (err: any) {
      alert(err?.message || 'Σφάλμα διαγραφής τύπου δωματίου.');
    } finally {
      setBusyRoomId(null);
    }
  };

  const filtered = hotels.filter((h) => {
    if (activeFilter === 'ACTIVE' && !h.isActive) return false;
    if (activeFilter === 'INACTIVE' && h.isActive) return false;
    const q = search.trim().toLowerCase();
    return (
      !q ||
      h.name.toLowerCase().includes(q) ||
      h.slug.toLowerCase().includes(q) ||
      h.address.toLowerCase().includes(q)
    );
  });

  const inputClass =
    'w-full bg-dark-bg border border-dark-border rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent';
  const labelClass = 'block text-xs text-text-muted mb-1';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-dark-card p-4 rounded-xl border border-dark-border">
        <input
          type="text"
          placeholder="Αναζήτηση (όνομα, slug, διεύθυνση)..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="px-3 py-2 text-sm bg-dark-bg border border-dark-border rounded-lg text-text-primary focus:outline-none focus:border-accent w-full sm:w-80"
        />
        <div className="flex flex-wrap items-center gap-2 justify-end">
          <div className="flex rounded-lg border border-dark-border bg-dark-bg p-1 text-xs">
            {([
              ['ALL', 'Όλα'],
              ['ACTIVE', 'Ενεργά'],
              ['INACTIVE', 'Ανενεργά'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveFilter(key)}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  activeFilter === key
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
            onClick={() => void onRefresh()}
            disabled={isLoading}
            className="px-3 py-2 text-xs rounded-lg border border-dark-border bg-dark-bg text-text-muted hover:text-text-primary disabled:opacity-50"
          >
            {isLoading ? '⌛...' : '🔄 Ανανέωση'}
          </button>
          <button
            type="button"
            onClick={openCreateHotel}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-accent hover:bg-accent/90 text-white transition-colors"
          >
            + Νέο Ξενοδοχείο
          </button>
        </div>
      </div>

      {isFormOpen && (
        <div className="bg-dark-card border border-dark-border rounded-xl p-6 shadow-xl">
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-dark-border">
            <h2 className="text-base font-bold">
              {editingHotelId
                ? `✏️ Επεξεργασία Ξενοδοχείου: ${hotelForm.name}`
                : '➕ Δημιουργία Νέου Ξενοδοχείου'}
            </h2>
            <button
              type="button"
              onClick={closeHotelForm}
              className="text-xs px-3 py-1.5 rounded-lg border border-dark-border bg-dark-bg text-text-muted hover:text-text-primary"
            >
              Ακύρωση
            </button>
          </div>
          {formError && (
            <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
              {formError}
            </div>
          )}
          <form onSubmit={handleSaveHotel} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Όνομα Ξενοδοχείου *</label>
                <input
                  type="text"
                  required
                  value={hotelForm.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    setHotelForm((prev) => ({
                      ...prev,
                      name,
                      slug: !slugTouched && !editingHotelId ? slugifyName(name) : prev.slug,
                    }));
                  }}
                  placeholder="π.χ. Sunset Villas"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Slug (URL widget) *</label>
                <input
                  type="text"
                  required
                  value={hotelForm.slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setHotelForm((prev) => ({ ...prev, slug: e.target.value.toLowerCase() }));
                  }}
                  placeholder="π.χ. sunset-villas"
                  pattern="^[a-z0-9]+(?:-[a-z0-9]+)*$"
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>
            <div>
              <label className={labelClass}>Περιγραφή *</label>
              <textarea
                rows={3}
                required
                value={hotelForm.description}
                onChange={(e) => setHotelForm((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Σύντομη περιγραφή του ξενοδοχείου (χρησιμοποιείται και στο AI prompt)..."
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className={labelClass}>Διεύθυνση *</label>
                <input
                  type="text"
                  required
                  value={hotelForm.address}
                  onChange={(e) => setHotelForm((prev) => ({ ...prev, address: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Τηλέφωνο *</label>
                <input
                  type="text"
                  required
                  value={hotelForm.phone}
                  onChange={(e) => setHotelForm((prev) => ({ ...prev, phone: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Email επικοινωνίας (δημόσιο) *</label>
                <input
                  type="email"
                  required
                  value={hotelForm.email}
                  onChange={(e) => setHotelForm((prev) => ({ ...prev, email: e.target.value }))}
                  className={inputClass}
                />
                <p className="text-[10px] text-text-muted mt-1">
                  Δεν δίνει πρόσβαση στο /portal — ορίστε ιδιοκτήτες παρακάτω.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className={labelClass}>Check-in *</label>
                <input
                  type="text"
                  required
                  value={hotelForm.checkinTime}
                  onChange={(e) => setHotelForm((prev) => ({ ...prev, checkinTime: e.target.value }))}
                  placeholder="15:00"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Check-out *</label>
                <input
                  type="text"
                  required
                  value={hotelForm.checkoutTime}
                  onChange={(e) => setHotelForm((prev) => ({ ...prev, checkoutTime: e.target.value }))}
                  placeholder="11:00"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Direct Booking URL (προαιρετικό)</label>
                <input
                  type="url"
                  value={hotelForm.bookingUrl}
                  onChange={(e) => setHotelForm((prev) => ({ ...prev, bookingUrl: e.target.value }))}
                  placeholder="https://..."
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Παροχές / Amenities (χωρισμένες με κόμμα)</label>
              <input
                type="text"
                value={hotelForm.amenities}
                onChange={(e) => setHotelForm((prev) => ({ ...prev, amenities: e.target.value }))}
                placeholder="π.χ. Δωρεάν Wi-Fi, Πρωινό, Πισίνα, Parking"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Πολιτική Ακύρωσης *</label>
              <textarea
                rows={2}
                required
                value={hotelForm.cancellationPolicy}
                onChange={(e) =>
                  setHotelForm((prev) => ({ ...prev, cancellationPolicy: e.target.value }))
                }
                placeholder="π.χ. Δωρεάν ακύρωση έως 7 ημέρες πριν την άφιξη."
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Βασική Γλώσσα Περιεχομένου (source language)</label>
                <select
                  value={hotelForm.defaultLanguage}
                  onChange={(e) =>
                    setHotelForm((prev) => ({
                      ...prev,
                      defaultLanguage: e.target.value as Locale,
                    }))
                  }
                  className={inputClass}
                >
                  {SUPPORTED_LOCALES.map((loc) => (
                    <option key={loc} value={loc}>
                      {LOCALE_FLAGS[loc]} {LOCALE_NAMES[loc]} ({loc.toUpperCase()})
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-text-muted mt-1">
                  Κατά την αποθήκευση μεταφράζονται αυτόματα περιγραφή, παροχές και πολιτική ακύρωσης και στις 9 γλώσσες.
                </p>
              </div>
              <div>
                <label className={labelClass}>Χρώμα Brand / Widget (primaryColor)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={normalizeHexColor(hotelForm.primaryColor)}
                    onChange={(e) =>
                      setHotelForm((prev) => ({ ...prev, primaryColor: e.target.value }))
                    }
                    className="w-10 h-10 rounded-lg border border-dark-border bg-dark-bg cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    value={hotelForm.primaryColor}
                    onChange={(e) =>
                      setHotelForm((prev) => ({ ...prev, primaryColor: e.target.value }))
                    }
                    placeholder="#2563eb"
                    pattern="^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$"
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <p className="text-[10px] text-text-muted mt-1">
                  Εφαρμόζεται στο header, στα κουμπιά και στα user bubbles του Widget & Chat.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <label className="flex items-center gap-2 text-sm text-text-primary cursor-pointer">
                <input
                  type="checkbox"
                  checked={hotelForm.isActive}
                  onChange={(e) => setHotelForm((prev) => ({ ...prev, isActive: e.target.checked }))}
                  className="w-4 h-4 accent-accent"
                />
                <span>Ενεργό (ορατό στη λίστα, στο chat και στο widget)</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeHotelForm}
                  className="px-4 py-2 text-xs rounded-lg border border-dark-border bg-dark-bg text-text-muted hover:text-text-primary"
                >
                  Ακύρωση
                </button>
                <button
                  type="submit"
                  disabled={isSavingHotel}
                  className="px-5 py-2 rounded-lg bg-accent text-white text-sm font-semibold hover:bg-accent/90 transition-colors disabled:opacity-50"
                >
                  {isSavingHotel
                    ? 'Αποθήκευση...'
                    : editingHotelId
                    ? 'Ενημέρωση Ξενοδοχείου'
                    : 'Δημιουργία Ξενοδοχείου'}
                </button>
              </div>
            </div>
          </form>

          <div className="mt-6">
            {editingHotelId ? (
              <AdminHotelOwnersSection
                hotelId={editingHotelId}
                hotelName={hotelForm.name}
                idToken={idToken}
                onToast={onToast}
              />
            ) : (
              <p className="border-t border-dark-border pt-4 text-xs text-text-muted">
                💡 Μετά τη δημιουργία, θα μπορείτε να αναθέσετε ιδιοκτήτες (/portal) από τη φόρμα επεξεργασίας ή την ενότητα «Δωμάτια & Ιδιοκτήτες».
              </p>
            )}
          </div>
        </div>
      )}
      {/* Hotels List */}
      {filtered.length === 0 ? (
        <div className="bg-dark-card border border-dark-border rounded-xl p-10 text-center text-sm text-text-muted">
          Δεν βρέθηκαν ξενοδοχεία.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((hotel) => {
            const isExpanded = expandedHotelId === hotel.id;
            const isBusy = busyHotelId === hotel.id;
            return (
              <div
                key={hotel.id}
                className="bg-dark-card border border-dark-border rounded-xl overflow-hidden shadow-xl"
              >
                <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full border border-white/20 shrink-0"
                        style={{ backgroundColor: normalizeHexColor(hotel.primaryColor) }}
                        title={`Brand color: ${normalizeHexColor(hotel.primaryColor)}`}
                      />
                      <h3 className="text-base font-bold text-text-primary">{hotel.name}</h3>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-dark-bg border border-dark-border text-text-muted">
                        /{hotel.slug}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                          hotel.isActive
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        }`}
                      >
                        {hotel.isActive ? 'Ενεργό' : 'Ανενεργό'}
                      </span>
                    </div>
                    <p className="text-xs text-text-muted truncate">{hotel.address}</p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-text-muted">
                      <span>📞 {hotel.phone}</span>
                      <span>✉️ {hotel.email}</span>
                      <span>🕒 {hotel.checkinTime} / {hotel.checkoutTime}</span>
                      <span>
                        🛏️ {hotel.roomTypes.length} τύποι • {hotel.totalRooms} δωμάτια
                        {hotel.minPricePerNight !== null
                          ? ` • από ${hotel.minPricePerNight} ${hotel.currency}`
                          : ''}
                      </span>
                      <span>📋 {hotel.bookingsCount} αιτήματα</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setExpandedHotelId(isExpanded ? null : hotel.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        isExpanded
                          ? 'bg-accent/20 text-accent border-accent/40'
                          : 'bg-dark-bg text-text-primary border-dark-border hover:border-accent'
                      }`}
                    >
                      🛏️ Δωμάτια & Ιδιοκτήτες ({hotel.roomTypes.length})
                    </button>
                    {hotel.isActive && (
                      <a
                        href={`/widget/${encodeURIComponent(hotel.slug)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg text-xs border border-dark-border bg-dark-bg text-text-muted hover:text-text-primary hover:border-accent transition-colors"
                      >
                        🔗 Widget
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleActive(hotel)}
                      className="px-3 py-1.5 rounded-lg text-xs border border-dark-border bg-dark-bg text-text-muted hover:text-text-primary disabled:opacity-40"
                    >
                      {hotel.isActive ? 'Απενεργοποίηση' : 'Ενεργοποίηση'}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openEditHotel(hotel)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium border border-dark-border bg-dark-bg text-text-primary hover:border-accent disabled:opacity-40"
                    >
                      ✏️ Επεξεργασία
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDeleteHotel(hotel)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 disabled:opacity-40"
                    >
                      🗑️ Διαγραφή
                    </button>
                  </div>
                </div>
                {isExpanded && (
                  <div className="border-t border-dark-border bg-dark-bg/40 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold text-text-primary">
                        Τύποι Δωματίων — {hotel.name}
                      </h4>
                      <button
                        type="button"
                        onClick={() => openCreateRoom(hotel.id)}
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-accent hover:bg-accent/90 text-white"
                      >
                        + Προσθήκη Δωματίου
                      </button>
                    </div>
                    {roomFormHotelId === hotel.id && (
                      <form
                        onSubmit={(e) => void handleSaveRoom(e, hotel.id)}
                        className="bg-dark-card border border-dark-border rounded-xl p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-text-primary">
                            {editingRoomId ? `✏️ Επεξεργασία: ${roomForm.name}` : '➕ Νέος Τύπος Δωματίου'}
                          </span>
                          <button type="button" onClick={closeRoomForm} className="text-xs text-text-muted hover:text-text-primary">
                            Ακύρωση
                          </button>
                        </div>
                        {roomError && (
                          <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                            {roomError}
                          </div>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                          <div className="sm:col-span-2">
                            <label className={labelClass}>Όνομα Τύπου *</label>
                            <input
                              type="text"
                              required
                              value={roomForm.name}
                              onChange={(e) => setRoomForm((p) => ({ ...p, name: e.target.value }))}
                              placeholder="π.χ. Double Sea View"
                              className={inputClass}
                            />
                          </div>
                          <div>
                            <label className={labelClass}>Μέγ. Άτομα *</label>
                            <input
                              type="number"
                              min={1}
                              step={1}
                              required
                              value={roomForm.maxGuests}
                              onChange={(e) => setRoomForm((p) => ({ ...p, maxGuests: e.target.value }))}
                              className={inputClass}
                            />
                          </div>
                          <div>
                            <label className={labelClass}>Πλήθος *</label>
                            <input
                              type="number"
                              min={0}
                              step={1}
                              required
                              value={roomForm.totalRooms}
                              onChange={(e) => setRoomForm((p) => ({ ...p, totalRooms: e.target.value }))}
                              className={inputClass}
                            />
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            <div className="col-span-2">
                              <label className={labelClass}>Τιμή/βράδυ *</label>
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                required
                                value={roomForm.basePricePerNight}
                                onChange={(e) => setRoomForm((p) => ({ ...p, basePricePerNight: e.target.value }))}
                                className={inputClass}
                              />
                            </div>
                            <div>
                              <label className={labelClass}>Νόμ.</label>
                              <input
                                type="text"
                                required
                                maxLength={5}
                                value={roomForm.currency}
                                onChange={(e) => setRoomForm((p) => ({ ...p, currency: e.target.value.toUpperCase() }))}
                                className={inputClass}
                              />
                            </div>
                          </div>
                        </div>
                        <div>
                          <label className={labelClass}>Περιγραφή *</label>
                          <input
                            type="text"
                            required
                            value={roomForm.description}
                            onChange={(e) => setRoomForm((p) => ({ ...p, description: e.target.value }))}
                            placeholder="Σύντομη περιγραφή δωματίου..."
                            className={inputClass}
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={closeRoomForm}
                            className="px-3 py-1.5 text-xs rounded-lg border border-dark-border bg-dark-bg text-text-muted hover:text-text-primary"
                          >
                            Ακύρωση
                          </button>
                          <button
                            type="submit"
                            disabled={isSavingRoom}
                            className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-accent text-white hover:bg-accent/90 disabled:opacity-50"
                          >
                            {isSavingRoom ? 'Αποθήκευση...' : editingRoomId ? 'Ενημέρωση' : 'Προσθήκη'}
                          </button>
                        </div>
                      </form>
                    )}
                    {hotel.roomTypes.length === 0 ? (
                      <div className="text-xs text-text-muted bg-dark-card border border-dark-border rounded-lg p-4 text-center">
                        Δεν υπάρχουν καταχωρημένοι τύποι δωματίων για αυτό το ξενοδοχείο.
                      </div>
                    ) : (
                      <div className="overflow-x-auto bg-dark-card border border-dark-border rounded-xl">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-dark-border bg-dark-bg/50 text-text-muted uppercase tracking-wider">
                              <th className="p-3">Τύπος</th>
                              <th className="p-3">Χωρητικότητα</th>
                              <th className="p-3">Πλήθος</th>
                              <th className="p-3">Τιμή/Βράδυ</th>
                              <th className="p-3 text-right">Ενέργειες</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-dark-border">
                            {hotel.roomTypes.map((rt) => (
                              <tr key={rt.id} className="hover:bg-dark-bg/30">
                                <td className="p-3">
                                  <div className="font-semibold text-text-primary">{rt.name}</div>
                                  <div className="text-text-muted max-w-md">{rt.description}</div>
                                </td>
                                <td className="p-3 whitespace-nowrap">έως {rt.maxGuests} άτομα</td>
                                <td className="p-3 whitespace-nowrap">{rt.totalRooms} δωμ.</td>
                                <td className="p-3 font-semibold text-emerald-400 whitespace-nowrap">
                                  {rt.basePricePerNight.toFixed(2)} {rt.currency}
                                </td>
                                <td className="p-3 text-right space-x-1 whitespace-nowrap">
                                  <button
                                    type="button"
                                    disabled={busyRoomId === rt.id}
                                    onClick={() => openEditRoom(hotel.id, rt)}
                                    className="px-2.5 py-1 rounded border border-dark-border bg-dark-bg text-text-primary hover:border-accent disabled:opacity-40"
                                  >
                                    ✏️ Επεξεργασία
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyRoomId === rt.id}
                                    onClick={() => void handleDeleteRoom(rt)}
                                    className="px-2.5 py-1 rounded border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 disabled:opacity-40"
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

                    <AdminHotelOwnersSection
                      hotelId={hotel.id}
                      hotelName={hotel.name}
                      idToken={idToken}
                      onToast={onToast}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

