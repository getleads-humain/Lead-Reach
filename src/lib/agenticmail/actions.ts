/**
 * AgenticMail — server-side actions
 * ===================================
 * The single entry point every runtime uses for agentic comms:
 * the /api/agenticmail/* routes (founder console), the workforce's
 * registered tools (tools.ts), the email-ops style audit ledger, and the
 * boot-time refresh loop (src/instrumentation-node.ts).
 *
 * Behavior contract:
 *   - never throws for "expected" states (unconfigured, unprovisioned,
 *     upstream 4xx/5xx) — returns { ok: false, error } instead
 *   - every real-world action is mirrored into the EmailOpsLog ledger
 *     (actions: sms-send, voice-call, agenticmail-send, provision)
 *   - SMS + voice rows live in AgentSmsMessage / AgentCallMission; inbound
 *     SMS is synced from the server and deduped on externalId
 */

import { db } from '@/lib/db';

import { AgenticMailClient, AgenticMailError } from './client';
import { E164_RE, PROBE_TIMEOUT_MS, SMS_MAX_CHARS, TASK_MAX_CHARS, TERMINAL_CALL_STATES } from './constants';
import { agentClientFor, findCommsCredential, provisionCommsAgent, storedCredentialSlugs } from './credentials';
import { commsForAgent, AGENT_COMMS } from './agents';
import { applyCallSkillToTask, listCallSkills } from './skills';
import { resolveAgenticMailEnv } from './config';
import type {
  InboxResult,
  PhoneMission,
  SendEmailResult,
  SmsMessageRecord,
} from './types';

// ── Audit ledger (EmailOpsLog) ────────────────────────────────────────

async function audit(
  action: string,
  agentSlug: string,
  summary: string,
  detail?: Record<string, unknown>,
  status: 'ok' | 'error' | 'info' = 'ok',
): Promise<void> {
  try {
    await db.emailOpsLog.create({
      data: {
        agentSlug,
        action,
        summary: summary.slice(0, 280),
        detail: detail ? JSON.stringify(detail).slice(0, 4000) : null,
        status,
      },
    });
  } catch {
    // The ledger is observational; it must never break an operation.
  }
}

// ── Status ─────────────────────────────────────────────────────────────

export interface CommsStatus {
  configured: boolean;
  reachable: boolean;
  health: { status: string; services: Record<string, string>; timestamp: string } | null;
  error: string | null;
  defaultAgentSlug: string;
  accountsOnServer: number | null;
  provisionedAgents: string[];
  totalAgents: number;
  smsConfigured: boolean | null;
  phone: { configured: boolean; provider: string | null; phoneNumber: string | null; realtimeReady: boolean } | null;
  callSkills: number;
}

/** Full capability snapshot for the console; degrades, never throws. */
export async function agentCommsStatus(): Promise<CommsStatus> {
  const env = resolveAgenticMailEnv();
  const totalAgents = AGENT_COMMS.length;
  const callSkills = (await listCallSkills()).length;
  const provisioned = await storedCredentialSlugs();

  if (!env) {
    return {
      configured: false,
      reachable: false,
      health: null,
      error: 'AGENTICMAIL_API_URL / AGENTICMAIL_API_KEY are not set.',
      defaultAgentSlug: 'kronos-orchestrator',
      accountsOnServer: null,
      provisionedAgents: provisioned,
      totalAgents,
      smsConfigured: null,
      phone: null,
      callSkills,
    };
  }

  const status: CommsStatus = {
    configured: true,
    reachable: false,
    health: null,
    error: null,
    defaultAgentSlug: env.defaultAgentSlug,
    accountsOnServer: null,
    provisionedAgents: provisioned,
    totalAgents,
    smsConfigured: null,
    phone: null,
    callSkills,
  };

  try {
    const master = new AgenticMailClient(env.apiUrl, env.apiKey);
    status.health = await master.health({ timeoutMs: PROBE_TIMEOUT_MS });
    status.reachable = status.health.status === 'ok' || status.health.status === 'degraded';
    try {
      const accounts = await master.listAccounts({ timeoutMs: PROBE_TIMEOUT_MS });
      status.accountsOnServer = accounts.agents.length;
    } catch {
      // Account listing is master-auth; health may still be fine.
    }
  } catch (error) {
    status.error = error instanceof Error ? error.message : String(error);
    return status;
  }

  // Per-agent capability probe (SMS + phone) via the default agent.
  try {
    const probeClient = await agentClientFor(env.defaultAgentSlug, env.apiUrl);
    if (probeClient) {
      const sms = await probeClient.smsConfig({ timeoutMs: PROBE_TIMEOUT_MS });
      status.smsConfigured = sms.configured;
      const phone = await probeClient.phoneCapabilities({ timeoutMs: PROBE_TIMEOUT_MS });
      status.phone = {
        configured: phone.configured,
        provider: phone.provider,
        phoneNumber: phone.phoneNumber,
        realtimeReady: phone.realtimeReady,
      };
    }
  } catch {
    // Capability probes are best-effort; the server being up is the headline.
  }
  return status;
}

// ── Provisioning ──────────────────────────────────────────────────────

export async function provisionAgent(slug: string): Promise<{ ok: true; agentName: string; email: string } | { ok: false; error: string }> {
  try {
    const cred = await provisionCommsAgent(slug);
    await audit('provision', slug, `AgenticMail account '${cred.agentName}' provisioned for ${slug}`);
    return { ok: true, agentName: cred.agentName, email: cred.email };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await audit('provision', slug, `Provisioning failed: ${message}`, undefined, 'error');
    return { ok: false, error: message.slice(0, 300) };
  }
}

// ── SMS ───────────────────────────────────────────────────────────────

export interface SmsSendOutcome {
  ok: boolean;
  error?: string;
  sms?: { id: string; status: string; to: string };
}

export async function sendAgentSms(slug: string, to: string, body: string): Promise<SmsSendOutcome> {
  const spec = commsForAgent(slug);
  if (!spec) return { ok: false, error: `Unknown workforce agent '${slug}'.` };
  const recipient = to.trim();
  if (!E164_RE.test(recipient)) {
    return { ok: false, error: 'Recipient must be an E.164 phone number, e.g. +12125551234.' };
  }
  const text = body.trim();
  if (text.length < 1) return { ok: false, error: 'SMS body is required.' };
  if (text.length > SMS_MAX_CHARS) {
    return { ok: false, error: `SMS body too long (${text.length}/${SMS_MAX_CHARS} characters).` };
  }

  const client = await agentClientFor(slug);
  if (!client) {
    return {
      ok: false,
      error: `'${slug}' has no AgenticMail account yet — provision it in the Comms console first.`,
    };
  }

  try {
    const result = await client.smsSend({ to: recipient, body: text });
    const record = result.sms;
    try {
      await db.agentSmsMessage.create({
        data: {
          agentSlug: slug,
          direction: 'outbound',
          toNumber: recipient,
          fromNumber: record.from ?? '',
          body: text,
          status: record.status ?? (result.success ? 'sent' : 'failed'),
          externalId: record.id,
          provider: record.metadata?.provider ?? 'agenticmail',
          error: result.success ? null : result.error ?? null,
        },
      });
    } catch {
      // Logging failure must not fail a delivered message.
    }
    await audit('sms-send', slug, `SMS → ${recipient}: ${text.slice(0, 100)}`, { to: recipient, externalId: record.id });
    return { ok: true, sms: { id: record.id, status: record.status ?? 'sent', to: recipient } };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await audit('sms-send', slug, `SMS to ${recipient} failed: ${message}`, { to: recipient }, 'error');
    return { ok: false, error: message.slice(0, 300) };
  }
}

/**
 * Sync inbound + outbound SMS from the server into AgentSmsMessage (deduped
 * on externalId), then return the local rows newest-first.
 */
export async function syncAgentSms(slug: string, limit = 50): Promise<{ ok: boolean; synced?: number; error?: string }> {
  const client = await agentClientFor(slug);
  if (!client) return { ok: false, error: `'${slug}' has no AgenticMail account yet.` };
  try {
    const result = await client.smsMessages({ limit: 100 });
    await persistServerSms(slug, result.messages);
    return { ok: true, synced: result.messages.length };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: message.slice(0, 300) };
  }
}

async function persistServerSms(slug: string, messages: SmsMessageRecord[]): Promise<void> {
  const seen = messages.filter((message) => message.id).map((message) => message.id);
  if (seen.length === 0) return;
  try {
    const existing = await db.agentSmsMessage.findMany({
      where: { externalId: { in: seen } },
      select: { externalId: true },
    });
    const known = new Set(existing.map((row) => row.externalId));
    const fresh = messages.filter((message) => !known.has(message.id));
    if (fresh.length === 0) return;
    await db.agentSmsMessage.createMany({
      data: fresh.map((message) => ({
        agentSlug: slug,
        direction: message.direction === 'inbound' ? 'inbound' : 'outbound',
        toNumber: message.to ?? '',
        fromNumber: message.from ?? '',
        body: message.body ?? '',
        status: message.direction === 'inbound' ? 'received' : (message.status ?? 'sent'),
        externalId: message.id,
        provider: message.metadata?.provider ?? 'agenticmail',
      })),
    });
  } catch {
    // Sync is best-effort; local rows remain as-is.
  }
}

/** Newest-first local SMS feed for one agent (or all agents when slug is null). */
export async function listAgentSms(slug: string | null, limit = 60): Promise<
  Array<{
    id: string;
    agentSlug: string;
    direction: string;
    toNumber: string;
    fromNumber: string;
    body: string;
    status: string;
    createdAt: Date;
  }>
> {
  try {
    return await db.agentSmsMessage.findMany({
      where: slug ? { agentSlug: slug } : undefined,
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 200),
    });
  } catch {
    return [];
  }
}

// ── Voice calls ────────────────────────────────────────────────────────

export interface CallOutcome {
  ok: boolean;
  error?: string;
  mission?: { missionId: string; status: string; to: string; skillId: string | null };
}

export async function startAgentCall(
  slug: string,
  to: string,
  task: string,
  skillId?: string,
): Promise<CallOutcome> {
  const spec = commsForAgent(slug);
  if (!spec) return { ok: false, error: `Unknown workforce agent '${slug}'.` };
  const recipient = to.trim();
  if (!E164_RE.test(recipient)) {
    return { ok: false, error: 'Recipient must be an E.164 phone number, e.g. +12125551234.' };
  }
  const brief = task.trim();
  if (brief.length < 10) {
    return { ok: false, error: 'Call task must be at least 10 characters (the agent needs a mission).' };
  }
  if (brief.length > TASK_MAX_CHARS) {
    return { ok: false, error: `Call task too long (${brief.length}/${TASK_MAX_CHARS} characters).` };
  }

  const client = await agentClientFor(slug);
  if (!client) {
    return {
      ok: false,
      error: `'${slug}' has no AgenticMail account yet — provision it in the Comms console first.`,
    };
  }

  const composedTask = skillId ? await applyCallSkillToTask(brief, skillId) : brief;

  try {
    const result = await client.startCall({ to: recipient, task: composedTask });
    const mission = result.mission;
    try {
      await db.agentCallMission.create({
        data: {
          agentSlug: slug,
          missionId: mission.id,
          toNumber: recipient,
          task: brief,
          status: (mission.status as string | undefined) ?? 'dialing',
          skillId: skillId ?? null,
        },
      });
    } catch {
      // Mission row write failure must not fail the dial.
    }
    await audit('voice-call', slug, `Voice mission ${mission.id} → ${recipient}: ${brief.slice(0, 100)}`, {
      to: recipient,
      missionId: mission.id,
      skillId: skillId ?? null,
    });
    return {
      ok: true,
      mission: { missionId: mission.id, status: (mission.status as string | undefined) ?? 'dialing', to: recipient, skillId: skillId ?? null },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await audit('voice-call', slug, `Call to ${recipient} failed: ${message}`, { to: recipient }, 'error');
    return { ok: false, error: message.slice(0, 300) };
  }
}

/**
 * Refresh every non-terminal mission from the server (used by the console
 * and the boot-time background loop). Terminal states stop being polled.
 */
export async function refreshCallMissions(slug: string | null = null): Promise<number> {
  let active: Array<{ id: string; agentSlug: string; missionId: string; status: string }> = [];
  try {
    active = await db.agentCallMission.findMany({
      where: {
        status: { notIn: [...TERMINAL_CALL_STATES] },
        ...(slug ? { agentSlug: slug } : {}),
      },
      select: { id: true, agentSlug: true, missionId: true, status: true },
      take: 25,
      orderBy: { startedAt: 'asc' },
    });
  } catch {
    return 0;
  }
  let updated = 0;
  for (const row of active) {
    const client = await agentClientFor(row.agentSlug);
    if (!client) continue;
    try {
      const { mission } = await client.getCall(row.missionId, { timeoutMs: PROBE_TIMEOUT_MS });
      const nextStatus = (mission.status as string | undefined) ?? row.status;
      const terminal = (TERMINAL_CALL_STATES as readonly string[]).includes(nextStatus);
      await db.agentCallMission.update({
        where: { id: row.id },
        data: {
          status: nextStatus,
          transcript: mission.transcript !== undefined ? JSON.stringify(mission.transcript).slice(0, 20000) : undefined,
          lastError:
            terminal && nextStatus === 'failed'
              ? typeof mission.metadata?.error === 'string'
                ? (mission.metadata.error as string).slice(0, 300)
                : null
              : null,
          endedAt: terminal ? new Date() : null,
          lastCheckedAt: new Date(),
        },
      });
      updated += 1;
    } catch {
      // Unreachable server / missing mission — retried on the next tick.
    }
  }
  return updated;
}

export interface CallMissionRow {
  id: string;
  agentSlug: string;
  missionId: string;
  toNumber: string;
  task: string;
  status: string;
  skillId: string | null;
  transcript: string | null;
  lastError: string | null;
  startedAt: Date;
  endedAt: Date | null;
}

/** Newest-first mission list (refreshing non-terminal rows first). */
export async function listAgentCalls(slug: string | null = null, limit = 40): Promise<CallMissionRow[]> {
  await refreshCallMissions(slug);
  try {
    return (await db.agentCallMission.findMany({
      where: slug ? { agentSlug: slug } : undefined,
      orderBy: { startedAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 100),
    })) as CallMissionRow[];
  } catch {
    return [];
  }
}

// ── Email over AgenticMail (self-hosted channel) ───────────────────────

export type AgenticMailSendOutcome =
  | { ok: true; result: SendEmailResult }
  | { ok: false; error: string };

export async function sendAgentEmail(
  slug: string,
  to: string,
  subject: string,
  text: string,
): Promise<AgenticMailSendOutcome> {
  const spec = commsForAgent(slug);
  if (!spec) return { ok: false, error: `Unknown workforce agent '${slug}'.` };
  const recipient = to.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    return { ok: false, error: 'A valid recipient email address is required.' };
  }
  if (subject.trim().length < 3) return { ok: false, error: 'Subject must be at least 3 characters.' };
  if (text.trim().length < 3) return { ok: false, error: 'Message body must be at least 3 characters.' };

  const client = await agentClientFor(slug);
  if (!client) {
    return { ok: false, error: `'${slug}' has no AgenticMail account yet — provision it in the Comms console first.` };
  }
  try {
    const result = await client.sendEmail({ to: recipient, subject: subject.trim(), text: text.trim() });
    await audit('agenticmail-send', slug, `AgenticMail email "${subject.trim()}" → ${recipient}`, {
      to: recipient,
      messageId: result.messageId ?? null,
      blocked: result.blocked ?? false,
    });
    return { ok: true, result };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await audit('agenticmail-send', slug, `Email to ${recipient} failed: ${message}`, { to: recipient }, 'error');
    return { ok: false, error: message.slice(0, 300) };
  }
}

export async function agentInbox(slug: string, limit = 20): Promise<{ ok: boolean; inbox?: InboxResult; error?: string }> {
  const client = await agentClientFor(slug);
  if (!client) return { ok: false, error: `'${slug}' has no AgenticMail account yet.` };
  try {
    const inbox = await client.inbox({ limit: Math.min(Math.max(limit, 1), 100) });
    return { ok: true, inbox };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: message.slice(0, 300) };
  }
}

// ── Convenience re-exports for tool + route callers ────────────────────

export { AgenticMailError, findCommsCredential };
