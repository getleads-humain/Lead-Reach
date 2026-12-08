/**
 * Lifecycle scheduled jobs (doc Gap 6 / §12 Phase 2-3).
 * ==================================================================
 *
 * Health sweeps, renewal-window scans, onboarding-stall detection and
 * contract expiry previously only ran when a human clicked. This module
 * makes them SCHEDULED: the existing cron-tick endpoint (Vercel Cron /
 * external scheduler, see /api/agent-infrastructure/cron-tick) calls
 * runLifecycleScheduledJobs() on every tick; each job runs only when its
 * interval has elapsed (state persisted in AgentConfig — crash-safe,
 * idempotent, and every action records its evidence events).
 *
 * Jobs:
 *   health_sweep        every 6h  — Pulse recomputes the 7-component model
 *   renewal_scan        every 24h — Expand starts renewal planning ≤90d out
 *   stall_check         every 24h — Welcome detects overdue onboarding
 *   contract_expiry     every 24h — Relay expires overdue unrenewed contracts
 */

import { db } from '@/lib/db';
import { recordEvent } from './events';
import { sweepAllAccounts } from './health';
import { expireOverdueContracts } from './contracts';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

interface JobDef {
  key: string;
  label: string;
  intervalMs: number;
  run: () => Promise<string>;
}

async function getLastRun(key: string): Promise<number> {
  const row = await db.agentConfig.findUnique({
    where: { agentName_key: { agentName: 'lifecycle', key: `cron.lastRun.${key}` } },
  });
  if (!row) return 0;
  const parsed = JSON.parse(row.value) as { at?: number };
  return typeof parsed.at === 'number' ? parsed.at : 0;
}

async function setLastRun(key: string, at: number): Promise<void> {
  await db.agentConfig.upsert({
    where: { agentName_key: { agentName: 'lifecycle', key: `cron.lastRun.${key}` } },
    create: {
      agentName: 'lifecycle',
      key: `cron.lastRun.${key}`,
      value: JSON.stringify({ at }),
      type: 'json',
      description: `Lifecycle cron: last run timestamp for job "${key}"`,
      category: 'general',
    },
    update: { value: JSON.stringify({ at }), updatedAt: new Date() },
  });
}

/** Renewal scan (idempotent): start planning once per account per 30 days. */
async function renewalScan(): Promise<string> {
  const soon = new Date(Date.now() + 90 * DAY);
  const accounts = await db.account.findMany({
    where: { renewalDate: { lte: soon, not: null }, state: { notIn: ['churned', 'opted_out'] } },
    include: { healthSnapshots: { orderBy: { computedAt: 'desc' }, take: 1 } },
    orderBy: { renewalDate: 'asc' },
    take: 200,
  });
  let planned = 0;
  for (const a of accounts) {
    const already = await db.lifecycleEvent.findFirst({
      where: {
        accountId: a.id,
        eventType: 'renewal_planning_started',
        createdAt: { gte: new Date(Date.now() - 30 * DAY) },
      },
      select: { id: true },
    });
    if (already) continue;
    const days = Math.round((a.renewalDate!.getTime() - Date.now()) / DAY);
    const health = a.healthSnapshots[0]?.overall ?? null;
    await recordEvent({
      eventType: 'renewal_planning_started',
      accountId: a.id,
      entityType: 'account',
      entityId: a.id,
      actorType: 'system',
      actorId: 'lifecycle-cron',
      summary: `Renewal planning started for ${a.name} — renewal in ${days} days (scheduled scan)`,
      payload: { days, health, source: 'cron' },
    });
    planned++;
  }
  return `${planned} renewal plan(s) started of ${accounts.length} account(s) in the window`;
}

/** Stall check (idempotent): one onboarding_stalled event per plan per 7 days. */
async function stallCheck(): Promise<string> {
  const now = new Date();
  const overdue = await db.onboardingMilestone.findMany({
    where: {
      status: { in: ['pending', 'in_progress'] },
      dueDate: { lt: now },
    },
    include: { plan: true },
    take: 300,
  });
  const byPlan = new Map<string, typeof overdue>();
  for (const m of overdue) {
    const list = byPlan.get(m.planId) ?? [];
    list.push(m);
    byPlan.set(m.planId, list);
  }
  let flagged = 0;
  for (const [planId, milestones] of byPlan) {
    if (milestones[0].plan.status !== 'active') continue;
    const already = await db.lifecycleEvent.findFirst({
      where: {
        accountId: milestones[0].plan.accountId,
        eventType: 'onboarding_stalled',
        createdAt: { gte: new Date(Date.now() - 7 * DAY) },
      },
      select: { id: true },
    });
    if (already) continue;
    const worst = milestones.sort((a, b) => a.dueDate!.getTime() - b.dueDate!.getTime())[0];
    const daysLate = Math.round((now.getTime() - worst.dueDate!.getTime()) / DAY);
    await recordEvent({
      eventType: 'onboarding_stalled',
      accountId: milestones[0].plan.accountId,
      entityType: 'onboarding',
      entityId: planId,
      actorType: 'system',
      actorId: 'lifecycle-cron',
      summary: `Onboarding stalled: ${milestones.length} overdue milestone(s), oldest "${worst.title}" ${daysLate} day(s) late`,
      payload: { overdue: milestones.length, oldest: worst.title, daysLate },
    });
    flagged++;
  }
  return `${flagged} plan(s) flagged of ${overdue.length} overdue milestone(s)`;
}

/** Health sweep — reuses the Pulse engine. */
async function healthSweep(): Promise<string> {
  const sweep = await sweepAllAccounts();
  return `${sweep.swept} account(s) swept`;
}

const JOBS: JobDef[] = [
  { key: 'health_sweep', label: 'Pulse health sweep', intervalMs: 6 * HOUR, run: healthSweep },
  { key: 'renewal_scan', label: 'Expand renewal scan', intervalMs: 24 * HOUR, run: renewalScan },
  { key: 'stall_check', label: 'Welcome stall check', intervalMs: 24 * HOUR, run: stallCheck },
  {
    key: 'contract_expiry', label: 'Relay contract expiry', intervalMs: 24 * HOUR,
    run: async () => {
      const { expired } = await expireOverdueContracts({ actorType: 'system', actorId: 'lifecycle-cron' });
      return `${expired} contract(s) expired`;
    },
  },
];

export interface ScheduledJobResult {
  job: string;
  ran: boolean;
  summary?: string;
  error?: string;
}

/** Run every job whose interval has elapsed. Safe to call on every cron tick. */
export async function runLifecycleScheduledJobs(force = false): Promise<{ results: ScheduledJobResult[]; ranAt: string }> {
  const ranAt = new Date().toISOString();
  const results: ScheduledJobResult[] = [];
  for (const job of JOBS) {
    try {
      const last = await getLastRun(job.key);
      const due = force || Date.now() - last >= job.intervalMs;
      if (!due) {
        results.push({ job: job.key, ran: false });
        continue;
      }
      const summary = await job.run();
      await setLastRun(job.key, Date.now());
      results.push({ job: job.key, ran: true, summary });
    } catch (error) {
      // One failing job must never block the others.
      results.push({ job: job.key, ran: false, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return { results, ranAt };
}

/** Introspection for the UI/API: when does each job run next? */
export async function getScheduledJobState(): Promise<Array<{ job: string; label: string; intervalHours: number; lastRunAt: string | null }>> {
  const out: Array<{ job: string; label: string; intervalHours: number; lastRunAt: string | null }> = [];
  for (const job of JOBS) {
    const last = await getLastRun(job.key);
    out.push({
      job: job.key,
      label: job.label,
      intervalHours: Math.round(job.intervalMs / HOUR),
      lastRunAt: last ? new Date(last).toISOString() : null,
    });
  }
  return out;
}
