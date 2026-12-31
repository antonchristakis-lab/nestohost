import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { verifyAdminEmail } from '@/lib/adminAuth';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * `DELETE /api/admin/owners/[ownerId]`: Αφαιρεί την πρόσβαση `/portal`
 * ενός ιδιοκτήτη ξενοδοχείου.
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: { ownerId: string } }
) {
  try {
    const { authorized } = await verifyAdminEmail(req);
    if (!authorized) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const ownerId = typeof params?.ownerId === 'string' ? params.ownerId.trim() : '';
    if (!ownerId) {
      return NextResponse.json({ error: 'Missing ownerId.' }, { status: 400 });
    }

    await prisma.hotelOwner.delete({
      where: { id: ownerId },
    });

    return NextResponse.json({ ok: true, id: ownerId });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ error: 'Owner record not found.' }, { status: 404 });
    }
    console.error('Admin DELETE owner error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
