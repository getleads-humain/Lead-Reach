import { NextRequest, NextResponse } from 'next/server';
import { getAccountTimeline, getRecentEvents } from '@/lib/lifecycle/events';

/** GET /api/lifecycle/timeline?accountId=... — event stream (one account or global). */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const accountId = searchParams.get('accountId');
    const limit = Math.min(parseInt(searchParams.get('limit') ?? '100', 10) || 100, 300);
    const timeline = accountId ? await getAccountTimeline(accountId, limit) : await getRecentEvents(limit);
    return NextResponse.json({ timeline });
  } catch (error) {
    console.error('[lifecycle/timeline] failed:', error);
    return NextResponse.json({ error: 'Failed to load timeline' }, { status: 500 });
  }
}
