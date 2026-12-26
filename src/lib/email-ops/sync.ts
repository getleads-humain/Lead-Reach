/**
 * Email Ops Console — Mailbox Sync Engine
 * ========================================
 * Pulls each agent's live Atomic Mail inbox (JMAP, RFC 8620/8621) into a
 * local Prisma cache so the console renders instantly and never blocks a
 * page load on a proof-of-work re-auth. Each agent's mailbox is synced
 * independently — a failure or slow login for one agent never affects the
 * others (mirroring the per-account rate-limit isolation upstream).
 *
 * Also maintains AgentMailboxState (sync health + independent per-account
 * quota counters) and writes EmailOpsLog entries so the console's activity
 * feed reflects every real mail operation.
 */

import { db } from '@/lib/db';
import { AGENT_MAILBOXES, mailboxForAgent } from '@/lib/atomicmail/agents';
import { getClient } from '@/lib/atomicmail/client';
import { ACCOUNT_QUOTAS } from '@/lib/atomicmail/constants';
import type { InboxMessageSummary } from '@/lib/atomicmail/jmap';

export interface SyncResult {
  slug: string;
  ok: boolean;
  fetched: number;
  fresh: number;
  error?: string;
  durationMs: number;
}

/** Ensure a state row exists for every registered agent mailbox. */
export async function ensureMailboxStates(): Promise<void> {
  for (const spec of AGENT_MAILBOXES) {
    await db.agentMailboxState.upsert({
      where: { slug: spec.slug },
      create: { slug: spec.slug, email: spec.email, purpose: spec.purpose },
      update: { email: spec.email, purpose: spec.purpose },
    });
  }
}

function utcDayStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/**
 * Record one send against this agent's OWN quota counter (Atomic Mail
 * enforces 100 messages / UTC day per account — we mirror that locally so
 * the console can visualize it).
 */
export async function recordSend(slug: string): Promise<void> {
  const day = utcDayStart();
  const state = await db.agentMailboxState.findUnique({ where: { slug } });
  if (!state) return;
  const sameDay = state.sendsDayStart.getTime() === day.getTime();
  await db.agentMailboxState.update({
    where: { slug },
    data: {
      sendsToday: sameDay ? { increment: 1 } : 1,
      sendsDayStart: sameDay ? state.sendsDayStart : day,
      totalSent: { increment: 1 },
    },
  });
}

export interface QuotaBlock {
  messagesPerDay: number;
  recipientsPerDay: number;
  recipientsPerMessage: number;
  authRequestsPerWindow: number;
  authWindowSeconds: number;
  storageMb: number;
}

export interface MailboxStatus {
  slug: string;
  email: string;
  username: string;
  purpose: string;
  provisioned: boolean;
  provisionedAt: string | null;
  lastSyncAt: string | null;
  lastSyncError: string | null;
  lastCycleAt: string | null;
  lastCycleAction: string | null;
  lastMessageAt: string | null;
  unread: number;
  totalCached: number;
  sendsToday: number;
  quota: QuotaBlock;
  totalSent: number;
  totalReceived: number;
  status: string;
}

/** Snapshot of every mailbox for the console sidebar + stats. */
export async function listMailboxStatuses(): Promise<MailboxStatus[]> {
  await ensureMailboxStates();
  const states = await db.agentMailboxState.findMany();
  const stateMap = new Map(states.map((s) => [s.slug, s]));
  const unread = await db.cachedEmail.groupBy({
    by: ['mailboxSlug'],
    where: { seen: false },
    _count: { _all: true },
  });
  const unreadMap = new Map(unread.map((u) => [u.mailboxSlug, u._count._all]));
  const totals = await db.cachedEmail.groupBy({
    by: ['mailboxSlug'],
    _count: { _all: true },
  });
  const totalMap = new Map(totals.map((t) => [t.mailboxSlug, t._count._all]));

  const quota: QuotaBlock = {
    messagesPerDay: ACCOUNT_QUOTAS.messagesPerDay,
    recipientsPerDay: ACCOUNT_QUOTAS.recipientsPerDay,
    recipientsPerMessage: ACCOUNT_QUOTAS.recipientsPerMessage,
    authRequestsPerWindow: ACCOUNT_QUOTAS.authRequestsPerWindow,
    authWindowSeconds: ACCOUNT_QUOTAS.authWindowSeconds,
    storageMb: ACCOUNT_QUOTAS.storageMb,
  };

  return AGENT_MAILBOXES.map((spec) => {
    const state = stateMap.get(spec.slug);
    return {
      slug: spec.slug,
      email: spec.email,
      username: spec.username,
      purpose: spec.purpose,
      provisioned: true,
      provisionedAt: state?.provisionedAt?.toISOString() ?? null,
      lastSyncAt: state?.lastSyncAt?.toISOString() ?? null,
      lastSyncError: state?.lastSyncError ?? null,
      lastCycleAt: state?.lastCycleAt?.toISOString() ?? null,
      lastCycleAction: state?.lastCycleAction ?? null,
      lastMessageAt: state?.lastMessageAt?.toISOString() ?? null,
      unread: unreadMap.get(spec.slug) ?? 0,
      totalCached: totalMap.get(spec.slug) ?? 0,
      sendsToday: state?.sendsToday ?? 0,
      quota,
      totalSent: state?.totalSent ?? 0,
      totalReceived: state?.totalReceived ?? 0,
      status: state?.status ?? 'active',
    };
  });
}

/** Upsert one fetched inbox summary into the local cache. */
async function cacheInboundSummary(
  slug: string,
  message: InboxMessageSummary,
): Promise<boolean> {
  const existing = await db.cachedEmail.findUnique({
    where: { mailboxSlug_emailId: { mailboxSlug: slug, emailId: message.id } },
  });
  if (existing) return false;

  await db.cachedEmail.create({
    data: {
      mailboxSlug: slug,
      emailId: message.id,
      direction: 'inbound',
      fromAddress: message.from?.[0]?.email ?? '',
      fromName: message.from?.[0]?.name ?? '',
      toAddresses: JSON.stringify(message.to ?? []),
      subject: message.subject ?? '(no subject)',
      preview: message.preview ?? '',
      receivedAt: message.receivedAt ? new Date(message.receivedAt) : new Date(),
      seen: message.seen,
    },
  });
  return true;
}

/** Live-sync ONE agent's inbox over JMAP into the cache. */
export async function syncAgentMailbox(
  slug: string,
  options: { limit?: number; log?: boolean } = {},
): Promise<SyncResult> {
  const started = Date.now();
  const spec = mailboxForAgent(slug);
  if (!spec) {
    return { slug, ok: false, fetched: 0, fresh: 0, error: 'Unknown agent slug', durationMs: 0 };
  }
  await ensureMailboxStates();

  try {
    const client = await getClient(slug);
    const messages = await client.readInbox(options.limit ?? 40);
    let fresh = 0;
    for (const message of messages) {
      if (await cacheInboundSummary(slug, message)) fresh += 1;
    }
    const receivedAt = messages[0]?.receivedAt ? new Date(messages[0].receivedAt) : undefined;
    await db.agentMailboxState.update({
      where: { slug },
      data: {
        lastSyncAt: new Date(),
        lastSyncError: null,
        lastSyncCount: messages.length,
        ...(receivedAt ? { lastMessageAt: receivedAt } : {}),
        totalReceived: { increment: fresh },
      },
    });
    if (options.log !== false && fresh > 0) {
      await db.emailOpsLog.create({
        data: {
          agentSlug: slug,
          action: 'sync',
          summary: `Synced ${spec.email}: ${fresh} new message(s)`,
          detail: JSON.stringify({ fetched: messages.length, fresh }),
          status: 'ok',
        },
      });
    }
    return {
      slug,
      ok: true,
      fetched: messages.length,
      fresh,
      durationMs: Date.now() - started,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db.agentMailboxState.update({
      where: { slug },
      data: { lastSyncAt: new Date(), lastSyncError: message.slice(0, 500) },
    });
    await db.emailOpsLog.create({
      data: {
        agentSlug: slug,
        action: 'sync-error',
        summary: `Sync failed for ${spec.email}`,
        detail: JSON.stringify({ error: message.slice(0, 500) }),
        status: 'error',
      },
    });
    return {
      slug,
      ok: false,
      fetched: 0,
      fresh: 0,
      error: message,
      durationMs: Date.now() - started,
    };
  }
}

export interface SyncAllResult {
  results: SyncResult[];
  ok: number;
  failed: number;
  fresh: number;
  durationMs: number;
}

/** Sync every mailbox, a few agents at a time (isolated failures). */
export async function syncAllMailboxes(
  options: { limit?: number; concurrency?: number } = {},
): Promise<SyncAllResult> {
  const started = Date.now();
  const concurrency = Math.min(options.concurrency ?? 3, 5);
  const queue = AGENT_MAILBOXES.map((spec) => spec.slug);
  const results: SyncResult[] = [];

  async function worker(): Promise<void> {
    for (;;) {
      const slug = queue.shift();
      if (!slug) return;
      results.push(await syncAgentMailbox(slug, { limit: options.limit ?? 40 }));
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return {
    results,
    ok: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
    fresh: results.reduce((sum, r) => sum + r.fresh, 0),
    durationMs: Date.now() - started,
  };
}

/** Cache a message this agent just SENT (visible in its mailbox instantly). */
export async function cacheOutboundMessage(
  slug: string,
  message: {
    emailId: string;
    to: { email: string; name?: string }[];
    subject: string;
    textBody: string;
    sentAt: Date;
  },
): Promise<void> {
  await db.cachedEmail.upsert({
    where: { mailboxSlug_emailId: { mailboxSlug: slug, emailId: message.emailId } },
    create: {
      mailboxSlug: slug,
      emailId: message.emailId,
      direction: 'outbound',
      fromName: slug,
      toAddresses: JSON.stringify(message.to),
      subject: message.subject,
      preview: message.textBody.replace(/\s+/g, ' ').slice(0, 180),
      textBody: message.textBody,
      seen: true,
      readAt: new Date(),
      receivedAt: message.sentAt,
    },
    update: {},
  });
  await db.agentMailboxState.update({
    where: { slug },
    data: { lastMessageAt: message.sentAt },
  }).catch(() => undefined);
}

/** Mark cached messages as seen (agent or founder read them). */
export async function markCachedSeen(
  slug: string,
  emailIds: string[],
): Promise<number> {
  if (emailIds.length === 0) return 0;
  const result = await db.cachedEmail.updateMany({
    where: { mailboxSlug: slug, emailId: { in: emailIds } },
    data: { seen: true, readAt: new Date() },
  });
  return result.count;
}

export interface CachedMessageView {
  id: string;
  emailId: string;
  direction: string;
  fromAddress: string;
  fromName: string;
  to: { email: string; name?: string }[];
  subject: string;
  preview: string;
  textBody: string | null;
  receivedAt: string;
  seen: boolean;
}

/** List a mailbox from cache (fast — the console's bread and butter). */
export async function listCachedMessages(
  slug: string,
  limit = 60,
): Promise<CachedMessageView[]> {
  const rows = await db.cachedEmail.findMany({
    where: { mailboxSlug: slug },
    orderBy: { receivedAt: 'desc' },
    take: limit,
  });
  return rows.map((row) => ({
    id: row.id,
    emailId: row.emailId,
    direction: row.direction,
    fromAddress: row.fromAddress,
    fromName: row.fromName,
    to: safeParseAddresses(row.toAddresses),
    subject: row.subject,
    preview: row.preview,
    textBody: row.textBody,
    receivedAt: row.receivedAt.toISOString(),
    seen: row.seen,
  }));
}

/**
 * Fetch the full body for one message (live via JMAP when not cached yet),
 * then persist it so subsequent opens are instant.
 */
export async function getMessageBody(
  slug: string,
  emailId: string,
): Promise<{ subject: string; textBody: string; from: string; to: string; receivedAt: string } | null> {
  const cached = await db.cachedEmail.findUnique({
    where: { mailboxSlug_emailId: { mailboxSlug: slug, emailId } },
  });
  if (cached?.textBody) {
    return {
      subject: cached.subject,
      textBody: cached.textBody,
      from: cached.fromAddress,
      to: safeParseAddresses(cached.toAddresses).map((a) => a.email).join(', '),
      receivedAt: cached.receivedAt.toISOString(),
    };
  }
  const client = await getClient(slug);
  const full = await client.getMessage(emailId);
  if (!full) return null;
  const textBody = full.textBody ?? full.preview ?? '';
  await db.cachedEmail.update({
    where: { mailboxSlug_emailId: { mailboxSlug: slug, emailId } },
    data: {
      textBody,
      htmlBody: full.htmlBody ?? null,
      preview: full.preview ?? textBody.replace(/\s+/g, ' ').slice(0, 180),
      fromAddress: full.from?.[0]?.email ?? '',
      fromName: full.from?.[0]?.name ?? '',
      toAddresses: JSON.stringify(full.to ?? []),
      receivedAt: full.receivedAt ? new Date(full.receivedAt) : cached?.receivedAt ?? new Date(),
    },
  }).catch(() => undefined);
  return {
    subject: full.subject ?? '(no subject)',
    textBody,
    from: full.from?.[0]?.email ?? '',
    to: (full.to ?? []).map((a) => a.email).join(', '),
    receivedAt: full.receivedAt ?? new Date().toISOString(),
  };
}

function safeParseAddresses(raw: string): { email: string; name?: string }[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as { email: string; name?: string }[]) : [];
  } catch {
    return [];
  }
}
