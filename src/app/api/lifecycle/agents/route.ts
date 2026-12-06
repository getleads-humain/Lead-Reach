import { NextResponse } from 'next/server';
import { LIFECYCLE_AGENTS } from '@/lib/lifecycle/agents';

/** GET /api/lifecycle/agents — the 13 lifecycle agents and their real actions. */
export async function GET() {
  return NextResponse.json(LIFECYCLE_AGENTS);
}
