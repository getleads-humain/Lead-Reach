/**
 * LeadReach — Workforce Engine
 * ==============================
 * Core execution engine for the AI workforce.
 * Handles task execution, RAG retrieval, MCP tool invocation,
 * health monitoring, and inter-agent coordination.
 */

import { db } from '@/lib/db';
import { type WorkforceAgentDefinition } from './definitions';
import {
  assessAgentById,
  getWorkforceLiveOverview,
  type AgentPerformance,
} from './health';

// ── Types ──────────────────────────────────────────────────────────────

export interface WorkforceExecutionResult {
  success: boolean;
  output?: string;
  error?: string;
  tokensUsed: number;
  durationMs: number;
}

export interface WorkforceHealthOverview {
  totalAgents: number;
  activeAgents: number;
  busyAgents: number;
  totalTasksCompleted: number;
  totalTasksInProgress: number;
  totalTasksFailed: number;
  avgHealthScore: number;
  /** v2 real-time fields (windowed, computed fresh on every read). */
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

// ── Agent CRUD ─────────────────────────────────────────────────────────

export async function getWorkforceAgent(slugOrId: string) {
  // Try by slug first, then by id
  let agent = await db.workforceAgent.findFirst({ where: { slug: slugOrId } });
  if (!agent) {
    agent = await db.workforceAgent.findUnique({ where: { id: slugOrId } });
  }
  return agent;
}

export async function listWorkforceAgents(includeStats = true) {
  const agents = await db.workforceAgent.findMany({
    orderBy: [{ priority: 'desc' }, { name: 'asc' }],
    include: includeStats ? {
      _count: { select: { tasks: true, sessions: true, documents: true } },
    } : undefined,
  });
  return agents;
}

export async function createWorkforceAgentFromDefinition(def: WorkforceAgentDefinition) {
  return db.workforceAgent.upsert({
    where: { slug: def.slug },
    update: {
      name: def.name,
      role: def.role,
      department: def.department,
      description: def.description,
      persona: JSON.stringify(def.persona),
      avatar: def.avatar,
      color: def.color,
      skills: JSON.stringify(def.skills),
      tools: JSON.stringify(def.tools),
      mcpServers: JSON.stringify(def.mcpServers),
      ragSources: JSON.stringify(def.ragSources),
      permissions: JSON.stringify(def.permissions),
      expertise: JSON.stringify(def.expertise),
      model: def.model,
      temperature: def.temperature,
      maxTokens: def.maxTokens,
      systemPrompt: def.systemPrompt,
      scheduleType: def.scheduleType,
      maxConcurrentTasks: def.maxConcurrentTasks,
      priority: def.priority,
      isManaged: true,
    },
    create: {
      slug: def.slug,
      name: def.name,
      role: def.role,
      department: def.department,
      description: def.description,
      persona: JSON.stringify(def.persona),
      avatar: def.avatar,
      color: def.color,
      skills: JSON.stringify(def.skills),
      tools: JSON.stringify(def.tools),
      mcpServers: JSON.stringify(def.mcpServers),
      ragSources: JSON.stringify(def.ragSources),
      permissions: JSON.stringify(def.permissions),
      expertise: JSON.stringify(def.expertise),
      model: def.model,
      temperature: def.temperature,
      maxTokens: def.maxTokens,
      systemPrompt: def.systemPrompt,
      scheduleType: def.scheduleType,
      maxConcurrentTasks: def.maxConcurrentTasks,
      priority: def.priority,
      isManaged: true,
    },
  });
}

// ── Task Management ────────────────────────────────────────────────────

export async function createWorkforceTask(params: {
  agentId: string;
  title: string;
  description?: string;
  taskType: string;
  priority?: string;
  input?: string;
  relatedEntityType?: string;
  relatedEntityId?: string;
  dueDate?: Date;
}) {
  const agent = await db.workforceAgent.findUnique({ where: { id: params.agentId } });
  if (!agent) throw new Error(`Agent not found: ${params.agentId}`);

  // Check capacity
  if (agent.tasksInProgress >= agent.maxConcurrentTasks) {
    throw new Error(`Agent ${agent.name} is at capacity (${agent.tasksInProgress}/${agent.maxConcurrentTasks} tasks)`);
  }

  const task = await db.workforceTask.create({
    data: {
      agentId: params.agentId,
      title: params.title,
      description: params.description,
      taskType: params.taskType,
      priority: params.priority || 'normal',
      input: params.input,
      relatedEntityType: params.relatedEntityType,
      relatedEntityId: params.relatedEntityId,
      dueDate: params.dueDate,
      status: 'pending',
    },
  });

  // Update agent's in-progress count
  await db.workforceAgent.update({
    where: { id: params.agentId },
    data: { tasksInProgress: { increment: 1 }, lastActiveAt: new Date() },
  });

  return task;
}

export async function startWorkforceTask(taskId: string) {
  return db.workforceTask.update({
    where: { id: taskId },
    data: { status: 'running', startedAt: new Date() },
  });
}

export async function completeWorkforceTask(taskId: string, output: string, tokensUsed = 0) {
  const task = await db.workforceTask.update({
    where: { id: taskId },
    data: {
      status: 'completed',
      output,
      tokensUsed,
      progress: 100,
      completedAt: new Date(),
    },
  });

  // Update agent metrics
  await db.workforceAgent.update({
    where: { id: task.agentId },
    data: {
      tasksCompleted: { increment: 1 },
      tasksInProgress: { decrement: 1 },
      totalTokensUsed: { increment: tokensUsed },
      lastActiveAt: new Date(),
    },
  });

  return task;
}

export async function failWorkforceTask(taskId: string, error: string) {
  const task = await db.workforceTask.update({
    where: { id: taskId },
    data: { status: 'failed', error, completedAt: new Date() },
  });

  await db.workforceAgent.update({
    where: { id: task.agentId },
    data: {
      tasksFailed: { increment: 1 },
      tasksInProgress: { decrement: 1 },
      lastActiveAt: new Date(),
    },
  });

  return task;
}

// ── Session Management ─────────────────────────────────────────────────

export async function createWorkforceSession(agentId: string, purpose: string) {
  return db.workforceSession.create({
    data: { agentId, purpose, status: 'active' },
  });
}

export async function addMessageToSession(sessionId: string, role: 'user' | 'assistant' | 'system', content: string) {
  const session = await db.workforceSession.findUnique({ where: { id: sessionId } });
  if (!session) throw new Error(`Session not found: ${sessionId}`);

  const messages = session.messages ? JSON.parse(session.messages) : [];
  messages.push({ role, content, timestamp: new Date().toISOString() });

  return db.workforceSession.update({
    where: { id: sessionId },
    data: {
      messages: JSON.stringify(messages),
      messageCount: { increment: 1 },
      lastActivityAt: new Date(),
    },
  });
}

// ── Health & Metrics ───────────────────────────────────────────────────

/**
 * Live health + real-time performance overview (v2).
 * Computed fresh from real WorkforceTask rows on every call — never stale —
 * and write-behind persisted so stored agent fields converge to reality.
 */
export async function getWorkforceHealthOverview(): Promise<WorkforceHealthOverview> {
  return getWorkforceLiveOverview();
}

/**
 * Recompute an agent's health from the rolling 24h window of real task
 * outcomes (v2 — see lib/workforce/health.ts for the scoring model).
 */
export async function recalculateAgentHealth(agentId: string) {
  const assessment = await assessAgentById(agentId);
  if (!assessment) return;
  return { healthScore: assessment.healthScore, health: assessment.health };
}

// ── Document / Knowledge Management ────────────────────────────────────

export async function addWorkforceDocument(params: {
  agentId: string;
  title: string;
  category: string;
  content: string;
  tags?: string[];
  sourceType?: string;
}) {
  return db.workforceDocument.create({
    data: {
      agentId: params.agentId,
      title: params.title,
      category: params.category,
      content: params.content,
      tags: params.tags ? JSON.stringify(params.tags) : null,
      sourceType: params.sourceType || 'manual',
    },
  });
}

export async function searchWorkforceDocuments(agentId: string, query: string) {
  // Simple text search (BM25-style keyword matching)
  const documents = await db.workforceDocument.findMany({
    where: {
      agentId,
      isLatest: true,
      OR: [
        { title: { contains: query } },
        { content: { contains: query } },
        { tags: { contains: query } },
      ],
    },
    take: 10,
    orderBy: { updatedAt: 'desc' },
  });
  return documents;
}

// ── RAG Retrieval ──────────────────────────────────────────────────────

export async function retrieveContextForAgent(agentSlug: string, query: string): Promise<string> {
  const agent = await db.workforceAgent.findFirst({ where: { slug: agentSlug } });
  if (!agent) return '';

  // Get agent-specific documents
  const docs = await searchWorkforceDocuments(agent.id, query);

  // Build context from top documents
  const contextParts: string[] = [];

  if (docs.length > 0) {
    contextParts.push('## Relevant Knowledge Base Documents\n');
    for (const doc of docs.slice(0, 5)) {
      contextParts.push(`### ${doc.title} (${doc.category})\n${doc.content.slice(0, 2000)}\n`);
    }
  }

  // Include agent's RAG sources as hints
  const ragSources = agent.ragSources ? JSON.parse(agent.ragSources) : [];
  if (ragSources.length > 0) {
    contextParts.push(`\n## Available Knowledge Sources: ${ragSources.join(', ')}`);
  }

  return contextParts.join('\n');
}

// ── Seed All Agents ────────────────────────────────────────────────────

export async function seedWorkforceAgents() {
  const { ALL_WORKFORCE_AGENTS } = await import('./definitions');
  const results: Array<{ slug: string; id: string; created: boolean }> = [];

  for (const def of ALL_WORKFORCE_AGENTS) {
    const agent = await createWorkforceAgentFromDefinition(def);
    results.push({ slug: def.slug, id: agent.id, created: true });
  }

  return results;
}

// ── Boot-Time Self-Healing Bootstrap ───────────────────────────────────
// Guarantees the AI Workforce exists and is operational on every server
// start. If the WorkforceAgent table is empty (e.g. the sandbox container
// was restored from a filesystem snapshot that predated the seed, or a
// destructive DB operation wiped the tables), the full 14-agent roster is
// re-seeded and deployed — so the portal always renders a live team and
// the 24/7 ops engine always has employees to route work to.

export async function ensureWorkforceBootstrapped(): Promise<{
  seeded: boolean;
  agents: number;
  restoredDocs?: number;
  restoredLogs?: number;
}> {
  const existing = await db.workforceAgent.count();

  if (existing > 0) {
    // Fleet present — heartbeat the active employees only. Deliberately
    // user-paused agents are left untouched (their choice is respected).
    await db.workforceAgent.updateMany({
      where: { isManaged: true, status: 'active' },
      data: { lastActiveAt: new Date() },
    });
    // Roster self-heal: a container rollback or a version upgrade can leave
    // newly shipped agents (e.g. the knowledge steward) missing from an
    // otherwise-populated fleet. Upsert any managed definition that has no
    // row yet — user-created custom agents are never touched.
    try {
      const { ALL_WORKFORCE_AGENTS } = await import('./definitions');
      const present = new Set(
        (await db.workforceAgent.findMany({ select: { slug: true } })).map((a) => a.slug),
      );
      const missing = ALL_WORKFORCE_AGENTS.filter((d) => !present.has(d.slug));
      for (const def of missing) {
        await createWorkforceAgentFromDefinition(def).catch(() => {});
      }
      if (missing.length > 0) {
        console.log(`[workforce] Boot self-heal: seeded ${missing.length} missing roster agent(s): ${missing.map((m) => m.slug).join(', ')}`);
      }
    } catch { /* roster self-heal is best-effort */ }
    return { seeded: false, agents: await db.workforceAgent.count() };
  }

  await seedWorkforceAgents();
  await db.workforceAgent.updateMany({
    where: { isManaged: true },
    data: { status: 'active', lastActiveAt: new Date() },
  });

  // ── Restore trained state from the git-committed snapshot ──────────
  // The sandbox container periodically rolls the filesystem back (wiping
  // DB rows). git is the only store that survives every rollback, so the
  // db_audit ops job exports the workforce state to
  // scripts/workforce-snapshot.json. Restore it here so hours of live-web
  // training survive restarts and rollbacks.
  let restoredDocs = 0;
  let restoredLogs = 0;
  try {
    const nodeRequire = eval('require') as NodeRequire;
    const fs = nodeRequire('fs') as typeof import('fs');
    const path = nodeRequire('path') as typeof import('path');
    const snapPath = path.join(process.cwd(), 'scripts', 'workforce-snapshot.json');
    if (fs.existsSync(snapPath)) {
      const snap = JSON.parse(fs.readFileSync(snapPath, 'utf-8')) as {
        agents?: Array<{ slug: string; status?: string; healthScore?: number; tasksCompleted?: number; tasksFailed?: number; successRate?: number }>;
        documents?: Array<{ agentSlug: string; title: string; category?: string; content?: string; tags?: string | null; sourceType?: string }>;
        logs?: Array<{ agentSlug: string; logDate: string; level?: string; category?: string; action?: string; description?: string; details?: string | null }>;
      };

      const bySlug = new Map((await db.workforceAgent.findMany({ select: { id: true, slug: true } })).map((a) => [a.slug, a.id]));

      // 1. Agent stats
      for (const a of snap.agents ?? []) {
        const id = bySlug.get(a.slug);
        if (!id) continue;
        await db.workforceAgent.update({
          where: { id },
          data: {
            ...(typeof a.healthScore === 'number' ? { healthScore: a.healthScore } : {}),
            ...(typeof a.tasksCompleted === 'number' ? { tasksCompleted: a.tasksCompleted } : {}),
            ...(typeof a.tasksFailed === 'number' ? { tasksFailed: a.tasksFailed } : {}),
            ...(typeof a.successRate === 'number' ? { successRate: a.successRate } : {}),
          },
        }).catch(() => {});
      }

      // 2. Knowledge docs (skip any that already exist — idempotent)
      const existingTitles = new Set((await db.workforceDocument.findMany({ select: { title: true } })).map((d) => d.title));
      for (const d of snap.documents ?? []) {
        const agentId = bySlug.get(d.agentSlug);
        if (!agentId || !d.title || existingTitles.has(d.title)) continue;
        await db.workforceDocument.create({
          data: {
            agentId,
            title: d.title,
            category: d.category || 'knowledge',
            content: d.content || '',
            tags: d.tags ?? null,
            sourceType: d.sourceType || 'manual',
          },
        }).catch(() => {});
        restoredDocs += 1;
      }

      // 3. Recent worklogs (only when the log table is empty)
      const logCount = await db.workforceLog.count();
      if (logCount === 0) {
        for (const l of snap.logs ?? []) {
          const agentId = bySlug.get(l.agentSlug);
          if (!agentId) continue;
          const dt = new Date(l.logDate);
          await db.workforceLog.create({
            data: {
              agentId,
              logDate: dt,
              year: dt.getUTCFullYear(),
              month: dt.getUTCMonth() + 1,
              day: dt.getUTCDate(),
              hour: dt.getUTCHours(),
              dayOfWeek: dt.getUTCDay(),
              level: l.level || 'info',
              category: l.category || 'system',
              action: l.action || 'restored',
              description: l.description || '',
              details: l.details ?? null,
            },
          }).catch(() => {});
          restoredLogs += 1;
        }
      }
    }
  } catch {
    // Snapshot restore is best-effort — never block boot on it.
  }

  const total = await db.workforceAgent.count();

  // Recompute health/performance for the restored fleet so stored scores
  // reflect the rolling-window reality instead of stale snapshot values
  // (v2 engine — see lib/workforce/health.ts). Best-effort: never block boot.
  try {
    const { refreshAllAgentHealth } = await import('./health');
    await refreshAllAgentHealth();
  } catch { /* health refresh is best-effort */ }

  return { seeded: true, agents: total, restoredDocs, restoredLogs };
}
