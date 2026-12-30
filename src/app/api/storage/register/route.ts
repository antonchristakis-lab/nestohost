import { NextRequest, NextResponse } from 'next/server';
import { validateUsername, createAccount, upsertSession } from '@/lib/chatsStore';
import crypto from 'crypto';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { username, pin, messages } = body;

    const validation = validateUsername(username);
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const normalizedUsername = validation.normalized!;

    let account;
    try {
      account = createAccount(normalizedUsername, pin);
    } catch (e: any) {
      if (e.message === 'Username already exists') {
        return NextResponse.json({ error: 'Username already exists' }, { status: 409 });
      }
      throw e;
    }

    let sessionId = null;
    if (messages && messages.length > 0) {
      const firstUserMsg = messages.find((m: any) => m.role === 'user');
      const title = firstUserMsg
        ? firstUserMsg.content.slice(0, 50) + (firstUserMsg.content.length > 50 ? '...' : '')
        : 'Νέα συνομιλία';

      const session = {
        id: crypto.randomUUID(),
        accountId: account.id,
        title,
        messages: messages.map((m: any) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          createdAt: m.createdAt || Date.now(),
        })),
        updatedAt: Date.now(),
      };
      upsertSession(session);
      sessionId = session.id;
    }

    return NextResponse.json({
      account: {
        id: account.id,
        username: account.username,
        hasPin: account.pinHash !== null,
      },
      sessionId,
    });
  } catch (e: any) {
    console.error('Register error:', e);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}