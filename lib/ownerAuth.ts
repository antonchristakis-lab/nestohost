import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebaseAdmin';
import { prisma } from '@/lib/prisma';

export type OwnerAuthSuccess = {
  authorized: true;
  uid: string;
  email: string;
  hotelIds: string[];
};

export type OwnerAuthFailure = {
  authorized: false;
  status: 401 | 403;
  code:
    | 'UNAUTHENTICATED'
    | 'INVALID_TOKEN'
    | 'EMAIL_NOT_VERIFIED'
    | 'NOT_AN_OWNER';
  error: string;
};

export type OwnerAuthResult = OwnerAuthSuccess | OwnerAuthFailure;

export function ownerErrorResponse(result: OwnerAuthFailure) {
  return NextResponse.json(
    { error: result.error, code: result.code },
    { status: result.status }
  );
}

/**
 * Επαληθεύει Firebase ID token ιδιοκτήτη ξενοδοχείου με αυστηρό tenant scoping:
 * - `401` αν λείπει/είναι άκυρο/ανακληθέν το token ή ο χρήστης είναι ανώνυμος.
 * - `403` αν το email δεν είναι επιβεβαιωμένο (`email_verified !== true`) ή δεν
 *   υπάρχει ενεργή εγγραφή `HotelOwner`.
 * - Δένει αυτόματα `firebaseUid` σε εγγραφές που ταιριάζουν με το verified email
 *   και έχουν `firebaseUid === null` (ποτέ δεν υπερισχύει σε ήδη δεμένο διαφορετικό UID).
 */
export async function verifyOwner(req: NextRequest): Promise<OwnerAuthResult> {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      authorized: false,
      status: 401,
      code: 'UNAUTHENTICATED',
      error: 'Unauthorized: Missing Bearer token.',
    };
  }

  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    return {
      authorized: false,
      status: 401,
      code: 'INVALID_TOKEN',
      error: 'Unauthorized: Empty Bearer token.',
    };
  }

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(idToken, true);
  } catch (err) {
    console.error('Owner token verification failed:', err);
    return {
      authorized: false,
      status: 401,
      code: 'INVALID_TOKEN',
      error: 'Unauthorized: Invalid, expired, or revoked token.',
    };
  }

  const email = decoded.email?.trim().toLowerCase() ?? '';
  if (!email) {
    return {
      authorized: false,
      status: 401,
      code: 'UNAUTHENTICATED',
      error: 'Unauthorized: Email account required.',
    };
  }

  if (decoded.email_verified !== true) {
    return {
      authorized: false,
      status: 403,
      code: 'EMAIL_NOT_VERIFIED',
      error: 'Forbidden: Please verify your email address before accessing the owner portal.',
    };
  }

  const matchingOwners = await prisma.hotelOwner.findMany({
    where: {
      isActive: true,
      OR: [
        { firebaseUid: decoded.uid },
        { email, firebaseUid: null },
      ],
    },
    select: {
      id: true,
      hotelId: true,
      firebaseUid: true,
    },
  });

  if (matchingOwners.length === 0) {
    return {
      authorized: false,
      status: 403,
      code: 'NOT_AN_OWNER',
      error: 'Forbidden: This account is not assigned to any hotel.',
    };
  }

  const unboundIds = matchingOwners
    .filter((row) => row.firebaseUid === null)
    .map((row) => row.id);

  if (unboundIds.length > 0) {
    await prisma.hotelOwner.updateMany({
      where: {
        id: { in: unboundIds },
        firebaseUid: null,
      },
      data: {
        firebaseUid: decoded.uid,
      },
    });
  }

  const hotelIds = Array.from(new Set(matchingOwners.map((row) => row.hotelId)));

  return {
    authorized: true,
    uid: decoded.uid,
    email,
    hotelIds,
  };
}
