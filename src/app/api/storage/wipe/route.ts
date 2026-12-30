import { NextRequest, NextResponse } from 'next/server';
import { authenticateAccount, deleteAccount } from '@/lib/chatsStore';

export async function DELETE(req: NextRequest) {
  try {
    const body = await req.json();
    const { username, pin } = body;

    const normalizedUsername = username.trim().toLowerCase();
    const account = authenticateAccount(normalizedUsername, pin);

    if (!account) {
      return NextResponse.json({ error: 'Invalid username or PIN' }, { status: 401 });
    }

    deleteAccount(account.id);

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error('Wipe error:', e);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}