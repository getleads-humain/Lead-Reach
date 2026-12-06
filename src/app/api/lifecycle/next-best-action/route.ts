import { NextRequest, NextResponse } from 'next/server';
import { computeNextBestActions } from '@/lib/lifecycle/next-best-action';

/** GET /api/lifecycle/next-best-action?accountId=... — ranked recommendations. */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const accountId = searchParams.get('accountId') ?? undefined;
    const actions = await computeNextBestActions(accountId);
    return NextResponse.json({ actions });
  } catch (error) {
    console.error('[lifecycle/next-best-action] failed:', error);
    return NextResponse.json({ error: 'Failed to compute next best actions' }, { status: 500 });
  }
}
