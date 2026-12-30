import { NextRequest, NextResponse } from 'next/server';
import { authenticateAccount, upsertSession } from '@/lib/chatsStore';
import crypto from 'crypto';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { username, pin, sessionId, title, messages } = body;

    const normalizedUsername = username.trim().toLowerCase();
    const account = authenticateAccount(normalizedUsername, pin);

    if (!account) {
      return NextResponse.json({ error: 'Invalid username or PIN' }, { status: 401 });
    }

    const session = {
      id: sessionId || crypto.randomUUID(),
      accountId: account.id,
      title: title || 'Νέα συνομιλία',
      messages: messages.map((m: any) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        createdAt: m.createdAt || Date.now(),
      })),
      updatedAt: Date.now(),
    };

    upsertSession(session);

    return NextResponse.json({
      ok: true,
      sessionId: session.id,
      updatedAt: session.updatedAt,
    });
  } catch (e: any) {
    console.error('Sync error:', e);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}