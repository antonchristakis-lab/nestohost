import { initializeApp, getApps, cert, App } from 'firebase-admin/app';
import { getAuth, Auth } from 'firebase-admin/auth';
import { getFirestore, Firestore } from 'firebase-admin/firestore';

/**
 * Αρχικοποιεί (singleton) το Firebase Admin SDK στον server χρησιμοποιώντας
 * τις μεταβλητές περιβάλλοντος FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL και FIREBASE_PRIVATE_KEY.
 * Τα exported instances (`adminApp`, `adminAuth`, `adminDb`) χρησιμοποιούνται από όλα τα API routes.
 */
let adminApp: App;
let adminAuth: Auth;
let adminDb: Firestore;

if (!getApps().length) {
  adminApp = initializeApp({
    credential: cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      // Μετατρέπει τα escaped '\n' από το .env σε πραγματικές αλλαγές γραμμής για το PEM key
      privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    }),
  });
} else {
  adminApp = getApps()[0];
}

adminAuth = getAuth(adminApp);
adminDb = getFirestore(adminApp);

export { adminApp, adminAuth, adminDb };