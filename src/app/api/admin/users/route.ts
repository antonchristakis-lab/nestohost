import { NextRequest, NextResponse } from 'next/server';
import { adminAuth, adminDb } from '@/lib/firebaseAdmin';

async function verifyAdminEmail(req: NextRequest): Promise<{ authorized: boolean; email?: string }> {
  const adminEmailEnv = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!adminEmailEnv) {
    return { authorized: false };
  }

  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { authorized: false };
  }

  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    return { authorized: false };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(idToken, true);
    const userEmail = decoded.email?.trim().toLowerCase();
    if (userEmail && userEmail === adminEmailEnv) {
      return { authorized: true, email: userEmail };
    }
    return { authorized: false };
  } catch (err) {
    console.error('Admin token verification failed:', err);
    return { authorized: false };
  }
}

export async function GET(req: NextRequest) {
  try {
    const { authorized } = await verifyAdminEmail(req);
    if (!authorized) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // List users from Firebase Auth (up to 100)
    const listResult = await adminAuth.listUsers(100);
    const authUsersMap = new Map<string, { email: string | null; isAnonymous: boolean; creationTime: string }>();

    for (const userRecord of listResult.users) {
      authUsersMap.set(userRecord.uid, {
        email: userRecord.email || null,
        isAnonymous: !userRecord.email,
        creationTime: userRecord.metadata.creationTime,
      });
    }

    // Fetch users from Firestore
    const usersSnap = await adminDb.collection('users').get();
    const firestoreUsersMap = new Map<string, any>();

    for (const docSnap of usersSnap.docs) {
      firestoreUsersMap.set(docSnap.id, docSnap.data());
    }

    // Combine both
    const allUids = new Set([...authUsersMap.keys(), ...firestoreUsersMap.keys()]);
    const usersList: any[] = [];

    for (const uid of allUids) {
      const authData = authUsersMap.get(uid);
      const fsData = firestoreUsersMap.get(uid) || {};

      usersList.push({
        uid,
        email: authData?.email || fsData.email || null,
        isAnonymous: authData ? authData.isAnonymous : (fsData.isAnonymous ?? true),
        totalMessages: fsData.totalMessages || 0,
        dailyMessagesCount: fsData.dailyMessagesCount || 0,
        lastMessageDate: fsData.lastMessageDate || null,
        role: fsData.role || (fsData.isAnonymous === true ? 'free' : 'free'),
        customDailyLimit: fsData.customDailyLimit || (fsData.role === 'vip' ? 600 : fsData.role === 'unlimited' ? 999999 : 30),
        creationTime: authData?.creationTime || null,
      });
    }

    return NextResponse.json({ users: usersList });
  } catch (e) {
    console.error('Admin GET users error:', e);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { authorized } = await verifyAdminEmail(req);
    if (!authorized) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const { uid, role } = body as { uid?: string; role?: string };

    if (!uid || typeof uid !== 'string' || !role || typeof role !== 'string') {
      return NextResponse.json({ error: 'Missing or invalid uid/role' }, { status: 400 });
    }

    const cleanRole = role.trim().toLowerCase();
    if (!['free', 'vip', 'unlimited'].includes(cleanRole)) {
      return NextResponse.json({ error: 'Invalid role. Must be free, vip, or unlimited' }, { status: 400 });
    }

    let customDailyLimit = 30;
    if (cleanRole === 'vip') {
      customDailyLimit = 600;
    } else if (cleanRole === 'unlimited') {
      customDailyLimit = 999999;
    } else {
      customDailyLimit = 30;
    }

    const userDocRef = adminDb.collection('users').doc(uid.trim());
    await userDocRef.set(
      {
        role: cleanRole,
        customDailyLimit,
      },
      { merge: true }
    );

    return NextResponse.json({
      ok: true,
      uid: uid.trim(),
      role: cleanRole,
      customDailyLimit,
    });
  } catch (e) {
    console.error('Admin POST role error:', e);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}