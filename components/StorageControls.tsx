'use client';

import React from 'react';
import { Locale } from '@/lib/i18n';

export interface Account {
  id: string;
  username: string;
  hasPin: boolean;
}

export interface ServerSession {
  id: string;
  accountId: string;
  title: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  updatedAt: number;
  characterId?: string;
}

interface StorageControlsProps {
  language: Locale;
  user: Account | null;
  authUsername: string;
  authPin: string;
  onAuthUsernameChange: (val: string) => void;
  onAuthPinChange: (val: string) => void;
  showRegisterModal: boolean;
  showLoginModal: boolean;
  onOpenRegister: () => void;
  onOpenLogin: () => void;
  onCloseModals: () => void;
  onRegister: () => void;
  onLogin: () => void;
  onForgotPassword?: () => void;
  isSendingReset?: boolean;
  authFeedback?: { type: 'success' | 'error'; message: string } | null;
  onLogout: () => void;
  onNewServerChat: () => void;
  onWipeAccount: () => void;
}

export default function StorageControls({
  language,
  user,
  authUsername,
  authPin,
  onAuthUsernameChange,
  onAuthPinChange,
  showRegisterModal,
  showLoginModal,
  onOpenRegister,
  onOpenLogin,
  onCloseModals,
  onRegister,
  onLogin,
  onForgotPassword,
  isSendingReset = false,
  authFeedback = null,
  onLogout,
  onNewServerChat,
  onWipeAccount,
}: StorageControlsProps) {
  const labelsByLocale: Record<
    Locale,
    {
      register: string;
      login: string;
      logout: string;
      sync: string;
      syncing: string;
      newChat: string;
      wipe: string;
      pinBadge: string;
      username: string;
      pin: string;
      registerTitle: string;
      loginTitle: string;
      createBtn: string;
      loginBtn: string;
      cancel: string;
      forgotPassword: string;
      sendingReset: string;
    }
  > = {
    el: {
      register: 'Αποθήκευση με Email',
      login: 'Είσοδος',
      logout: 'Αποσύνδεση',
      sync: 'Συγχρονισμός',
      syncing: 'Αποθήκευση...',
      newChat: 'Νέα Συνομιλία',
      wipe: 'Διαγραφή Λογαριασμού & Συνομιλιών',
      pinBadge: 'Firebase',
      username: 'Email',
      pin: 'Κωδικός (τουλάχιστον 6 χαρακτήρες)',
      registerTitle: 'Εγγραφή Λογαριασμού (Opt-in)',
      loginTitle: 'Είσοδος σε Λογαριασμό',
      createBtn: 'Δημιουργία & Αποθήκευση',
      loginBtn: 'Είσοδος',
      cancel: 'Ακύρωση',
      forgotPassword: 'Ξέχασα τον κωδικό μου;',
      sendingReset: 'Αποστολή...',
    },
    en: {
      register: 'Save with Email',
      login: 'Login',
      logout: 'Logout',
      sync: 'Sync',
      syncing: 'Saving...',
      newChat: 'New Chat',
      wipe: 'Delete Account & Chats',
      pinBadge: 'Firebase',
      username: 'Email',
      pin: 'Password (min 6 characters)',
      registerTitle: 'Create Account (Opt-in)',
      loginTitle: 'Login to Account',
      createBtn: 'Create & Save',
      loginBtn: 'Login',
      cancel: 'Cancel',
      forgotPassword: 'Forgot password?',
      sendingReset: 'Sending...',
    },
    it: {
      register: 'Salva con email',
      login: 'Accedi',
      logout: 'Esci',
      sync: 'Sincronizza',
      syncing: 'Salvataggio...',
      newChat: 'Nuova chat',
      wipe: 'Elimina account e chat',
      pinBadge: 'Firebase',
      username: 'Email',
      pin: 'Password (min 6 caratteri)',
      registerTitle: 'Crea account (Opzionale)',
      loginTitle: 'Accedi all’account',
      createBtn: 'Crea e salva',
      loginBtn: 'Accedi',
      cancel: 'Annulla',
      forgotPassword: 'Password dimenticata?',
      sendingReset: 'Invio...',
    },
    es: {
      register: 'Guardar con correo',
      login: 'Iniciar sesión',
      logout: 'Cerrar sesión',
      sync: 'Sincronizar',
      syncing: 'Guardando...',
      newChat: 'Nuevo chat',
      wipe: 'Eliminar cuenta y chats',
      pinBadge: 'Firebase',
      username: 'Correo',
      pin: 'Contraseña (mín. 6 caracteres)',
      registerTitle: 'Crear cuenta (Opcional)',
      loginTitle: 'Iniciar sesión',
      createBtn: 'Crear y guardar',
      loginBtn: 'Entrar',
      cancel: 'Cancelar',
      forgotPassword: '¿Olvidaste tu contraseña?',
      sendingReset: 'Enviando...',
    },
    pt: {
      register: 'Guardar com email',
      login: 'Entrar',
      logout: 'Sair',
      sync: 'Sincronizar',
      syncing: 'A guardar...',
      newChat: 'Nova conversa',
      wipe: 'Eliminar conta e chats',
      pinBadge: 'Firebase',
      username: 'Email',
      pin: 'Palavra-passe (mín. 6 caract.)',
      registerTitle: 'Criar conta (Opcional)',
      loginTitle: 'Iniciar sessão',
      createBtn: 'Criar e guardar',
      loginBtn: 'Entrar',
      cancel: 'Cancelar',
      forgotPassword: 'Esqueceu a palavra-passe?',
      sendingReset: 'A enviar...',
    },
    fr: {
      register: 'Enregistrer par e-mail',
      login: 'Connexion',
      logout: 'Déconnexion',
      sync: 'Synchroniser',
      syncing: 'Enregistrement...',
      newChat: 'Nouveau chat',
      wipe: 'Supprimer compte & chats',
      pinBadge: 'Firebase',
      username: 'E-mail',
      pin: 'Mot de passe (min 6 car.)',
      registerTitle: 'Créer un compte (Optionnel)',
      loginTitle: 'Se connecter',
      createBtn: 'Créer et enregistrer',
      loginBtn: 'Connexion',
      cancel: 'Annuler',
      forgotPassword: 'Mot de passe oublié ?',
      sendingReset: 'Envoi...',
    },
    hr: {
      register: 'Spremi putem e-maila',
      login: 'Prijava',
      logout: 'Odjava',
      sync: 'Sinkroniziraj',
      syncing: 'Spremanje...',
      newChat: 'Novi razgovor',
      wipe: 'Obriši račun i poruke',
      pinBadge: 'Firebase',
      username: 'E-mail',
      pin: 'Lozinka (min 6 znakova)',
      registerTitle: 'Izradi račun (Neobavezno)',
      loginTitle: 'Prijava na račun',
      createBtn: 'Izradi i spremi',
      loginBtn: 'Prijava',
      cancel: 'Odustani',
      forgotPassword: 'Zaboravljena lozinka?',
      sendingReset: 'Slanje...',
    },
    sr: {
      register: 'Sačuvaj putem e-maila',
      login: 'Prijava',
      logout: 'Odjava',
      sync: 'Sinhronizuj',
      syncing: 'Čuvanje...',
      newChat: 'Novi razgovor',
      wipe: 'Obriši nalog i poruke',
      pinBadge: 'Firebase',
      username: 'E-mail',
      pin: 'Lozinka (min 6 karaktera)',
      registerTitle: 'Napravi nalog (Opciono)',
      loginTitle: 'Prijava na nalog',
      createBtn: 'Napravi i sačuvaj',
      loginBtn: 'Prijava',
      cancel: 'Otkaži',
      forgotPassword: 'Zaboravljena lozinka?',
      sendingReset: 'Slanje...',
    },
    de: {
      register: 'Mit E-Mail speichern',
      login: 'Anmelden',
      logout: 'Abmelden',
      sync: 'Synchronisieren',
      syncing: 'Speichern...',
      newChat: 'Neuer Chat',
      wipe: 'Konto & Chats löschen',
      pinBadge: 'Firebase',
      username: 'E-Mail',
      pin: 'Passwort (mind. 6 Zeichen)',
      registerTitle: 'Konto erstellen (Optional)',
      loginTitle: 'Beim Konto anmelden',
      createBtn: 'Erstellen & Speichern',
      loginBtn: 'Anmelden',
      cancel: 'Abbrechen',
      forgotPassword: 'Passwort vergessen?',
      sendingReset: 'Wird gesendet...',
    },
  };
  const labels = labelsByLocale[language];

  return (
    <>
      {!user ? (
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <button
            type="button"
            onClick={onOpenRegister}
            className="text-xs px-3 py-1.5 rounded-full border border-accent/60 bg-accent/15 text-accent hover:bg-accent/25 transition-colors whitespace-nowrap"
          >
            {labels.register}
          </button>
          <button
            type="button"
            onClick={onOpenLogin}
            className="text-xs px-3 py-1.5 rounded-full border border-dark-border bg-dark-bg text-text-primary hover:border-accent hover:text-accent transition-colors whitespace-nowrap"
          >
            {labels.login}
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <span className="text-xs px-2.5 py-1 rounded-full bg-accent/20 text-accent font-medium max-w-full truncate">
            {user.username === 'Anonymous' ? 'Επισκέπτης (Δωρεάν)' : `@${user.username}${user.hasPin ? ` • ${labels.pinBadge}` : ''}`}
          </span>

          <button
            type="button"
            onClick={onNewServerChat}
            className="text-xs px-2.5 py-1 rounded-lg bg-dark-bg border border-dark-border text-text-primary hover:border-accent transition-colors"
          >
            + {labels.newChat}
          </button>


          <button
            type="button"
            onClick={onLogout}
            className="text-xs px-2.5 py-1 rounded-lg bg-dark-bg border border-dark-border text-text-muted hover:text-text-primary transition-colors"
          >
            {labels.logout}
          </button>

          <button
            type="button"
            onClick={onWipeAccount}
            className="text-xs px-2.5 py-1 rounded-lg bg-dark-bg border border-red-500/30 text-red-400 hover:bg-red-500/10 transition-colors"
            title={labels.wipe}
          >
            {labels.wipe}
          </button>
        </div>
      )}

      {(showRegisterModal || showLoginModal) && (
        <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-black/70 p-3 sm:p-4">
          <div className="min-h-full flex items-center justify-center">
            <div className="w-full max-w-sm rounded-2xl bg-dark-card border border-dark-border p-4 sm:p-5 space-y-4 shadow-2xl max-h-[calc(100dvh-1.5rem)] overflow-y-auto">
            <h3 className="text-base font-bold text-text-primary">
              {showRegisterModal ? labels.registerTitle : labels.loginTitle}
            </h3>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-text-muted mb-1">
                  {labels.username}
                </label>
                <input
                  type="email"
                  value={authUsername}
                  onChange={(e) => onAuthUsernameChange(e.target.value)}
                  placeholder="name@example.com"
                  autoComplete="off"
                  className="w-full bg-dark-bg border border-dark-border rounded-xl px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="block text-xs text-text-muted mb-1">
                  {labels.pin}
                </label>
                <input
                  type="password"
                  value={authPin}
                  onChange={(e) => onAuthPinChange(e.target.value)}
                  placeholder="••••"
                  autoComplete="off"
                  className="w-full bg-dark-bg border border-dark-border rounded-xl px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
                />
                {showLoginModal && onForgotPassword && (
                  <div className="mt-1.5 text-right">
                    <button
                      type="button"
                      onClick={onForgotPassword}
                      disabled={isSendingReset}
                      className="text-xs text-accent hover:underline disabled:opacity-50"
                    >
                      {isSendingReset ? labels.sendingReset : labels.forgotPassword}
                    </button>
                  </div>
                )}
              </div>

              {authFeedback && (
                <p
                  className={`text-xs rounded-lg px-3 py-2 border ${
                    authFeedback.type === 'success'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-red-500/10 border-red-500/30 text-red-300'
                  }`}
                >
                  {authFeedback.message}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onCloseModals}
                className="text-xs px-3 py-2 rounded-xl border border-dark-border text-text-muted hover:text-text-primary"
              >
                {labels.cancel}
              </button>
                <button
                  type="button"
                  onClick={showRegisterModal ? onRegister : onLogin}
                  className="text-xs px-4 py-2 rounded-xl font-semibold bg-accent text-white hover:bg-accent/90"
                >
                  {showRegisterModal ? labels.createBtn : labels.loginBtn}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}