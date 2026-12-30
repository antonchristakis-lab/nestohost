import { NextRequest, NextResponse } from 'next/server';
import { authenticateAccount, getAccountSessions } from '@/lib/chatsStore';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { username, pin } = body;

    const normalizedUsername = username.trim().toLowerCase();
    const account = authenticateAccount(normalizedUsername, pin);

    if (!account) {
      return NextResponse.json({ error: 'Invalid username or PIN' }, { status: 401 });
    }

    const sessions = getAccountSessions(account.id);

    return NextResponse.json({
      account: {
        id: account.id,
        username: account.username,
        hasPin: account.pinHash !== null,
      },
      sessions,
    });
  } catch (e: any) {
    console.error('Login error:', e);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}