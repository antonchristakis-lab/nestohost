'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  sendEmailVerification,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth } from '@/lib/firebase';
import LanguageDropdown from '@/components/LanguageDropdown';
import { DEFAULT_LOCALE, isLocale, normalizeLocale, type Locale } from '@/lib/i18n';
import { PORTAL_STRINGS } from '@/lib/portalI18n';
import { AdminBookingsTab, type AdminBookingInquiry } from '@/src/components/AdminBookingsTab';
import type { AdminHotel } from '@/src/components/AdminHotelsTab';
import { PortalRoomsTab } from '@/src/components/PortalRoomsTab';
import { PortalWidgetTab } from '@/src/components/PortalWidgetTab';
import { PortalRequestsTab } from '@/src/components/PortalRequestsTab';
import { PortalNotificationsTab } from '@/src/components/PortalNotificationsTab';
import type { GuestRequestDTO, GuestRequestStatus } from '@/lib/guestRequestTypes';

export default function OwnerPortalPage() {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [accessError, setAccessError] = useState<{ code?: string; message: string } | null>(null);

  const [hotels, setHotels] = useState<AdminHotel[]>([]);
  const [selectedHotelId, setSelectedHotelId] = useState<string>('');
  const [bookings, setBookings] = useState<AdminBookingInquiry[]>([]);
  const [isLoadingBookings, setIsLoadingBookings] = useState(false);
  const [requests, setRequests] = useState<GuestRequestDTO[]>([]);
  const [isLoadingRequests, setIsLoadingRequests] = useState(false);
  const [activeTab, setActiveTab] = useState<'bookings' | 'requests' | 'rooms' | 'widget' | 'notifications'>('bookings');
  const [portalLocale, setPortalLocale] = useState<Locale>(DEFAULT_LOCALE);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const t = PORTAL_STRINGS[portalLocale];

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('nestohost_portal_locale');
      if (saved && isLocale(saved)) {
        setPortalLocale(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleSelectPortalLocale = useCallback((next: Locale) => {
    setPortalLocale(next);
    try {
      window.localStorage.setItem('nestohost_portal_locale', next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isSendingVerify, setIsSendingVerify] = useState(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const fetchMe = useCallback(async (token: string) => {
    const res = await fetch('/api/portal/me', {
      headers: { Authorization: 'Bearer ' + token },
      cache: 'no-store',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setHotels([]);
      setAccessError({
        code: data.code,
        message: data.error || `HTTP ${res.status}`,
      });
      return null;
    }
    const list: AdminHotel[] = Array.isArray(data.hotels) ? data.hotels : [];
    setAccessError(null);
    setHotels(list);
    setSelectedHotelId((prev) =>
      prev && list.some((h) => h.id === prev) ? prev : list[0]?.id ?? ''
    );
    try {
      const saved = window.localStorage.getItem('nestohost_portal_locale');
      if ((!saved || !isLocale(saved)) && list[0]?.defaultLanguage) {
        setPortalLocale(normalizeLocale(list[0].defaultLanguage, DEFAULT_LOCALE));
      }
    } catch {
      // ignore storage errors
    }
    return list;
  }, []);

  const fetchBookings = useCallback(async (token: string, hotelId: string) => {
    if (!hotelId) {
      setBookings([]);
      return;
    }
    setIsLoadingBookings(true);
    try {
      const res = await fetch(
        `/api/portal/bookings?hotelId=${encodeURIComponent(hotelId)}`,
        {
          headers: { Authorization: 'Bearer ' + token },
          cache: 'no-store',
        }
      );
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setBookings(Array.isArray(data.bookings) ? data.bookings : []);
      }
    } finally {
      setIsLoadingBookings(false);
    }
  }, []);

  const fetchRequests = useCallback(async (token: string, hotelId: string) => {
    if (!hotelId) {
      setRequests([]);
      return;
    }
    setIsLoadingRequests(true);
    try {
      const res = await fetch(
        `/api/portal/requests?hotelId=${encodeURIComponent(hotelId)}`,
        {
          headers: { Authorization: 'Bearer ' + token },
          cache: 'no-store',
        }
      );
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setRequests(Array.isArray(data.requests) ? data.requests : []);
      }
    } finally {
      setIsLoadingRequests(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user && !user.isAnonymous) {
        setFirebaseUser(user);
        try {
          const token = await user.getIdToken(true);
          setIdToken(token);
          await fetchMe(token);
        } catch (err: any) {
          setAccessError({ message: err?.message || 'Αποτυχία ελέγχου πρόσβασης.' });
          setIdToken(null);
        } finally {
          setAuthLoading(false);
        }
      } else {
        setFirebaseUser(null);
        setIdToken(null);
        setHotels([]);
        setBookings([]);
        setRequests([]);
        setAccessError(null);
        setAuthLoading(false);
      }
    });
    return unsub;
  }, [fetchMe]);

  useEffect(() => {
    if (idToken && selectedHotelId && !accessError) {
      void fetchBookings(idToken, selectedHotelId);
      void fetchRequests(idToken, selectedHotelId);
    }
  }, [idToken, selectedHotelId, accessError, fetchBookings, fetchRequests]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail.trim() || !loginPassword.trim()) return;
    setIsLoggingIn(true);
    setLoginError(null);
    try {
      await signInWithEmailAndPassword(auth, loginEmail.trim(), loginPassword);
    } catch (err: any) {
      setLoginError(err?.message || 'Αποτυχία σύνδεσης.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
  };

  const handleResendVerification = async () => {
    if (!firebaseUser) return;
    setIsSendingVerify(true);
    try {
      await sendEmailVerification(firebaseUser);
      showToast(t.verifySentToast);
    } catch (err: any) {
      alert(err?.message || 'Αποτυχία αποστολής email επιβεβαίωσης.');
    } finally {
      setIsSendingVerify(false);
    }
  };

  const handleUpdateBookingStatus = async (
    id: string,
    status: 'PENDING' | 'CONFIRMED' | 'CANCELLED'
  ) => {
    if (!idToken) return;
    const res = await fetch(`/api/portal/bookings/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + idToken,
      },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      alert(data.error || 'Σφάλμα ενημέρωσης status κράτησης.');
      return;
    }
    setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, status } : b)));
    showToast(t.bookingUpdatedToast(status));
  };

  const handleUpdateRequestStatus = async (id: string, status: GuestRequestStatus) => {
    if (!idToken) return;
    const res = await fetch(`/api/portal/requests/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + idToken,
      },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      alert(data.error || `HTTP ${res.status}`);
      return;
    }
    setRequests((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    showToast(t.requestUpdatedToast(status));
  };

  const openRequestsCount = requests.filter((r) => r.status !== 'DONE').length;

  const selectedHotel = hotels.find((h) => h.id === selectedHotelId) ?? hotels[0] ?? null;

  if (authLoading) {
    return (
      <div className="flex flex-col h-screen items-center justify-center bg-dark-bg text-text-primary p-4">
        <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-sm text-text-muted">{t.checkingAccess}</p>
      </div>
    );
  }

  if (!firebaseUser || accessError || !selectedHotel || !idToken) {
    const isUnverified = accessError?.code === 'EMAIL_NOT_VERIFIED';
    return (
      <div className="flex flex-col min-h-screen items-center justify-center bg-dark-bg text-text-primary p-6 text-center">
        {toastMessage && (
          <div className="fixed top-4 right-4 z-50 bg-emerald-600 text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg">
            {toastMessage}
          </div>
        )}
        <div className="fixed top-4 right-4 z-50">
          <LanguageDropdown
            language={portalLocale}
            onSelectLanguage={handleSelectPortalLocale}
          />
        </div>
        <div className="max-w-md w-full bg-dark-card border border-dark-border rounded-xl p-8 shadow-xl space-y-5">
          <div className="text-4xl">{!firebaseUser ? '🏨' : isUnverified ? '📧' : '🔒'}</div>
          <div>
            <h1 className="text-xl font-bold mb-2">
              {!firebaseUser
                ? t.loginTitle
                : isUnverified
                ? t.verifyTitle
                : t.noAccessTitle}
            </h1>
            <p className="text-sm text-text-muted">
              {!firebaseUser
                ? t.loginSubtitle
                : isUnverified
                ? t.verifySubtitle(firebaseUser.email ?? '')
                : accessError?.message || t.noAccessSubtitle}
            </p>
          </div>

          {!firebaseUser ? (
            <form onSubmit={(e) => void handleLogin(e)} className="space-y-4 text-left">
              <div>
                <label className="block text-xs text-text-muted mb-1">{t.emailLabel}</label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full bg-dark-bg border border-dark-border rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs text-text-muted mb-1">{t.passwordLabel}</label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full bg-dark-bg border border-dark-border rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
                />
              </div>
              {loginError && <p className="text-xs text-red-400">{loginError}</p>}
              <button
                type="submit"
                disabled={isLoggingIn}
                className="w-full bg-white hover:bg-gray-200 text-[#0B0B0F] py-2.5 px-4 rounded-lg text-sm font-bold shadow-md border border-white/20 focus:outline-none focus:ring-2 focus:ring-rose-400 transition-colors disabled:opacity-50"
              >
                {isLoggingIn ? t.signingIn : t.signInBtn}
              </button>
            </form>
          ) : (
            <div className="flex flex-col gap-2">
              {isUnverified && (
                <button
                  type="button"
                  disabled={isSendingVerify}
                  onClick={() => void handleResendVerification()}
                  className="w-full bg-accent text-white py-2 rounded-lg text-xs font-semibold hover:bg-accent/90 disabled:opacity-50"
                >
                  {isSendingVerify ? t.sendingVerify : t.sendVerifyBtn}
                </button>
              )}
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="w-full py-2 rounded-lg border border-dark-border bg-dark-bg text-xs text-text-primary hover:border-accent"
              >
                {t.retryRefresh}
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="w-full py-2 rounded-lg border border-red-500/30 bg-red-500/10 text-xs text-red-400 hover:bg-red-500/20"
              >
                {t.logout}
              </button>
            </div>
          )}

          <Link
            href="/"
            className="inline-block px-4 py-2 rounded-lg border border-dark-border bg-dark-bg text-text-muted text-xs hover:text-text-primary hover:border-accent"
          >
            {t.backHome}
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

      <header className="bg-dark-card border-b border-dark-border px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <h1 className="text-lg font-bold whitespace-nowrap">🏨 {t.portalTitle}</h1>
          {hotels.length > 1 ? (
            <select
              value={selectedHotel.id}
              onChange={(e) => setSelectedHotelId(e.target.value)}
              className="bg-dark-bg border border-dark-border rounded-lg px-3 py-1.5 text-xs font-semibold text-text-primary focus:outline-none focus:border-accent"
            >
              {hotels.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} {h.isActive ? '' : t.inactiveTag}
                </option>
              ))}
            </select>
          ) : (
            <span className="text-xs bg-accent/20 text-accent px-2.5 py-1 rounded-full border border-accent/30 font-medium">
              {selectedHotel.name}
            </span>
          )}
          <span className="text-xs text-text-muted hidden sm:inline">{firebaseUser.email}</span>
        </div>

        <div className="flex items-center gap-2">
          <LanguageDropdown
            language={portalLocale}
            onSelectLanguage={handleSelectPortalLocale}
          />
          <Link
            href="/"
            className="text-xs px-3 py-1.5 rounded-lg border border-dark-border bg-dark-bg text-text-muted hover:text-text-primary hover:border-accent whitespace-nowrap"
          >
            {t.backHome}
          </Link>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="text-xs px-3 py-1.5 rounded-lg border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 whitespace-nowrap"
          >
            {t.logout}
          </button>
        </div>
      </header>

      <div className="flex border-b border-dark-border bg-dark-card px-2 sm:px-6 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('bookings')}
          className={`py-3 px-4 sm:px-6 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'bookings'
              ? 'border-accent text-accent'
              : 'border-transparent text-text-muted hover:text-text-primary'
          }`}
        >
          📋 {t.tabBookings} ({bookings.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('requests')}
          className={`py-3 px-4 sm:px-6 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'requests'
              ? 'border-accent text-accent'
              : 'border-transparent text-text-muted hover:text-text-primary'
          }`}
        >
          🛎️ {t.tabRequests} ({openRequestsCount > 0 ? `${openRequestsCount}/${requests.length}` : requests.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('rooms')}
          className={`py-3 px-4 sm:px-6 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'rooms'
              ? 'border-accent text-accent'
              : 'border-transparent text-text-muted hover:text-text-primary'
          }`}
        >
          🛏️ {t.tabRooms} ({selectedHotel.roomTypes.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('widget')}
          className={`py-3 px-4 sm:px-6 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'widget'
              ? 'border-accent text-accent'
              : 'border-transparent text-text-muted hover:text-text-primary'
          }`}
        >
          🧩 {t.tabWidget}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('notifications')}
          className={`py-3 px-4 sm:px-6 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'notifications'
              ? 'border-accent text-accent'
              : 'border-transparent text-text-muted hover:text-text-primary'
          }`}
        >
          🔔 {t.tabNotifications}
        </button>
      </div>

      <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
        {activeTab === 'bookings' && (
          <AdminBookingsTab
            bookings={bookings}
            isLoading={isLoadingBookings}
            onRefresh={() => void fetchBookings(idToken, selectedHotel.id)}
            onUpdateStatus={handleUpdateBookingStatus}
            locale={portalLocale}
          />
        )}

        {activeTab === 'requests' && (
          <PortalRequestsTab
            requests={requests}
            isLoading={isLoadingRequests}
            onRefresh={() => void fetchRequests(idToken, selectedHotel.id)}
            onUpdateStatus={handleUpdateRequestStatus}
            locale={portalLocale}
          />
        )}

        {activeTab === 'rooms' && (
          <PortalRoomsTab
            hotel={selectedHotel}
            idToken={idToken}
            onRefresh={async () => {
              await fetchMe(idToken);
            }}
            onToast={showToast}
            locale={portalLocale}
          />
        )}

        {activeTab === 'widget' && (
          <PortalWidgetTab
            hotel={selectedHotel}
            idToken={idToken}
            onSaved={async () => {
              await fetchMe(idToken);
            }}
            onToast={showToast}
            locale={portalLocale}
          />
        )}

        {activeTab === 'notifications' && (
          <PortalNotificationsTab
            hotel={selectedHotel}
            idToken={idToken}
            onSaved={async () => {
              await fetchMe(idToken);
            }}
            onToast={showToast}
            locale={portalLocale}
            onBusinessLanguageSaved={handleSelectPortalLocale}
          />
        )}
      </main>
    </div>
  );
}
