import { NextRequest, NextResponse } from 'next/server';
import { runLifecycleScheduledJobs, getScheduledJobState } from '@/lib/lifecycle/cron';

/**
 * Lifecycle scheduled jobs endpoint (doc Gap 6).
 * ==================================================================
 *
 * GET  /api/lifecycle/cron — introspection: job list, intervals, last runs.
 * POST /api/lifecycle/cron — run every job whose interval has elapsed.
 *        ?force=1 runs all jobs immediately (admin/testing).
 *
 * AUTHENTICATION (machine-to-machine, same as product-events):
 *   Authorization: Bearer $CRON_SECRET   (or LIFECYCLE_INGEST_KEY)
 *
 * The platform's existing scheduler (Vercel Cron / external cron hitting
 * /api/agent-infrastructure/cron-tick) already calls these jobs on every
 * tick; this endpoint exists for standalone schedulers and manual runs.
 * When no key is configured, same-origin requests are allowed.
 */

function authorized(request: NextRequest): { ok: boolean; reason?: string } {
  const keys = [process.env.CRON_SECRET, process.env.LIFECYCLE_INGEST_KEY].filter(Boolean) as string[];
  const auth = request.headers.get('authorization');
  if (keys.length > 0 && auth && keys.some((k) => auth === `Bearer ${k}`)) return { ok: true };
  if (keys.length > 0 && auth) return { ok: false, reason: 'Invalid Authorization: Bearer <CRON_SECRET>' };
  const url = new URL(request.url);
  const secretParam = url.searchParams.get('secret');
  if (keys.length > 0 && secretParam && keys.includes(secretParam)) return { ok: true };
  // No key configured: allow same-origin only (dev/UI).
  const origin = request.headers.get('origin') ?? request.headers.get('referer');
  const host = request.headers.get('host');
  if (origin && host && origin.includes(host)) return { ok: true };
  return {
    ok: false,
    reason: 'Cron key not configured. Set CRON_SECRET in the environment and send it as a Bearer token (or ?secret=).',
  };
}

export async function GET(request: NextRequest) {
  try {
    const jobs = await getScheduledJobState();
    return NextResponse.json({ jobs });
  } catch (error) {
    console.error('[lifecycle/cron GET] failed:', error);
    return NextResponse.json({ error: 'Failed to read job state' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = authorized(request);
    if (!auth.ok) return NextResponse.json({ error: auth.reason }, { status: 401 });
    const url = new URL(request.url);
    const force = url.searchParams.get('force') === '1';
    const result = await runLifecycleScheduledJobs(force);
    return NextResponse.json(result);
  } catch (error) {
    console.error('[lifecycle/cron POST] failed:', error);
    return NextResponse.json({ error: 'Failed to run scheduled jobs' }, { status: 500 });
  }
}
