import { NextRequest, NextResponse } from 'next/server';
import { generateValueProofPack } from '@/lib/lifecycle/value-proof';

/** GET /api/lifecycle/accounts/[id]/value-proof — the customer-facing
 *  value proof pack (renewals & QBRs). */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const pack = await generateValueProofPack(id, { actorType: 'user', actorId: null });
    if (!pack) return NextResponse.json({ error: 'Account not found' }, { status: 404 });
    return NextResponse.json(pack);
  } catch (error) {
    console.error('[lifecycle/value-proof] failed:', error);
    return NextResponse.json({ error: 'Failed to generate value proof pack' }, { status: 500 });
  }
}
