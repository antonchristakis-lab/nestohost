'use client';

import { useState, useEffect, useCallback } from 'react';

interface HotelOwnerRecord {
  id: string;
  hotelId: string;
  email: string;
  firebaseUid: string | null;
  isActive: boolean;
  createdAt: string;
}

interface Props {
  hotelId: string;
  hotelName: string;
  idToken: string;
  onToast: (msg: string) => void;
}

export function AdminHotelOwnersSection({ hotelId, hotelName, idToken, onToast }: Props) {
  const [owners, setOwners] = useState<HotelOwnerRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [newEmail, setNewEmail] = useState('');
  const [newFirebaseUid, setNewFirebaseUid] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadOwners = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/hotels/${encodeURIComponent(hotelId)}/owners`, {
        headers: { Authorization: 'Bearer ' + idToken },
        cache: 'no-store',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setOwners(Array.isArray(data.owners) ? data.owners : []);
    } catch (err: any) {
      setError(err?.message || 'Αποτυχία φόρτωσης ιδιοκτητών.');
    } finally {
      setIsLoading(false);
    }
  }, [hotelId, idToken]);

  useEffect(() => {
    void loadOwners();
  }, [loadOwners]);

  const handleAddOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = newEmail.trim().toLowerCase();
    const firebaseUid = newFirebaseUid.trim();
    if (!email) return;

    setIsSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/hotels/${encodeURIComponent(hotelId)}/owners`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + idToken,
        },
        body: JSON.stringify({
          email,
          ...(firebaseUid ? { firebaseUid } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setNewEmail('');
      setNewFirebaseUid('');
      await loadOwners();
      onToast(`Προστέθηκε πρόσβαση /portal για το ${email}.`);
    } catch (err: any) {
      setError(err?.message || 'Σφάλμα προσθήκης ιδιοκτήτη.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteOwner = async (owner: HotelOwnerRecord) => {
    if (!window.confirm(`Να αφαιρεθεί η πρόσβαση του "${owner.email}" από το "${hotelName}";`)) {
      return;
    }
    setDeletingId(owner.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/owners/${encodeURIComponent(owner.id)}`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer ' + idToken },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setOwners((prev) => prev.filter((o) => o.id !== owner.id));
      onToast(`Αφαιρέθηκε η πρόσβαση του ${owner.email}.`);
    } catch (err: any) {
      setError(err?.message || 'Σφάλμα αφαίρεσης ιδιοκτήτη.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="border-t border-dark-border pt-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-text-primary">
            🔑 Ιδιοκτήτες Portal (/portal)
          </h4>
          <p className="text-[11px] text-text-muted">
            Επιτρεπόμενα Firebase emails (απαιτείται επιβεβαιωμένο email στο login).
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {error}
        </div>
      )}

      <form onSubmit={(e) => void handleAddOwner(e)} className="flex flex-col sm:flex-row gap-2">
        <input
          type="email"
          required
          value={newEmail}
          onChange={(e) => setNewEmail(e.target.value)}
          placeholder="owner@hotel.com (Firebase email)"
          className="flex-1 bg-dark-card border border-dark-border rounded-lg px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
        />
        <input
          type="text"
          value={newFirebaseUid}
          onChange={(e) => setNewFirebaseUid(e.target.value)}
          placeholder="Firebase UID (προαιρετικό)"
          className="sm:w-56 bg-dark-card border border-dark-border rounded-lg px-3 py-1.5 text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
        />
        <button
          type="submit"
          disabled={isSaving}
          className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-accent hover:bg-accent/90 text-white disabled:opacity-50 whitespace-nowrap"
        >
          {isSaving ? 'Προσθήκη...' : '+ Ανάθεση Ιδιοκτήτη'}
        </button>
      </form>

      {isLoading ? (
        <p className="text-xs text-text-muted">Φόρτωση ιδιοκτητών...</p>
      ) : owners.length === 0 ? (
        <p className="text-xs text-text-muted">
          Δεν έχουν οριστεί ιδιοκτήτες για αυτό το ξενοδοχείο.
        </p>
      ) : (
        <div className="space-y-2">
          {owners.map((owner) => (
            <div
              key={owner.id}
              className="flex flex-wrap items-center justify-between gap-2 bg-dark-card border border-dark-border rounded-lg px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <span className="font-medium text-text-primary">{owner.email}</span>
                <span className="ml-2 text-[10px] text-text-muted font-mono">
                  {owner.firebaseUid ? `UID: ${owner.firebaseUid}` : 'Αναμονή 1ου verified login'}
                </span>
              </div>
              <button
                type="button"
                disabled={deletingId === owner.id}
                onClick={() => void handleDeleteOwner(owner)}
                className="px-2.5 py-1 rounded border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 disabled:opacity-40"
              >
                Αφαίρεση
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
