import { NextRequest, NextResponse } from 'next/server';
import { adminAuth, adminDb } from '@/lib/firebaseAdmin';
import { FieldValue } from 'firebase-admin/firestore';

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

    const snapshot = await adminDb.collection('characters').get();
    const characters = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));

    return NextResponse.json({ characters });
  } catch (e) {
    console.error('Admin GET characters error:', e);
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
    const {
      id,
      name,
      age,
      tagline,
      avatarUrl,
      tags,
      greeting,
      systemPrompt,
      isActive,
    } = body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return NextResponse.json({ error: 'Name is required' }, { status: 400 });
    }

    const parsedAge = Number(age);
    if (Number.isNaN(parsedAge) || parsedAge < 18) {
      return NextResponse.json({ error: 'Age must be a number >= 18' }, { status: 400 });
    }

    const cleanId = typeof id === 'string' && id.trim() ? id.trim() : null;
    const rawTranslations: Record<string, any> =
      body.translations && typeof body.translations === 'object' && !Array.isArray(body.translations)
        ? { ...body.translations }
        : {};

    // Ensure Swedish translations are consistently stored under 'se' (falling back from 'sv' if provided)
    if (rawTranslations.sv && !rawTranslations.se) {
      rawTranslations.se = rawTranslations.sv;
    } else if (rawTranslations.sv && rawTranslations.se) {
      const se = rawTranslations.se;
      const sv = rawTranslations.sv;
      const hasTags = (t: any) =>
        (Array.isArray(t) && t.length > 0) || (typeof t === 'string' && t.trim().length > 0);
      rawTranslations.se = {
        ...sv,
        ...se,
        name: se.name || sv.name || '',
        tagline: se.tagline || sv.tagline || '',
        tags: hasTags(se.tags) ? se.tags : (sv.tags || []),
        greeting: se.greeting || sv.greeting || '',
        systemPrompt: se.systemPrompt || sv.systemPrompt || '',
      };
    }

    const charData = {
      name: name.trim(),
      age: parsedAge,
      tagline: typeof tagline === 'string' ? tagline.trim() : '',
      avatarUrl: typeof avatarUrl === 'string' ? avatarUrl.trim() : '',
      tags: Array.isArray(tags) ? tags : (typeof tags === 'string' ? tags.split(',').map((t) => t.trim()).filter(Boolean) : []),
      greeting: typeof greeting === 'string' ? greeting.trim() : '',
      systemPrompt: typeof systemPrompt === 'string' ? systemPrompt.trim() : '',
      isActive: typeof isActive === 'boolean' ? isActive : true,
      translations: rawTranslations,
      updatedAt: FieldValue.serverTimestamp(),
    };

    let docRef;
    if (cleanId) {
      docRef = adminDb.collection('characters').doc(cleanId);
      await docRef.set(charData, { merge: true });
    } else {
      docRef = await adminDb.collection('characters').add({
        ...charData,
        createdAt: FieldValue.serverTimestamp(),
      });
    }

    return NextResponse.json({
      ok: true,
      id: docRef.id,
      ...charData,
    });
  } catch (e) {
    console.error('Admin POST character error:', e);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { authorized } = await verifyAdminEmail(req);
    if (!authorized) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    let id = searchParams.get('id');

    if (!id) {
      try {
        const body = await req.json();
        id = body?.id;
      } catch {
        // Ignore json parse error
      }
    }

    if (!id || typeof id !== 'string' || !id.trim()) {
      return NextResponse.json({ error: 'Character ID is required' }, { status: 400 });
    }

    await adminDb.collection('characters').doc(id.trim()).delete();

    return NextResponse.json({ ok: true, id: id.trim() });
  } catch (e) {
    console.error('Admin DELETE character error:', e);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
