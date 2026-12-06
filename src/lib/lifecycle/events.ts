/**
 * Lifecycle event store (doc §6.2 event-first design).
 * ==================================================================
 *
 * Every important business action becomes an immutable LifecycleEvent.
 * Derived views (timeline, health history, metrics, dashboards) are
 * rebuildable from events. Nothing here mutates or deletes events.
 */

import { db } from '@/lib/db';
import type { LifecycleEventType } from './types';

export interface RecordEventInput {
  eventType: LifecycleEventType;
  accountId?: string | null;
  entityType: string;
  entityId?: string | null;
  actorType?: 'user' | 'agent' | 'system';
  actorId?: string | null;
  summary: string;
  payload?: Record<string, unknown> | null;
}

/** Append one immutable lifecycle event. Never throws upward by default —
 *  event recording must not break the business action it describes. */
export async function recordEvent(input: RecordEventInput): Promise<void> {
  try {
    await db.lifecycleEvent.create({
      data: {
        eventType: input.eventType,
        accountId: input.accountId ?? null,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        actorType: input.actorType ?? 'system',
        actorId: input.actorId ?? null,
        summary: input.summary,
        payload: input.payload ? JSON.stringify(input.payload) : null,
      },
    });
  } catch (error) {
    console.error(`[lifecycle] failed to record event ${input.eventType}:`, error);
  }
}

export interface TimelineEntry {
  id: string;
  eventType: string;
  accountId: string | null;
  entityType: string;
  entityId: string | null;
  actorType: string;
  actorId: string | null;
  summary: string;
  payload: unknown | null;
  createdAt: string;
}

function toEntry(row: {
  id: string; eventType: string; accountId: string | null; entityType: string;
  entityId: string | null; actorType: string; actorId: string | null;
  summary: string; payload: string | null; createdAt: Date;
}): TimelineEntry {
  let parsed: unknown = null;
  if (row.payload) {
    try { parsed = JSON.parse(row.payload); } catch { parsed = row.payload; }
  }
  return {
    id: row.id, eventType: row.eventType, accountId: row.accountId,
    entityType: row.entityType, entityId: row.entityId, actorType: row.actorType,
    actorId: row.actorId, summary: row.summary, payload: parsed,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Full timeline for one account (doc §4.3: one account timeline covering
 *  research, outreach, meetings, proposals, usage, support, billing, renewal). */
export async function getAccountTimeline(accountId: string, limit = 200): Promise<TimelineEntry[]> {
  const rows = await db.lifecycleEvent.findMany({
    where: { accountId },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
  return rows.map(toEntry);
}

/** Global recent-events feed (portfolio view). */
export async function getRecentEvents(limit = 50): Promise<TimelineEntry[]> {
  const rows = await db.lifecycleEvent.findMany({
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
  return rows.map(toEntry);
}
