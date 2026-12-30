import { NextRequest } from 'next/server';
import { adminAuth, adminDb } from '@/lib/firebaseAdmin';

export type AuthVerificationResult =
  | {
      status: 'anonymous';
    }
  | {
      status: 'invalid';
      error: string;
    }
  | {
      status: 'blocked';
      uid: string;
      reason: string | null;
    }
    | {
      status: 'authenticated';
      uid: string;
      email: string | null;
      emailVerified: boolean;
      signInProvider: string | null;
      isAdmin: boolean;
    };

export async function verifyAuthenticatedUser(
  req: NextRequest
): Promise<AuthVerificationResult> {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { status: 'anonymous' };
  }

  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    return { status: 'invalid', error: 'Missing token' };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(idToken, true);
    const userDoc = await adminDb.collection('users').doc(decoded.uid).get();
    const userData = userDoc.exists ? userDoc.data() : undefined;

    if (userData?.isBlocked === true) {
      return {
        status: 'blocked',
        uid: decoded.uid,
        reason:
          typeof userData.blockedReason === 'string'
            ? userData.blockedReason
            : null,
      };
    }

    return {
      status: 'authenticated',
      uid: decoded.uid,
      email: decoded.email ?? null,
      emailVerified: decoded.email_verified === true,
      signInProvider: decoded.firebase?.sign_in_provider ?? null,
      isAdmin: decoded.admin === true,
    };
  } catch (error) {
    console.error('Verify failed:', error);
    return { status: 'invalid', error: 'Invalid, expired, or revoked token' };
  }
}
