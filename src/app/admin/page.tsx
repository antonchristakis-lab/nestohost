'use client';

import { useState, useEffect } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, User as FirebaseUser } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import Link from 'next/link';
import { AdminBookingsTab, type AdminBookingInquiry } from '@/src/components/AdminBookingsTab';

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

interface AdminCharacter {
  id: string;
  name: string;
  age: number;
  tagline: string;
  avatarUrl: string;
  tags: string[];
  greeting: string;
  systemPrompt: string;
  isActive: boolean;
  translations?: Record<string, { name?: string; tagline?: string; tags?: string[] | string; greeting?: string; systemPrompt?: string }>;
}

/**
 * Σελίδα Admin Panel (`/admin`) για διαχείριση χρηστών (ρόλοι/όρια) και AI χαρακτήρων
 * (δημιουργία, επεξεργασία, ανέβασμα/συμπίεση εικόνας και αυτόματη μετάφραση σε EN, SE, DE).
 * Η πρόσβαση επαληθεύεται στον server βάσει του `ADMIN_EMAIL`.
 */
export default function AdminPanel() {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isAdminAuthorized, setIsAdminAuthorized] = useState(false);
  const [activeTab, setActiveTab] = useState<'bookings' | 'users' | 'characters'>('bookings');
  const [bookings, setBookings] = useState<AdminBookingInquiry[]>([]);
  const [isLoadingBookings, setIsLoadingBookings] = useState(false);

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'registered'>('all');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);

  // Characters state
  const [characters, setCharacters] = useState<AdminCharacter[]>([]);
  const [isLoadingCharacters, setIsLoadingCharacters] = useState(false);
  const [charId, setCharId] = useState<string | null>(null);
  const [charAge, setCharAge] = useState('25');
  const [charAvatarUrl, setCharAvatarUrl] = useState('');
  const [charIsActive, setCharIsActive] = useState(true);
  const [isSavingChar, setIsSavingChar] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [formLang, setFormLang] = useState<'el' | 'en' | 'se' | 'de'>('el');
  const [isTranslating, setIsTranslating] = useState(false);

  const [charTranslations, setCharTranslations] = useState<
    Record<'el' | 'en' | 'se' | 'de', { name: string; tagline: string; tags: string; greeting: string; systemPrompt: string }>
  >({
    el: { name: '', tagline: '', tags: '', greeting: '', systemPrompt: '' },
    en: { name: '', tagline: '', tags: '', greeting: '', systemPrompt: '' },
    se: { name: '', tagline: '', tags: '', greeting: '', systemPrompt: '' },
    de: { name: '', tagline: '', tags: '', greeting: '', systemPrompt: '' },
  });

  const updateCurrentLangField = (field: 'name' | 'tagline' | 'tags' | 'greeting' | 'systemPrompt', val: string) => {
    setCharTranslations((prev) => ({
      ...prev,
      [formLang]: {
        ...prev[formLang],
        [field]: val,
      },
    }));
  };

  /**
   * Καλεί το `/api/admin/translate-character` για αυτόματη μετάφραση των ελληνικών πεδίων
   * του χαρακτήρα σε Αγγλικά (EN), Σουηδικά (SE) και Γερμανικά (DE).
   */
  const handleAutoTranslate = async () => {
    if (!idToken) return;
    const elFields = charTranslations.el;
    if (!elFields.name.trim() || !elFields.greeting.trim() || !elFields.systemPrompt.trim()) {
      alert('Συμπληρώστε πρώτα τα βασικά ελληνικά πεδία (Όνομα, Greeting, System Prompt) πριν τη μετάφραση.');
      return;
    }

    setIsTranslating(true);
    try {
      const res = await fetch('/api/admin/translate-character', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + idToken,
        },
        body: JSON.stringify({
          name: elFields.name,
          tagline: elFields.tagline,
          tags: elFields.tags,
          greeting: elFields.greeting,
          systemPrompt: elFields.systemPrompt,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Translation failed');
      }

      const data = await res.json();
      const formatTags = (tags?: string[] | string) =>
        Array.isArray(tags) ? tags.join(', ') : (typeof tags === 'string' ? tags : '');
      const sePrimary = data.se;
      const seFallback = data.sv;
      const resolvedSeTags = formatTags(sePrimary?.tags) || formatTags(seFallback?.tags);

      setCharTranslations((prev) => ({
        el: prev.el,
        en: {
          name: data.en?.name || prev.en.name,
          tagline: data.en?.tagline || prev.en.tagline,
          tags: formatTags(data.en?.tags) || prev.en.tags,
          greeting: data.en?.greeting || prev.en.greeting,
          systemPrompt: data.en?.systemPrompt || prev.en.systemPrompt,
        },
        se: {
          name: sePrimary?.name || seFallback?.name || prev.se.name,
          tagline: sePrimary?.tagline || seFallback?.tagline || prev.se.tagline,
          tags: resolvedSeTags || prev.se.tags,
          greeting: sePrimary?.greeting || seFallback?.greeting || prev.se.greeting,
          systemPrompt: sePrimary?.systemPrompt || seFallback?.systemPrompt || prev.se.systemPrompt,
        },
        de: {
          name: data.de?.name || prev.de.name,
          tagline: data.de?.tagline || prev.de.tagline,
          tags: formatTags(data.de?.tags) || prev.de.tags,
          greeting: data.de?.greeting || prev.de.greeting,
          systemPrompt: data.de?.systemPrompt || prev.de.systemPrompt,
        },
      }));

      showToast('Η αυτόματη μετάφραση ολοκληρώθηκε επιτυχώς για EN, SE, DE!');
    } catch (err: any) {
      console.error('Auto translate error:', err);
      alert(err.message || 'Αποτυχία αυτόματης μετάφρασης.');
    } finally {
      setIsTranslating(false);
    }
  };
  /**
   * Συμπιέζει την επιλεγμένη εικόνα στον browser (μέγιστη διάσταση 800px, JPEG 85%)
   * και την ανεβάζει μέσω `POST /api/admin/upload`.
   */
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !idToken) return;

    setIsUploadingImage(true);
    try {
      const compressedBlob = await new Promise<Blob>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (event) => {
          const img = new Image();
          img.onload = () => {
            const canvas = document.createElement('canvas');
            let width = img.width;
            let height = img.height;
            const maxDim = 800;

            if (width > height) {
              if (width > maxDim) {
                height = Math.round((height * maxDim) / width);
                width = maxDim;
              }
            } else {
              if (height > maxDim) {
                width = Math.round((width * maxDim) / height);
                height = maxDim;
              }
            }

            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              reject(new Error('Canvas context failed'));
              return;
            }
            ctx.drawImage(img, 0, 0, width, height);

            canvas.toBlob(
              (blob) => {
                if (blob) resolve(blob);
                else reject(new Error('Canvas to Blob failed'));
              },
              'image/jpeg',
              0.85
            );
          };
          img.onerror = reject;
          img.src = event.target?.result as string;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const formData = new FormData();
      formData.append('file', compressedBlob, file.name.replace(/\.[^/.]+$/, '') + '.jpg');

      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + idToken,
        },
        body: formData,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Upload failed');
      }

      const data = await res.json();
      if (data.url) {
        setCharAvatarUrl(data.url);
        showToast('Η εικόνα ανέβηκε και συμπιέστηκε επιτυχώς!');
      }
    } catch (err: any) {
      console.error('Image upload error:', err);
      alert(err.message || 'Αποτυχία ανεβάσματος εικόνας.');
    } finally {
      setIsUploadingImage(false);
      e.target.value = '';
    }
  };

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

  /**
   * Φέρνει όλους τους AI χαρακτήρες από το `GET /api/admin/characters`.
   */
  const fetchCharacters = async (token: string) => {
    setIsLoadingCharacters(true);
    try {
      const res = await fetch('/api/admin/characters', {
        headers: {
          Authorization: 'Bearer ' + token,
        },
      });
      if (res.ok) {
        const data = await res.json();
        setCharacters(Array.isArray(data.characters) ? data.characters : []);
      }
    } catch (e) {
      console.error('Fetch characters error:', e);
    } finally {
      setIsLoadingCharacters(false);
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
          await fetchCharacters(token);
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

  const handleResetCharForm = () => {
    setCharId(null);
    setCharAge('25');
    setCharAvatarUrl('');
    setCharIsActive(true);
    setFormLang('el');
    setCharTranslations({
      el: { name: '', tagline: '', tags: '', greeting: '', systemPrompt: '' },
      en: { name: '', tagline: '', tags: '', greeting: '', systemPrompt: '' },
      se: { name: '', tagline: '', tags: '', greeting: '', systemPrompt: '' },
      de: { name: '', tagline: '', tags: '', greeting: '', systemPrompt: '' },
    });
  };

  /**
   * Δημιουργεί ή ενημερώνει έναν χαρακτήρα AI (`POST /api/admin/characters`)
   * με όλες τις μεταφράσεις (EL, EN, SE, DE) και έλεγχο ηλικίας 18+.
   */
  const handleSaveCharacter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idToken) return;
    const ageNum = parseInt(charAge, 10);
    const el = charTranslations.el;
    if (!el.name.trim() || isNaN(ageNum) || ageNum < 18) {
      alert('Συμπληρώστε έγκυρο ελληνικό όνομα και ηλικία (τουλάχιστον 18).');
      return;
    }

    setIsSavingChar(true);
    try {
      const cleanLangFields = (langData: { name: string; tagline: string; tags: string; greeting: string; systemPrompt: string }) => ({
        name: langData.name.trim(),
        tagline: langData.tagline.trim(),
        tags: langData.tags.split(',').map((t) => t.trim()).filter(Boolean),
        greeting: langData.greeting.trim(),
        systemPrompt: langData.systemPrompt.trim(),
      });

      const formattedTranslations = {
        el: cleanLangFields(el),
        en: cleanLangFields(charTranslations.en),
        se: cleanLangFields(charTranslations.se),
        de: cleanLangFields(charTranslations.de),
      };

      const res = await fetch('/api/admin/characters', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + idToken,
        },
        body: JSON.stringify({
          id: charId || undefined,
          name: el.name.trim(),
          age: ageNum,
          tagline: el.tagline.trim(),
          avatarUrl: charAvatarUrl.trim(),
          tags: formattedTranslations.el.tags,
          greeting: el.greeting.trim(),
          systemPrompt: el.systemPrompt.trim(),
          isActive: charIsActive,
          translations: formattedTranslations,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to save character');
      }

      await fetchCharacters(idToken);
      handleResetCharForm();
      showToast('Ο χαρακτήρας αποθηκεύτηκε επιτυχώς!');
    } catch (e: any) {
      console.error('Save character error:', e);
      alert(e.message || 'Σφάλμα αποθήκευσης χαρακτήρα.');
    } finally {
      setIsSavingChar(false);
    }
  };

  const handleEditCharacter = (c: AdminCharacter) => {
    setCharId(c.id);
    setCharAge(String(c.age || 25));
    setCharAvatarUrl(c.avatarUrl || '');
    setCharIsActive(c.isActive !== false);

    if (c.translations) {
      const formatTags = (tags?: string[] | string) =>
        Array.isArray(tags) ? tags.join(', ') : (typeof tags === 'string' ? tags : '');
      const seTrans = c.translations.se;
      const svTrans = c.translations.sv;

      setCharTranslations({
        el: {
          name: c.translations.el?.name || c.name || '',
          tagline: c.translations.el?.tagline || c.tagline || '',
          tags: formatTags(c.translations.el?.tags) || formatTags(c.tags),
          greeting: c.translations.el?.greeting || c.greeting || '',
          systemPrompt: c.translations.el?.systemPrompt || c.systemPrompt || '',
        },
        en: {
          name: c.translations.en?.name || '',
          tagline: c.translations.en?.tagline || '',
          tags: formatTags(c.translations.en?.tags),
          greeting: c.translations.en?.greeting || '',
          systemPrompt: c.translations.en?.systemPrompt || '',
        },
        se: {
          name: seTrans?.name || svTrans?.name || '',
          tagline: seTrans?.tagline || svTrans?.tagline || '',
          tags: formatTags(seTrans?.tags) || formatTags(svTrans?.tags),
          greeting: seTrans?.greeting || svTrans?.greeting || '',
          systemPrompt: seTrans?.systemPrompt || svTrans?.systemPrompt || '',
        },
        de: {
          name: c.translations.de?.name || '',
          tagline: c.translations.de?.tagline || '',
          tags: formatTags(c.translations.de?.tags),
          greeting: c.translations.de?.greeting || '',
          systemPrompt: c.translations.de?.systemPrompt || '',
        },
      });
    } else {
      setCharTranslations({
        el: {
          name: c.name || '',
          tagline: c.tagline || '',
          tags: Array.isArray(c.tags) ? c.tags.join(', ') : '',
          greeting: c.greeting || '',
          systemPrompt: c.systemPrompt || '',
        },
        en: { name: '', tagline: '', tags: '', greeting: '', systemPrompt: '' },
        se: { name: '', tagline: '', tags: '', greeting: '', systemPrompt: '' },
        de: { name: '', tagline: '', tags: '', greeting: '', systemPrompt: '' },
      });
    }
    setFormLang('el');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteCharacter = async (id: string) => {
    if (!idToken || !window.confirm('Είστε σίγουρος/η ότι θέλετε να διαγράψετε αυτόν τον χαρακτήρα;')) return;
    try {
      const res = await fetch(`/api/admin/characters?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {
          Authorization: 'Bearer ' + idToken,
        },
      });
      if (!res.ok) throw new Error('Failed to delete character');
      await fetchCharacters(idToken);
      showToast('Ο χαρακτήρας διαγράφηκε.');
    } catch (e) {
      console.error('Delete character error:', e);
      alert('Σφάλμα διαγραφής χαρακτήρα.');
    }
  };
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

      <header className="bg-dark-card border-b border-dark-border px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-bold">🛡️ Admin Panel • Διαχείριση Συστήματος</h1>
          <span className="text-xs bg-accent/20 text-accent px-2.5 py-1 rounded-full border border-accent/30">
            Admin: {firebaseUser.email}
          </span>
        </div>
        <Link
          href="/"
          className="text-xs px-3 py-1.5 rounded-lg border border-dark-border bg-dark-bg text-text-muted hover:text-text-primary hover:border-accent transition-colors"
        >
          ← Επιστροφή στο Chat
        </Link>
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
          onClick={() => setActiveTab('users')}
          className={`py-3 px-6 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'users' ? 'border-accent text-accent' : 'border-transparent text-text-muted hover:text-text-primary'
          }`}
        >
          👥 Χρήστες ({users.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('characters')}
          className={`py-3 px-6 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'characters' ? 'border-accent text-accent' : 'border-transparent text-text-muted hover:text-text-primary'
          }`}
        >
          🎭 Χαρακτήρες ({characters.length})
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

        {activeTab === 'characters' && (
          <div className="space-y-6">
            <div className="bg-dark-card border border-dark-border rounded-xl p-6 shadow-xl">
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-dark-border">
                <h2 className="text-base font-bold">
                  {charId ? `Επεξεργασία Χαρακτήρα: ${charTranslations.el.name}` : '➕ Δημιουργία Νέου Χαρακτήρα AI'}
                </h2>
                {charId && (
                  <button
                    type="button"
                    onClick={handleResetCharForm}
                    className="text-xs px-3 py-1.5 rounded-lg border border-dark-border bg-dark-bg text-text-muted hover:text-text-primary"
                  >
                    Ακύρωση Επεξεργασίας
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveCharacter} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-dark-border">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-text-muted">Γλώσσα Φόρμας:</span>
                    {(['el', 'en', 'se', 'de'] as const).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setFormLang(lang)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase transition-colors ${
                          formLang === lang ? 'bg-accent text-white' : 'bg-dark-bg text-text-muted hover:text-text-primary border border-dark-border'
                        }`}
                      >
                        {lang === 'el' ? '🇬🇷 EL' : lang === 'en' ? '🇬🇧 EN' : lang === 'se' ? '🇸🇪 SE' : '🇩🇪 DE'}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleAutoTranslate}
                    disabled={isTranslating}
                    className="px-4 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold transition-colors disabled:opacity-50 flex items-center gap-1.5"
                  >
                    {isTranslating ? '⌛ Μετάφραση...' : '✨ Αυτόματη Μετάφραση (EN, SE, DE)'}
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs text-text-muted mb-1">Όνομα Χαρακτήρα ({formLang.toUpperCase()}) *</label>
                    <input
                      type="text"
                      value={charTranslations[formLang].name}
                      onChange={(e) => updateCurrentLangField('name', e.target.value)}
                      placeholder="π.χ. Μαρίκα"
                      className="w-full bg-dark-bg border border-dark-border rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-text-muted mb-1">Ηλικία (18+) *</label>
                    <input
                      type="number"
                      min={18}
                      value={charAge}
                      onChange={(e) => setCharAge(e.target.value)}
                      className="w-full bg-dark-bg border border-dark-border rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
                      required
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-xs text-text-muted mb-1">Φωτογραφία / Avatar (URL ή Ανέβασμα)</label>
                    <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
                      <input
                        type="text"
                        value={charAvatarUrl}
                        onChange={(e) => setCharAvatarUrl(e.target.value)}
                        placeholder="/avatars/12.webp ή /uploads/characters/..."
                        className="flex-1 w-full bg-dark-bg border border-dark-border rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
                      />
                      <label className="cursor-pointer px-4 py-2 rounded-lg bg-dark-bg border border-dark-border text-xs font-medium text-text-primary hover:border-accent transition-colors flex items-center gap-2 whitespace-nowrap">
                        <span>{isUploadingImage ? '⌛ Συμπίεση & Ανέβασμα...' : '📁 Ανέβασμα από Υπολογιστή'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleImageUpload}
                          disabled={isUploadingImage}
                          className="hidden"
                        />
                      </label>
                      {charAvatarUrl && (
                        <div className="w-12 h-12 rounded-full overflow-hidden border border-dark-border shrink-0 bg-dark-bg flex items-center justify-center">
                          <img src={charAvatarUrl} alt="Preview" className="w-full h-full object-cover" onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }} />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-text-muted mb-1">Τίτλος / Ιδιότητα (Tagline) ({formLang.toUpperCase()})</label>
                    <input
                      type="text"
                      value={charTranslations[formLang].tagline}
                      onChange={(e) => updateCurrentLangField('tagline', e.target.value)}
                      placeholder="π.χ. Χορεύτρια καμπαρέ"
                      className="w-full bg-dark-bg border border-dark-border rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-text-muted mb-1">Ετικέτες (Tags με κόμμα) ({formLang.toUpperCase()})</label>
                    <input
                      type="text"
                      value={charTranslations[formLang].tags}
                      onChange={(e) => updateCurrentLangField('tags', e.target.value)}
                      placeholder="π.χ. Καμπαρέ, Ρομαντικό, Μυστήριο"
                      className="w-full bg-dark-bg border border-dark-border rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-text-muted mb-1">Αρχικό Μήνυμα (Greeting) ({formLang.toUpperCase()}) *</label>
                  <textarea
                    rows={3}
                    value={charTranslations[formLang].greeting}
                    onChange={(e) => updateCurrentLangField('greeting', e.target.value)}
                    placeholder="π.χ. *Τα φώτα της σκηνής έχουν χαμηλώσει...* «Αργήσατε λίγο...»"
                    className="w-full bg-dark-bg border border-dark-border rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs text-text-muted mb-1">System Prompt ({formLang.toUpperCase()}) *</label>
                  <textarea
                    rows={4}
                    value={charTranslations[formLang].systemPrompt}
                    onChange={(e) => updateCurrentLangField('systemPrompt', e.target.value)}
                    placeholder="Περιγράψτε τον χαρακτήρα, την προσωπικότητα, τον τόνο και τη συμπεριφορά του..."
                    className="w-full bg-dark-bg border border-dark-border rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent font-mono text-xs"
                    required
                  />
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="isActiveCheck"
                    checked={charIsActive}
                    onChange={(e) => setCharIsActive(e.target.checked)}
                    className="w-4 h-4 accent-accent"
                  />
                  <label htmlFor="isActiveCheck" className="text-sm text-text-primary cursor-pointer">
                    Ενεργός (Ορατός στο Chat)
                  </label>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  {charId && (
                    <button
                      type="button"
                      onClick={handleResetCharForm}
                      className="px-4 py-2 text-xs rounded-lg border border-dark-border bg-dark-bg text-text-muted hover:text-text-primary"
                    >
                      Ακύρωση
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={isSavingChar}
                    className="px-5 py-2 rounded-lg bg-accent text-white text-sm font-semibold hover:bg-accent/90 transition-colors disabled:opacity-50"
                  >
                    {isSavingChar ? 'Αποθήκευση...' : charId ? 'Ενημέρωση Χαρακτήρα' : 'Δημιουργία Χαρακτήρα'}
                  </button>
                </div>
              </form>
            </div>
            {/* Characters List */}
            <div className="bg-dark-card border border-dark-border rounded-xl overflow-hidden shadow-xl">
              <div className="p-4 border-b border-dark-border flex items-center justify-between">
                <h3 className="text-sm font-bold">Λίστα Χαρακτήρων Firestore ({characters.length})</h3>
                <button
                  type="button"
                  onClick={() => idToken && fetchCharacters(idToken)}
                  disabled={isLoadingCharacters}
                  className="px-3 py-1.5 text-xs rounded-lg border border-dark-border bg-dark-bg text-text-muted hover:text-text-primary"
                >
                  {isLoadingCharacters ? '⌛...' : '🔄 Ανανέωση'}
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-dark-border bg-dark-bg/50 text-xs text-text-muted uppercase tracking-wider">
                      <th className="p-4">Χαρακτήρας</th>
                      <th className="p-4">Ηλικία & Tags</th>
                      <th className="p-4">Τίτλος / Tagline</th>
                      <th className="p-4">Κατάσταση</th>
                      <th className="p-4 text-right">Ενέργειες</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-dark-border text-sm">
                    {characters.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-text-muted">
                          Δεν βρέθηκαν αποθηκευμένοι χαρακτήρες στο Firestore.
                        </td>
                      </tr>
                    ) : (
                      characters.map((c) => (
                        <tr key={c.id} className="hover:bg-dark-bg/30 transition-colors">
                          <td className="p-4">
                            <div className="flex items-center gap-3">
                              {c.avatarUrl ? (
                                <img src={c.avatarUrl} alt={c.name} className="w-10 h-10 rounded-full object-cover border border-dark-border" />
                              ) : (
                                <div className="w-10 h-10 rounded-full bg-accent/20 text-accent flex items-center justify-center font-bold">
                                  {c.name.slice(0, 1)}
                                </div>
                              )}
                              <div>
                                <div className="font-bold text-text-primary">{c.name}</div>
                                <div className="text-[10px] text-text-muted font-mono">ID: {c.id}</div>
                              </div>
                            </div>
                          </td>
                          <td className="p-4 text-xs">
                            <div>{c.age} ετών</div>
                            <div className="text-text-muted">{Array.isArray(c.tags) ? c.tags.join(', ') : ''}</div>
                          </td>
                          <td className="p-4 text-xs text-text-muted max-w-xs truncate">
                            {c.tagline || '—'}
                          </td>
                          <td className="p-4">
                            {c.isActive !== false ? (
                              <span className="inline-block text-[11px] bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded-full font-medium">
                                Ενεργός
                              </span>
                            ) : (
                              <span className="inline-block text-[11px] bg-amber-500/15 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded-full font-medium">
                                Κρυφός
                              </span>
                            )}
                          </td>
                          <td className="p-4 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() => handleEditCharacter(c)}
                              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-dark-border bg-dark-bg text-text-primary hover:border-accent transition-colors"
                            >
                              ✏️ Επεξεργασία
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCharacter(c.id)}
                              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors"
                            >
                              🗑️ Διαγραφή
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}