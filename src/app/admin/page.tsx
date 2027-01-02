'use client';

import { useState, useEffect } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, User as FirebaseUser } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import Link from 'next/link';
import LanguageDropdown from '@/components/LanguageDropdown';
import { DEFAULT_LOCALE, isLocale, type Locale } from '@/lib/i18n';
import { AdminBookingsTab, type AdminBookingInquiry } from '@/src/components/AdminBookingsTab';
import { AdminHotelsTab, type AdminHotel } from '@/src/components/AdminHotelsTab';

interface AdminUser {
  uid: string;
  email: string | null;
  isAnonymous: boolean;
  totalMessages: number;
  dailyMessagesCount: number;
  lastMessageDate: string | null;
  role: 'free' | 'vip' | 'unlimited';
  customDailyLimit: number;
  creationTime: string | null;
}

/**
 * Σελίδα Admin Panel (`/admin`) για διαχείριση κρατήσεων, ξενοδοχείων/δωματίων
 * και χρηστών (ρόλοι/όρια). Η πρόσβαση επαληθεύεται στον server βάσει του `ADMIN_EMAIL`.
 */
export default function AdminPanel() {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isAdminAuthorized, setIsAdminAuthorized] = useState(false);
  const [activeTab, setActiveTab] = useState<'bookings' | 'hotels' | 'users'>('bookings');
  const [adminLocale, setAdminLocale] = useState<Locale>(DEFAULT_LOCALE);
  const [bookings, setBookings] = useState<AdminBookingInquiry[]>([]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('nestohost_admin_locale');
      if (saved && isLocale(saved)) {
        setAdminLocale(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleSelectAdminLocale = (next: Locale) => {
    setAdminLocale(next);
    try {
      window.localStorage.setItem('nestohost_admin_locale', next);
    } catch {
      // ignore storage errors
    }
  };
  const [isLoadingBookings, setIsLoadingBookings] = useState(false);
  const [hotels, setHotels] = useState<AdminHotel[]>([]);
  const [isLoadingHotels, setIsLoadingHotels] = useState(false);

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'registered'>('all');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  /**
   * Φέρνει τη λίστα χρηστών από το `GET /api/admin/users` και επιβεβαιώνει
   * ότι το τρέχον token ανήκει σε εξουσιοδοτημένο διαχειριστή (403 -> απόρριψη).
   */
  const fetchUsers = async (token: string) => {
    setIsLoadingUsers(true);
    try {
      const res = await fetch('/api/admin/users', {
        headers: {
          Authorization: 'Bearer ' + token,
        },
      });

      if (res.status === 403) {
        setIsAdminAuthorized(false);
        setIsLoadingUsers(false);
        setAuthLoading(false);
        return;
      }

      if (!res.ok) {
        throw new Error('Failed to fetch users');
      }

      const data = await res.json();
      setUsers(Array.isArray(data.users) ? data.users : []);
      setIsAdminAuthorized(true);
    } catch (e) {
      console.error('Fetch users error:', e);
      setIsAdminAuthorized(false);
    } finally {
      setIsLoadingUsers(false);
      setAuthLoading(false);
    }
  };

  const fetchBookings = async (token: string) => {
    setIsLoadingBookings(true);
    try {
      const res = await fetch('/api/admin/bookings', {
        headers: {
          Authorization: 'Bearer ' + token,
        },
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        setBookings(Array.isArray(data.bookings) ? data.bookings : []);
      }
    } catch (e) {
      console.error('Fetch bookings error:', e);
    } finally {
      setIsLoadingBookings(false);
    }
  };

  const handleUpdateBookingStatus = async (
    id: string,
    status: 'PENDING' | 'CONFIRMED' | 'CANCELLED'
  ) => {
    if (!idToken) return;
    try {
      const res = await fetch('/api/admin/bookings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + idToken,
        },
        body: JSON.stringify({ id, status }),
      });
      if (!res.ok) throw new Error('Failed to update booking status');
      setBookings((prev) =>
        prev.map((b) => (b.id === id ? { ...b, status } : b))
      );
      showToast(`Το status της κράτησης ενημερώθηκε σε ${status}.`);
    } catch (e) {
      console.error('Update booking status error:', e);
      alert('Σφάλμα ενημέρωσης status κράτησης.');
    }
  };

  const fetchHotels = async (token: string) => {
    setIsLoadingHotels(true);
    try {
      const res = await fetch('/api/admin/hotels', {
        headers: {
          Authorization: 'Bearer ' + token,
        },
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        setHotels(Array.isArray(data.hotels) ? data.hotels : []);
      }
    } catch (e) {
      console.error('Fetch hotels error:', e);
    } finally {
      setIsLoadingHotels(false);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      // Treat anonymous users as not logged in for the admin panel
      if (user && !user.isAnonymous) {
        setFirebaseUser(user);
        try {
          const token = await user.getIdToken(true);
          setIdToken(token);
          await fetchUsers(token);
          await fetchBookings(token);
          await fetchHotels(token);
        } catch (e) {
          console.error('Failed to get token:', e);
          setIdToken(null);
          setIsAdminAuthorized(false);
          setAuthLoading(false);
        }
      } else {
        setFirebaseUser(null);
        setIdToken(null);
        setIsAdminAuthorized(false);
        setAuthLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  /**
   * Αλλάζει τον ρόλο χρήστη (`free`, `vip`, `unlimited`) μέσω `POST /api/admin/users`

  /**
   * Αλλάζει τον ρόλο χρήστη (`free`, `vip`, `unlimited`) μέσω `POST /api/admin/users`
   * και ενημερώνει άμεσα το αντίστοιχο `customDailyLimit` στο τοπικό state.
   */
  const handleUpdateRole = async (uid: string, newRole: 'free' | 'vip' | 'unlimited') => {
    if (!idToken) return;
    setUpdatingUid(uid);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + idToken,
        },
        body: JSON.stringify({ uid, role: newRole }),
      });

      if (!res.ok) {
        throw new Error('Failed to update role');
      }

      const data = await res.json();
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === uid
            ? { ...u, role: data.role, customDailyLimit: data.customDailyLimit }
            : u
        )
      );
      showToast('Επιτυχής αλλαγή ρόλου σε ' + newRole.toUpperCase() + '!');
    } catch (e) {
      console.error('Update role error:', e);
      alert('Σφάλμα κατά την ενημέρωση του ρόλου.');
    } finally {
      setUpdatingUid(null);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail.trim() || !loginPassword.trim()) return;
    setIsLoggingIn(true);
    setLoginError(null);
    try {
      await signInWithEmailAndPassword(auth, loginEmail.trim(), loginPassword);
    } catch (err: any) {
      console.error('Admin login error:', err);
      setLoginError(err.message || 'Αποτυχία σύνδεσης');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      (u.email && u.email.toLowerCase().includes(searchQuery.toLowerCase())) ||
      u.uid.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;

    if (filterType === 'registered') {
      return !u.isAnonymous && Boolean(u.email);
    }
    return true;
  });

  if (authLoading) {
    return (
      <div className="flex flex-col h-screen items-center justify-center bg-dark-bg text-text-primary p-4">
        <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-sm text-text-muted">Έλεγχος δικαιωμάτων διαχειριστή...</p>
      </div>
    );
  }

  if (!firebaseUser || !isAdminAuthorized) {
    return (
      <div className="flex flex-col h-screen items-center justify-center bg-dark-bg text-text-primary p-6 text-center">
        <div className="max-w-md w-full bg-dark-card border border-dark-border rounded-xl p-8 shadow-xl">
          <div className="text-4xl mb-4">🔒</div>
          <h1 className="text-xl font-bold mb-2">
            {!firebaseUser ? 'Σύνδεση Διαχειριστή' : 'Δεν έχετε πρόσβαση σε αυτή τη σελίδα'}
          </h1>
          <p className="text-sm text-text-muted mb-6">
            {!firebaseUser
              ? 'Παρακαλώ συνδεθείτε με τον λογαριασμό διαχειριστή (ADMIN_EMAIL) για να συνεχίσετε.'
              : 'Ο συνδεδεμένος λογαριασμός δεν διαθέτει δικαιώματα διαχειριστή.'}
          </p>

          {!firebaseUser && (
            <form onSubmit={handleLogin} className="space-y-4 mb-6 text-left">
              <div>
                <label className="block text-xs text-text-muted mb-1">Email</label>
                <input
                  type="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full bg-dark-bg border border-dark-border rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
                  required
                />
              </div>
              <div>
                <label className="block text-xs text-text-muted mb-1">Κωδικός</label>
                <input
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full bg-dark-bg border border-dark-border rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
                  required
                />
              </div>
              {loginError && <p className="text-xs text-red-400">{loginError}</p>}
              <button
                type="submit"
                disabled={isLoggingIn}
                className="w-full bg-accent text-white py-2 rounded-lg text-sm font-medium hover:bg-accent/90 transition-colors disabled:opacity-50"
              >
                {isLoggingIn ? 'Σύνδεση...' : 'Σύνδεση'}
              </button>
            </form>
          )}

          <Link
            href="/"
            className="inline-block px-4 py-2 rounded-lg border border-dark-border bg-dark-bg text-text-muted text-sm font-medium hover:text-text-primary hover:border-accent transition-colors"
          >
            ← Επιστροφή στο Chat
          </Link>
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col min-h-screen bg-dark-bg text-text-primary">
      {toastMessage && (
        <div className="fixed top-4 right-4 z-50 bg-emerald-600 text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg">
          {toastMessage}
        </div>
      )}

      <header className="bg-dark-card border-b border-dark-border px-6 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-bold">🛡️ Admin Panel • Διαχείριση Συστήματος</h1>
          <span className="text-xs bg-accent/20 text-accent px-2.5 py-1 rounded-full border border-accent/30">
            Admin: {firebaseUser.email}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <LanguageDropdown
            language={adminLocale}
            onSelectLanguage={handleSelectAdminLocale}
          />
          <Link
            href="/"
            className="text-xs px-3 py-1.5 rounded-lg border border-dark-border bg-dark-bg text-text-muted hover:text-text-primary hover:border-accent transition-colors"
          >
            ← Επιστροφή στο Chat
          </Link>
        </div>
      </header>

      {/* Tabs */}
      <div className="flex border-b border-dark-border bg-dark-card px-6 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('bookings')}
          className={`py-3 px-6 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'bookings' ? 'border-accent text-accent' : 'border-transparent text-text-muted hover:text-text-primary'
          }`}
        >
          🏨 Κρατήσεις ({bookings.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('hotels')}
          className={`py-3 px-6 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'hotels' ? 'border-accent text-accent' : 'border-transparent text-text-muted hover:text-text-primary'
          }`}
        >
          🏢 Ξενοδοχεία ({hotels.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('users')}
          className={`py-3 px-6 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'users' ? 'border-accent text-accent' : 'border-transparent text-text-muted hover:text-text-primary'
          }`}
        >
          👥 Χρήστες ({users.length})
        </button>
      </div>

      <main className="flex-1 p-6 max-w-7xl w-full mx-auto space-y-6">
        {activeTab === 'bookings' && (
          <AdminBookingsTab
            bookings={bookings}
            isLoading={isLoadingBookings}
            onRefresh={() => idToken && void fetchBookings(idToken)}
            onUpdateStatus={handleUpdateBookingStatus}
          />
        )}

        {activeTab === 'hotels' && idToken && (
          <AdminHotelsTab
            hotels={hotels}
            isLoading={isLoadingHotels}
            idToken={idToken}
            onRefresh={() => fetchHotels(idToken)}
            onToast={showToast}
          />
        )}

        {activeTab === 'users' && (
          <>
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-dark-card p-4 rounded-xl border border-dark-border">
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <input
              type="text"
              placeholder="Αναζήτηση με email ή UID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="px-3 py-2 text-sm bg-dark-bg border border-dark-border rounded-lg text-text-primary focus:outline-none focus:border-accent w-full sm:w-80"
            />
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            <div className="flex rounded-lg border border-dark-border bg-dark-bg p-1 text-xs">
              <button
                type="button"
                onClick={() => setFilterType('all')}
                className={`px-3 py-1.5 rounded-md transition-colors ${
                  filterType === 'all' ? 'bg-accent text-white font-medium' : 'text-text-muted hover:text-text-primary'
                }`}
              >
                Όλοι ({users.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterType('registered')}
                className={`px-3 py-1.5 rounded-md transition-colors ${
                  filterType === 'registered' ? 'bg-accent text-white font-medium' : 'text-text-muted hover:text-text-primary'
                }`}
              >
                Μόνο Εγγεγραμμένοι ({users.filter((u) => !u.isAnonymous && u.email).length})
              </button>
            </div>

            <button
              type="button"
              onClick={() => idToken && fetchUsers(idToken)}
              disabled={isLoadingUsers}
              className="px-3 py-2 text-xs rounded-lg border border-dark-border bg-dark-bg text-text-muted hover:text-text-primary transition-colors disabled:opacity-50"
              title="Ανανέωση λίστας"
            >
              {isLoadingUsers ? '⌛...' : '🔄 Ανανέωση'}
            </button>
          </div>
        </div>
        <div className="bg-dark-card border border-dark-border rounded-xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-dark-border bg-dark-bg/50 text-xs text-text-muted uppercase tracking-wider">
                  <th className="p-4">Χρήστης / Email</th>
                  <th className="p-4">Τύπος</th>
                  <th className="p-4">Τρέχοντα Μηνύματα</th>
                  <th className="p-4">Τρέχων Ρόλος & Όριο</th>
                  <th className="p-4 text-right">Γρήγορη Αλλαγή Ρόλου</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dark-border text-sm">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-text-muted">
                      Δεν βρέθηκαν χρήστες.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const isUpdating = updatingUid === u.uid;
                    return (
                      <tr key={u.uid} className="hover:bg-dark-bg/30 transition-colors">
                        <td className="p-4">
                          <div className="font-medium text-text-primary">
                            {u.email || <span className="text-text-muted italic">Ανώνυμος Χρήστης</span>}
                          </div>
                          <div className="text-xs text-text-muted font-mono mt-0.5">UID: {u.uid}</div>
                        </td>
                        <td className="p-4">
                          {u.isAnonymous ? (
                            <span className="inline-block text-xs bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded">
                              Ανώνυμος (10 συνολικά)
                            </span>
                          ) : (
                            <span className="inline-block text-xs bg-blue-500/10 text-blue-400 border border-blue-500/20 px-2 py-0.5 rounded">
                              Email
                            </span>
                          )}
                        </td>
                        <td className="p-4 font-mono text-xs">
                          {u.isAnonymous ? (
                            <span>{u.totalMessages} / 10 συνολικά</span>
                          ) : (
                            <span>
                              {u.dailyMessagesCount} / {u.customDailyLimit} ημερήσια
                              <span className="text-text-muted block text-[10px]">Τελευταία: {u.lastMessageDate || 'Καμία'}</span>
                            </span>
                          )}
                        </td>
                        <td className="p-4">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-md text-xs font-semibold uppercase ${
                              u.role === 'unlimited'
                                ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                                : u.role === 'vip'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : 'bg-dark-bg text-text-muted border border-dark-border'
                            }`}
                          >
                            {u.role} ({u.customDailyLimit === 999999 ? '∞' : u.customDailyLimit})
                          </span>
                        </td>
                        <td className="p-4 text-right space-x-2">
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => handleUpdateRole(u.uid, 'free')}
                            className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                              u.role === 'free'
                                ? 'bg-accent text-white border-accent'
                                : 'bg-dark-bg text-text-muted border-dark-border hover:border-accent hover:text-text-primary'
                            } disabled:opacity-40`}
                          >
                            Free
                          </button>
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => handleUpdateRole(u.uid, 'vip')}
                            className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                              u.role === 'vip'
                                ? 'bg-emerald-600 text-white border-emerald-500'
                                : 'bg-dark-bg text-text-muted border-dark-border hover:border-emerald-500 hover:text-text-primary'
                            } disabled:opacity-40`}
                          >
                            VIP
                          </button>
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => handleUpdateRole(u.uid, 'unlimited')}
                            className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                              u.role === 'unlimited'
                                ? 'bg-purple-600 text-white border-purple-500'
                                : 'bg-dark-bg text-text-muted border-dark-border hover:border-purple-500 hover:text-text-primary'
                            } disabled:opacity-40`}
                          >
                            Unlimited
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
          </>
        )}

      </main>
    </div>
  );
}