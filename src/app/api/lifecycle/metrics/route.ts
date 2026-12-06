import { NextResponse } from 'next/server';
import { computeLifecycleMetrics } from '@/lib/lifecycle/metrics';

/** GET /api/lifecycle/metrics — the §9 metrics suite with denominators. */
export async function GET() {
  try {
    const result = await computeLifecycleMetrics();
    return NextResponse.json(result);
  } catch (error) {
    console.error('[lifecycle/metrics] failed:', error);
    return NextResponse.json({ error: 'Failed to compute metrics' }, { status: 500 });
  }
}
