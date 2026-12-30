import { NextRequest, NextResponse } from 'next/server';
import { authenticateAccount, deleteSession } from '@/lib/chatsStore';

export async function DELETE(req: NextRequest) {
  try {
    const body = await req.json();
    const { username, pin, sessionId } = body;

    const normalizedUsername = username.trim().toLowerCase();
    const account = authenticateAccount(normalizedUsername, pin);

    if (!account) {
      return NextResponse.json({ error: 'Invalid username or PIN' }, { status: 401 });
    }

    deleteSession(sessionId);

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error('Delete session error:', e);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}