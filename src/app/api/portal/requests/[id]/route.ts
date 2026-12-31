import { NextRequest, NextResponse } from 'next/server';
import { ownerErrorResponse, verifyOwner } from '@/lib/ownerAuth';
import { GUEST_REQUEST_STATUSES } from '@/lib/guestRequestTypes';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * `PATCH /api/portal/requests/[id]`: Ενημερώνει το status ενός `GuestRequest`
 * (`OPEN`, `IN_PROGRESS`, `DONE`) ΜΟΝΟ αν ανήκει σε ξενοδοχείο του ιδιοκτήτη.
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await verifyOwner(req);
    if (!auth.authorized) {
      return ownerErrorResponse(auth);
    }

    const requestId = typeof params?.id === 'string' ? params.id.trim() : '';
    const body = await req.json().catch(() => null);
    const status =
      typeof body?.status === 'string' ? body.status.trim().toUpperCase() : '';

    if (!requestId || !(GUEST_REQUEST_STATUSES as readonly string[]).includes(status)) {
      return NextResponse.json(
        { error: 'Invalid request id or status.' },
        { status: 400 }
      );
    }

    const existing = await prisma.guestRequest.findUnique({
      where: { id: requestId },
      select: { id: true, hotelId: true },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Guest request not found.' }, { status: 404 });
    }

    if (!auth.hotelIds.includes(existing.hotelId)) {
      return NextResponse.json(
        { error: 'Forbidden: You do not have access to this request.', code: 'TENANT_FORBIDDEN' },
        { status: 403 }
      );
    }

    const updated = await prisma.guestRequest.update({
      where: { id: existing.id },
      data: { status },
      select: { id: true, status: true, hotelId: true },
    });

    return NextResponse.json({ ok: true, request: updated });
  } catch (error) {
    console.error('Portal PATCH guest request error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
