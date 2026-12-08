/**
 * Cron Tick Endpoint
 * ===================
 * Called periodically (by Vercel Cron or external scheduler)
 * to check for due cron jobs and create AgentTask records — AND to run the
 * Revenue Lifecycle OS scheduled jobs (health sweep, renewal scan, onboarding
 * stall check, contract expiry) whenever their intervals elapse.
 *
 * Vercel Cron: Add to vercel.json:
 * {
 *   "crons": [{
 *     "path": "/api/agent-infrastructure/cron-tick",
 *     "schedule": "* * * * *"
 *   }]
 * }
 */

import { NextResponse } from 'next/server';
import { tickCronScheduler } from '@/lib/agent-infrastructure/cron';
import { runLifecycleScheduledJobs } from '@/lib/lifecycle/cron';

export async function GET() {
  try {
    const triggered = await tickCronScheduler();

    // Lifecycle scheduled jobs (interval-gated internally — safe on every tick).
    let lifecycle: Awaited<ReturnType<typeof runLifecycleScheduledJobs>> | null = null;
    try {
      lifecycle = await runLifecycleScheduledJobs();
    } catch (lifecycleError) {
      // Lifecycle scheduling must never break the workforce scheduler.
      console.error('[CronTick] lifecycle jobs failed:', lifecycleError);
    }

    return NextResponse.json({ success: true, triggered, lifecycle, timestamp: new Date().toISOString() });
  } catch (error) {
    console.error('[CronTick] Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function POST() {
  return GET();
}
