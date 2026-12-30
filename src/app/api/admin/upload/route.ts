import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebaseAdmin';
import { promises as fs } from 'fs';
import path from 'path';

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

export async function POST(req: NextRequest) {
  try {
    const { authorized } = await verifyAdminEmail(req);
    if (!authorized) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });
    }

    // Validate mime type
    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      return NextResponse.json({ error: 'Invalid file type. Only JPEG, PNG, and WebP are allowed.' }, { status: 400 });
    }

    // Validate size (< 5MB)
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: 'File size exceeds 5MB limit.' }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Save to public/uploads/characters/
    const uploadsDir = path.join(process.cwd(), 'public', 'uploads', 'characters');
    await fs.mkdir(uploadsDir, { recursive: true });

    const safeFileName = file.name.replace(/[^a-zA-Z0-9_.-]/g, '_');
    const uniqueFileName = `${Date.now()}-${safeFileName}`;
    const filePath = path.join(uploadsDir, uniqueFileName);

    await fs.writeFile(filePath, buffer);

    const url = `/api/uploads/${uniqueFileName}`;
    return NextResponse.json({ url });
  } catch (e) {
    console.error('Upload error:', e);
    return NextResponse.json({ error: 'Internal server error during file upload.' }, { status: 500 });
  }
}
