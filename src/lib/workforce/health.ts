/**
 * LeadReach — Workforce Health & Real-Time Performance Engine (v2)
 * =================================================================
 * SRE-style, window-based health and performance computation for the
 * AI workforce. Replaces the legacy lifetime-counter formula whose
 * scores were permanently dragged down by historical failures caused
 * by external dependencies (missing git credentials, search-provider
 * outages) rather than by the agents themselves.
 *
 * Design principles (best practices):
 *   1. WINDOWED, not lifetime — success is measured over a rolling
 *      24h window of REAL WorkforceTask rows. Old failures age out;
 *      an agent that currently succeeds is currently healthy.
 *   2. External-dependency failures ("blocked") are excluded from
 *      agent error accounting — a blocked push (no token) or a
 *      search outage is an environment gap, not agent failure.
 *   3. Real-time — every read computes fresh values from live data
 *      and write-behind persists them (dirty-checked) so the stored
 *      healthScore / health / successRate / avgResponseMs converge
 *      to reality without stale snapshots.
 *   4. Label/score always consistent — the `health` string is derived
 *      from the score with the exact thresholds the UI renders.
 *
 * Score composition (health, 0-100):
 *   100 base
 *   − up to 50 × windowed failure ratio (real agent failures only)
 *   − 20 if status = error
 *   − 5 if heartbeat idle > 6h, −15 if idle > 24h (paused = user choice, exempt)
 *   − up to 10 for unresolved incident load
 *
 * Score composition (performance, 0-100):
 *   success (40) + speed p95 (20) + heartbeat freshness (20)
 *   + capacity headroom (10) + throughput (10)
 */

import { db } from '@/lib/db';

// ── Constants ──────────────────────────────────────────────────────────

/** Rolling evaluation window for all real-time metrics. */
export const METRIC_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Performance targets (best-practice thresholds). */
export const PERF_TARGETS = {
  /** p95 task duration at or below this = full speed score. */
  p95FullMs: 30_000,
  /** p95 task duration at or above this = zero speed score. */
  p95ZeroMs: 300_000,
  /** Heartbeat age at or below this = full freshness score. */
  freshFullMin: 120,
  /** Heartbeat age at or above this = zero freshness score. */
  freshZeroMin: 1440,
  /** Completions in window at or above this = full throughput score. */
  throughputFull: 5,
} as const;

/** Health-label thresholds — kept in lockstep with the UI (healthColor/healthLabel). */
export function healthLabelFromScore(score: number): string {
  if (score > 80) return 'healthy';
  if (score > 60) return 'degraded';
  if (score > 40) return 'unhealthy';
  return 'critical';
}

// ── Types ──────────────────────────────────────────────────────────────

export interface AgentWindowStats {
  completed: number;
  failed: number;
  blocked: number;
  running: number;
  durations: number[];
  tokensUsed: number;
  openIncidents: number;
}

export interface AgentPerformance {
  score: number;
  successRate24h: number;
  p50DurationMs: number | null;
  p95DurationMs: number | null;
  throughput24h: number;
  utilization: number;
  freshnessMin: number | null;
  tokensUsed24h: number;
}

export interface AgentHealthAssessment {
  healthScore: number;
  health: string;
  successRate: number;
  performance: AgentPerformance;
}

export interface WorkforceLiveOverview {
  totalAgents: number;
  activeAgents: number;
  busyAgents: number;
  totalTasksCompleted: number;
  totalTasksInProgress: number;
  totalTasksFailed: number;
  avgHealthScore: number;
  avgPerformance: number;
  fleetSuccessRate24h: number;
  throughput24h: number;
  p95DurationMs: number | null;
  window: '24h';
  computedAt: string;
  agents: Array<{
    slug: string;
    name: string;
    status: string;
    health: string;
    healthScore: number;
    tasksCompleted: number;
    tasksInProgress: number;
    performance: AgentPerformance;
  }>;
}

// ── Math helpers ───────────────────────────────────────────────────────

function clampScore(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function percentile(sorted: number[], q: number): number | null {
  if (sorted.length === 0) return null;
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * q));
  return sorted[idx];
}

/** Idle minutes since the agent's last heartbeat (task, chat or log touch). */
function idleMinutes(lastActiveAt: Date | null): number | null {
  if (!lastActiveAt) return null;
  return (Date.now() - new Date(lastActiveAt).getTime()) / 60_000;
}

// ── Core scoring ───────────────────────────────────────────────────────

interface AgentLike {
  id: string;
  slug: string;
  status: string;
  lastActiveAt: Date | null;
  maxConcurrentTasks: number;
  tasksInProgress: number;
}

/**
 * Health score v2 — windowed, dependency-aware, freshness-aware.
 * A paused agent is a user decision, not a health signal: report 100
 * while paused so deliberate pauses never look like breakage.
 */
export function computeHealthScore(agent: AgentLike, stats: AgentWindowStats): number {
  if (agent.status === 'paused') return 100;

  const attempts = stats.completed + stats.failed;
  const windowSuccess = attempts > 0 ? stats.completed / attempts : 1.0;

  let score = 100;
  score -= (1 - windowSuccess) * 50;
  if (agent.status === 'error') score -= 20;

  const idle = idleMinutes(agent.lastActiveAt);
  if (idle === null || idle > PERF_TARGETS.freshZeroMin) score -= 15;
  else if (idle > 6 * 60) score -= 5;

  if (stats.openIncidents > 0) score -= Math.min(10, stats.openIncidents * 5);

  return clampScore(score);
}

/**
 * Real-time performance score (0-100) from genuine telemetry:
 * success 40 + speed 20 + freshness 20 + capacity headroom 10 + throughput 10.
 */
export function computePerformanceScore(agent: AgentLike, stats: AgentWindowStats): AgentPerformance {
  const attempts = stats.completed + stats.failed;
  const successRate = attempts > 0 ? stats.completed / attempts : 1.0;

  const sortedDurations = [...stats.durations].sort((a, b) => a - b);
  const p50 = percentile(sortedDurations, 0.5);
  const p95 = percentile(sortedDurations, 0.95);

  // Speed: full below p95FullMs, zero at/above p95ZeroMs, linear between.
  let speed = 20;
  if (p95 !== null) {
    if (p95 >= PERF_TARGETS.p95ZeroMs) speed = 0;
    else if (p95 > PERF_TARGETS.p95FullMs) {
      speed = 20 * (1 - (p95 - PERF_TARGETS.p95FullMs) / (PERF_TARGETS.p95ZeroMs - PERF_TARGETS.p95FullMs));
    }
  }

  // Freshness: full below freshFullMin, zero at/above freshZeroMin.
  const idle = idleMinutes(agent.lastActiveAt);
  let freshness = 20;
  if (idle === null || idle >= PERF_TARGETS.freshZeroMin) freshness = 0;
  else if (idle > PERF_TARGETS.freshFullMin) {
    freshness = 20 * (1 - (idle - PERF_TARGETS.freshFullMin) / (PERF_TARGETS.freshZeroMin - PERF_TARGETS.freshFullMin));
  }

  // Capacity headroom: running within configured concurrency.
  const headroom = agent.tasksInProgress <= agent.maxConcurrentTasks ? 10 : 0;

  // Throughput: real completions in the window (full score at throughputFull).
  const throughput = Math.min(10, (stats.completed / PERF_TARGETS.throughputFull) * 10);

  const score = clampScore(
    successRate * 40 + speed + freshness + headroom + throughput
  );

  return {
    score,
    successRate24h: Math.round(successRate * 1000) / 10,
    p50DurationMs: p50,
    p95DurationMs: p95,
    throughput24h: stats.completed,
    utilization: agent.maxConcurrentTasks > 0
      ? Math.round((agent.tasksInProgress / agent.maxConcurrentTasks) * 100)
      : 0,
    freshnessMin: idle === null ? null : Math.round(idle),
    tokensUsed24h: stats.tokensUsed,
  };
}

/** Full assessment (health + performance) for one agent. */
export function assessAgent(agent: AgentLike, stats: AgentWindowStats): AgentHealthAssessment {
  const healthScore = computeHealthScore(agent, stats);
  const performance = computePerformanceScore(agent, stats);
  const attempts = stats.completed + stats.failed;
  return {
    healthScore,
    health: healthLabelFromScore(healthScore),
    successRate: attempts > 0 ? stats.completed / attempts : 1.0,
    performance,
  };
}

// ── Window statistics collection (real rows only) ──────────────────────

interface RawAgent extends AgentLike {
  name: string;
  tasksCompleted: number;
  tasksFailed: number;
  healthScore: number;
  health: string;
  successRate: number;
  avgResponseMs: number;
}

async function collectWindowStats(): Promise<{
  agents: RawAgent[];
  statsByAgent: Map<string, AgentWindowStats>;
}> {
  const since = new Date(Date.now() - METRIC_WINDOW_MS);

  const [agents, windowTasks, openIncidents] = await Promise.all([
    db.workforceAgent.findMany({
      orderBy: [{ priority: 'desc' }, { name: 'asc' }],
      select: {
        id: true, slug: true, name: true, status: true, lastActiveAt: true,
        maxConcurrentTasks: true, tasksInProgress: true, tasksCompleted: true,
        tasksFailed: true, healthScore: true, health: true, successRate: true,
        avgResponseMs: true,
      },
    }),
    db.workforceTask.findMany({
      where: { createdAt: { gte: since }, status: { in: ['completed', 'failed', 'blocked', 'running'] } },
      select: { agentId: true, status: true, durationMs: true, tokensUsed: true },
    }),
    db.workforceTask.groupBy({
      by: ['agentId'],
      where: { taskType: 'incident_response', status: { in: ['pending', 'assigned', 'running'] } },
      _count: { _all: true },
    }),
  ]);

  const statsByAgent = new Map<string, AgentWindowStats>();
  for (const a of agents) {
    statsByAgent.set(a.id, {
      completed: 0, failed: 0, blocked: 0, running: 0,
      durations: [], tokensUsed: 0,
      openIncidents: 0,
    });
  }
  for (const t of windowTasks) {
    const s = statsByAgent.get(t.agentId);
    if (!s) continue;
    if (t.status === 'completed') {
      s.completed += 1;
      if (typeof t.durationMs === 'number' && t.durationMs > 0) s.durations.push(t.durationMs);
      s.tokensUsed += t.tokensUsed ?? 0;
    } else if (t.status === 'failed') s.failed += 1;
    else if (t.status === 'blocked') s.blocked += 1;
    else if (t.status === 'running') s.running += 1;
  }
  for (const g of openIncidents) {
    const s = statsByAgent.get(g.agentId);
    if (s) s.openIncidents = g._count._all;
  }

  return { agents, statsByAgent };
}

// ── Write-behind persistence (dirty-checked) ───────────────────────────

async function persistAssessment(agent: RawAgent, assessment: AgentHealthAssessment): Promise<boolean> {
  const p50 = assessment.performance.p50DurationMs;
  const nextAvgResponseMs = p50 !== null ? Math.round(p50) : agent.avgResponseMs;
  const nextSuccessRate = Math.round(assessment.successRate * 1000) / 1000;

  const dirty =
    agent.healthScore !== assessment.healthScore ||
    agent.health !== assessment.health ||
    Math.abs(agent.successRate - nextSuccessRate) > 0.0005 ||
    (p50 !== null && agent.avgResponseMs !== nextAvgResponseMs);

  if (!dirty) return false;

  await db.workforceAgent.update({
    where: { id: agent.id },
    data: {
      healthScore: assessment.healthScore,
      health: assessment.health,
      successRate: nextSuccessRate,
      ...(p50 !== null ? { avgResponseMs: nextAvgResponseMs } : {}),
    },
  }).catch(() => { /* write-behind is best-effort */ });
  return true;
}

// ── Public API ─────────────────────────────────────────────────────────

/**
 * Live overview for the whole fleet — computed fresh on every call from
 * real task rows, then write-behind persisted so stored fields converge.
 */
export async function getWorkforceLiveOverview(): Promise<WorkforceLiveOverview> {
  const { agents, statsByAgent } = await collectWindowStats();

  const assessed = agents.map((a) => {
    const stats = statsByAgent.get(a.id) ?? {
      completed: 0, failed: 0, blocked: 0, running: 0,
      durations: [], tokensUsed: 0, openIncidents: 0,
    };
    return { agent: a, stats, assessment: assessAgent(a, stats) };
  });

  // Write-behind: persist any drift (best-effort, parallel-safe enough for SQLite).
  await Promise.all(assessed.map(({ agent, assessment }) => persistAssessment(agent, assessment)));

  const totalCompleted = assessed.reduce((s, { agent }) => s + agent.tasksCompleted, 0);
  const totalInProgress = assessed.reduce((s, { agent }) => s + agent.tasksInProgress, 0);
  const totalFailed = assessed.reduce((s, { agent }) => s + agent.tasksFailed, 0);

  const windowAttempts = assessed.reduce((s, { stats }) => s + stats.completed + stats.failed, 0);
  const windowCompleted = assessed.reduce((s, { stats }) => s + stats.completed, 0);
  const allDurations = assessed.flatMap(({ stats }) => stats.durations).sort((a, b) => a - b);

  const avgHealthScore = assessed.length > 0
    ? Math.round(assessed.reduce((s, { assessment }) => s + assessment.healthScore, 0) / assessed.length)
    : 0;
  const avgPerformance = assessed.length > 0
    ? Math.round(assessed.reduce((s, { assessment }) => s + assessment.performance.score, 0) / assessed.length)
    : 0;

  return {
    totalAgents: assessed.length,
    activeAgents: assessed.filter(({ agent }) => agent.status === 'active' || agent.status === 'busy').length,
    busyAgents: assessed.filter(({ agent }) => agent.status === 'busy').length,
    totalTasksCompleted: totalCompleted,
    totalTasksInProgress: totalInProgress,
    totalTasksFailed: totalFailed,
    avgHealthScore,
    avgPerformance,
    fleetSuccessRate24h: windowAttempts > 0
      ? Math.round((windowCompleted / windowAttempts) * 1000) / 10
      : 100,
    throughput24h: windowCompleted,
    p95DurationMs: percentile(allDurations, 0.95),
    window: '24h',
    computedAt: new Date().toISOString(),
    agents: assessed.map(({ agent, assessment }) => ({
      slug: agent.slug,
      name: agent.name,
      status: agent.status,
      health: assessment.health,
      healthScore: assessment.healthScore,
      tasksCompleted: agent.tasksCompleted,
      tasksInProgress: agent.tasksInProgress,
      performance: assessment.performance,
    })),
  };
}

/**
 * Recompute + persist health/performance for every agent (used by the
 * health_check_all API action and the ops.health_recalc 24/7 job).
 */
export async function refreshAllAgentHealth(): Promise<{
  checked: Array<{ slug: string; healthScore: number; health: string; performance: number }>;
  avgHealthScore: number;
  avgPerformance: number;
  persisted: number;
}> {
  const { agents, statsByAgent } = await collectWindowStats();
  const checked: Array<{ slug: string; healthScore: number; health: string; performance: number }> = [];
  let persisted = 0;

  for (const a of agents) {
    const stats = statsByAgent.get(a.id) ?? {
      completed: 0, failed: 0, blocked: 0, running: 0,
      durations: [], tokensUsed: 0, openIncidents: 0,
    };
    const assessment = assessAgent(a, stats);
    const wrote = await persistAssessment(a, assessment);
    if (wrote) persisted += 1;
    checked.push({
      slug: a.slug,
      healthScore: assessment.healthScore,
      health: assessment.health,
      performance: assessment.performance.score,
    });
  }

  return {
    checked,
    avgHealthScore: checked.length > 0 ? Math.round(checked.reduce((s, c) => s + c.healthScore, 0) / checked.length) : 0,
    avgPerformance: checked.length > 0 ? Math.round(checked.reduce((s, c) => s + c.performance, 0) / checked.length) : 0,
    persisted,
  };
}

/**
 * Assess a single agent by id (used by the legacy
 * recalculateAgentHealth entrypoint in engine.ts).
 */
export async function assessAgentById(agentId: string): Promise<AgentHealthAssessment | null> {
  const agent = await db.workforceAgent.findUnique({
    where: { id: agentId },
    select: {
      id: true, slug: true, name: true, status: true, lastActiveAt: true,
      maxConcurrentTasks: true, tasksInProgress: true, tasksCompleted: true,
      tasksFailed: true, healthScore: true, health: true, successRate: true,
      avgResponseMs: true,
    },
  });
  if (!agent) return null;

  const since = new Date(Date.now() - METRIC_WINDOW_MS);
  const [windowTasks, openIncidents] = await Promise.all([
    db.workforceTask.findMany({
      where: { agentId, createdAt: { gte: since }, status: { in: ['completed', 'failed', 'blocked', 'running'] } },
      select: { status: true, durationMs: true, tokensUsed: true },
    }),
    db.workforceTask.count({
      where: { agentId, taskType: 'incident_response', status: { in: ['pending', 'assigned', 'running'] } },
    }),
  ]);

  const stats: AgentWindowStats = {
    completed: 0, failed: 0, blocked: 0, running: 0,
    durations: [], tokensUsed: 0, openIncidents,
  };
  for (const t of windowTasks) {
    if (t.status === 'completed') {
      stats.completed += 1;
      if (typeof t.durationMs === 'number' && t.durationMs > 0) stats.durations.push(t.durationMs);
      stats.tokensUsed += t.tokensUsed ?? 0;
    } else if (t.status === 'failed') stats.failed += 1;
    else if (t.status === 'blocked') stats.blocked += 1;
    else if (t.status === 'running') stats.running += 1;
  }

  const assessment = assessAgent(agent, stats);
  await persistAssessment(agent, assessment);
  return assessment;
}
