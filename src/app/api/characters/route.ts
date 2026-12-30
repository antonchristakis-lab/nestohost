import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const snapshot = await adminDb.collection('characters').get();
    const characters = snapshot.docs
      .map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }))
      .filter((c: any) => c.isActive !== false);

    return NextResponse.json({ characters });
  } catch (e) {
    console.error('GET public characters error:', e);
    return NextResponse.json({ characters: [] });
  }
}

