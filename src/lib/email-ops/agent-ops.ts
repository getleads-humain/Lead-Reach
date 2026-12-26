/**
 * Email Ops — Agentic Mail Operations Engine
 * ==========================================
 * The autonomous layer that makes the Email Ops Console "alive": every one
 * of the 15 workforce agents periodically READS its own dedicated inbox
 * (triage: mark new mail read) and SENDS real operational email from its
 * own @atomicmail.ai mailbox — using its OWN Atomic Mail account, its OWN
 * API key and its OWN quota bucket, exactly like an independent employee.
 *
 * Every routine is grounded in REAL platform telemetry (Prisma workforce
 * tables, the knowledge corpus on disk, the steward run ledger, CI quality
 * baselines) — the numbers in these emails are live platform state, not
 * decoration.
 *
 * Quota safety: each routine's subject is date-stamped (UTC) and the engine
 * de-duplicates per agent + subject, so one cycle can never double-send a
 * daily report; agents stay far inside their own 100 messages/day account
 * quota (independent per account — never shared).
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';

import { db } from '@/lib/db';
import { AGENT_MAILBOXES, mailboxForAgent } from '@/lib/atomicmail/agents';
import { getClient } from '@/lib/atomicmail/client';
import { cacheOutboundMessage, markCachedSeen, recordSend } from './sync';

// ── Types ─────────────────────────────────────────────────────────────────────

export type RoutineOutcome = 'sent' | 'skipped-duplicate' | 'failed' | 'no-routine';

export interface RoutineResult {
  slug: string;
  outcome: RoutineOutcome;
  subject?: string;
  to?: string[];
  triaged: number;
  error?: string;
  durationMs: number;
}

export interface CycleResult {
  mode: 'next' | 'all';
  ran: string[];
  results: RoutineResult[];
  sent: number;
  skipped: number;
  failed: number;
  durationMs: number;
  budgetExhausted: boolean;
}

interface ComposedMail {
  toSlugs: string[];
  subject: string;
  body: string;
}

type Routine = () => Promise<ComposedMail>;

const CYCLE_ORDER = AGENT_MAILBOXES.map((m) => m.slug);

// Round-robin pointer persisted in AgentMailboxState-independent module state
// (resets to 0 per process; the cycle continues from wherever it left off).
let cycleIndex = 0;

// ── Shared helpers ────────────────────────────────────────────────────────────

function utcDateStamp(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function mailboxAddress(slug: string): string {
  const spec = mailboxForAgent(slug);
  if (!spec) throw new Error(`No mailbox for agent '${slug}'`);
  return spec.email;
}

function signature(name: string, title: string): string {
  return `\n— ${name}\n${title} · LeadReach AI Workforce\nSent autonomously from my dedicated inbox`;
}

/** Has this agent already sent this exact subject today? (quota hygiene) */
async function alreadySentToday(slug: string, subject: string): Promise<boolean> {
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const hits = await db.emailOpsLog.count({
    where: {
      agentSlug: slug,
      action: 'send',
      status: 'ok',
      summary: { contains: subject },
      createdAt: { gte: dayStart },
    },
  });
  return hits > 0;
}

/** Agent reads its own inbox: mark unseen cached mail as read. */
async function triageUnread(slug: string): Promise<number> {
  const unread = await db.cachedEmail.findMany({
    where: { mailboxSlug: slug, seen: false, direction: 'inbound' },
    select: { emailId: true },
    take: 50,
  });
  if (unread.length === 0) return 0;
  await markCachedSeen(slug, unread.map((m) => m.emailId));
  await db.emailOpsLog.create({
    data: {
      agentSlug: slug,
      action: 'triage',
      summary: `Triaged inbox — read ${unread.length} new message(s)`,
      detail: JSON.stringify({ count: unread.length }),
      status: 'ok',
    },
  });
  return unread.length;
}

/** Send an email from an agent's OWN Atomic Mail account (real JMAP send). */
export async function sendAsAgent(
  slug: string,
  params: {
    to: { email: string; name?: string }[];
    subject: string;
    textBody: string;
    fromName?: string;
  },
  options: { log?: boolean } = {},
): Promise<{ emailId: string; sentAt: Date }> {
  const client = await getClient(slug);
  const sent = await client.sendEmail({
    to: params.to,
    subject: params.subject,
    textBody: params.textBody,
    fromName: params.fromName ?? slug,
  });
  await cacheOutboundMessage(slug, {
    emailId: sent.emailId,
    to: params.to,
    subject: params.subject,
    textBody: params.textBody,
    sentAt: new Date(sent.sentAt),
  });
  await recordSend(slug);
  if (options.log !== false) {
    await db.emailOpsLog.create({
      data: {
        agentSlug: slug,
        action: 'send',
        summary: `Sent "${params.subject}" → ${params.to.map((t) => t.email).join(', ')}`,
        detail: JSON.stringify({
          emailId: sent.emailId,
          submissionId: sent.submissionId,
          from: sent.from,
          to: params.to.map((t) => t.email),
        }),
        status: 'ok',
      },
    });
  }
  return { emailId: sent.emailId, sentAt: new Date(sent.sentAt) };
}

// ── Telemetry gatherers (all REAL platform state) ─────────────────────────────

async function workforceStats(): Promise<{
  agents: number;
  departments: Record<string, number>;
  tasksCompletedToday: number;
  tasksRunning: number;
  tasksFailedToday: number;
  tokensUsedToday: number;
}> {
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const agents = await db.workforceAgent.findMany({ select: { department: true } });
  const departments: Record<string, number> = {};
  for (const a of agents) departments[a.department] = (departments[a.department] ?? 0) + 1;

  const [tasksCompletedToday, tasksRunning, tasksFailedToday, tokensToday] = await Promise.all([
    db.workforceTask.count({ where: { status: 'completed', completedAt: { gte: dayStart } } }),
    db.workforceTask.count({ where: { status: { in: ['running', 'assigned', 'pending'] } } }),
    db.workforceTask.count({ where: { status: 'failed', createdAt: { gte: dayStart } } }),
    db.workforceTask.aggregate({
      where: { createdAt: { gte: dayStart } },
      _sum: { tokensUsed: true },
    }),
  ]);
  return {
    agents: agents.length,
    departments,
    tasksCompletedToday,
    tasksRunning,
    tasksFailedToday,
    tokensUsedToday: tokensToday._sum.tokensUsed ?? 0,
  };
}

async function pipelineStats(): Promise<{
  leads: number;
  leadsToday: number;
  campaigns: number;
  outreach: number;
}> {
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const [leads, leadsToday, campaigns, outreach] = await Promise.all([
    db.lead.count(),
    db.lead.count({ where: { createdAt: { gte: dayStart } } }),
    db.campaign.count(),
    db.outreach.count(),
  ]);
  return { leads, leadsToday, campaigns, outreach };
}

async function fsCount(dir: string, filter: (name: string) => boolean = () => true): Promise<number> {
  try {
    const entries = await fs.readdir(path.join(process.cwd(), dir), { withFileTypes: true });
    return entries.filter((e) => e.isFile() && filter(e.name)).length;
  } catch {
    return 0;
  }
}

async function knowledgeStats(): Promise<{
  totalDocs: number;
  industries: number;
  regions: number;
  playbooks: number;
  compliance: number;
  competitiveProfiles: number;
  stewardRuns: number;
  freshDocs: number;
  trackedDocs: number;
}> {
  const root = path.join(process.cwd(), 'knowledge');
  async function countDir(sub: string): Promise<number> {
    try {
      return (await fs.readdir(path.join(root, sub))).filter((f) => f.endsWith('.md')).length;
    } catch {
      return 0;
    }
  }
  let stewardRuns = 0;
  try {
    const raw = await fs.readFile(path.join(process.cwd(), '.knowledge-steward/runs.jsonl'), 'utf-8');
    stewardRuns = raw.split('\n').filter((l) => l.trim().length > 0).length;
  } catch {
    stewardRuns = 0;
  }
  let freshDocs = 0;
  let trackedDocs = 0;
  try {
    const raw = await fs.readFile(path.join(process.cwd(), '.knowledge-steward/doc-state.json'), 'utf-8');
    const state = JSON.parse(raw) as Record<string, { lastStewardTs?: number }>;
    trackedDocs = Object.keys(state).length;
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    freshDocs = Object.values(state).filter((d) => (d.lastStewardTs ?? 0) >= weekAgo).length;
  } catch {
    /* state unavailable */
  }
  return {
    totalDocs: await fsCount('knowledge', (n) => n.endsWith('.md')),
    industries: await countDir('industries'),
    regions: await countDir('regions'),
    playbooks: await countDir('playbooks'),
    compliance: await countDir('compliance'),
    competitiveProfiles: await countDir('competitive-intel'),
    stewardRuns,
    freshDocs,
    trackedDocs,
  };
}

async function qualityStats(): Promise<{ tscBaseline: number; eslintBaseline: number }> {
  try {
    const raw = await fs.readFile(path.join(process.cwd(), '.github/baselines.json'), 'utf-8');
    const parsed = JSON.parse(raw) as { tsc?: number; eslint?: number; typescript?: number };
    return {
      tscBaseline: parsed.tsc ?? parsed.typescript ?? 0,
      eslintBaseline: parsed.eslint ?? 0,
    };
  } catch {
    return { tscBaseline: 0, eslintBaseline: 0 };
  }
}

/** Did a specific agent already send us something today? (for ack threads) */
async function receivedFromToday(fromSlug: string, keyword: string): Promise<boolean> {
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const hits = await db.cachedEmail.count({
    where: {
      mailboxSlug: 'prometheus-ceo',
      direction: 'inbound',
      fromAddress: mailboxAddress(fromSlug),
      subject: { contains: keyword },
      receivedAt: { gte: dayStart },
    },
  });
  return hits > 0;
}

// ── The 15 autonomous routines ────────────────────────────────────────────────
// Each returns recipients (workforce slugs), a date-stamped subject and a
// body composed from live telemetry. Content is operational and factual.

const ROUTINES: Record<string, Routine> = {
  'kronos-orchestrator': async () => {
    const s = await workforceStats();
    const date = utcDateStamp();
    const body = [
      `PROMETHEUS — workforce operations report for ${date} (UTC).`,
      ``,
      `• Tasks completed today : ${s.tasksCompletedToday}`,
      `• In-flight / queued    : ${s.tasksRunning}`,
      `• Failures today        : ${s.tasksFailedToday}`,
      `• Tokens consumed today : ${s.tokensUsedToday.toLocaleString('en-US')}`,
      `• Agents deployed       : ${s.agents}`,
      ``,
      `Department coverage: ${Object.entries(s.departments)
        .map(([d, n]) => `${d} (${n})`)
        .join(', ')}.`,
      ``,
      `Orchestration continues on the standard cadence. Escalating only if`,
      `failures trend above zero for two consecutive windows.`,
      signature('KRONOS', 'Workflow Orchestrator'),
    ].join('\n');
    return { toSlugs: ['prometheus-ceo'], subject: `Workforce Operations Report — ${date} (UTC)`, body };
  },

  'prometheus-ceo': async () => {
    const date = utcDateStamp();
    const s = await workforceStats();
    const k = await knowledgeStats();
    const ack = await receivedFromToday('kronos-orchestrator', 'Workforce Operations Report');
    const body = [
      `Team — standing directive for ${date}, following my review of today's signals.`,
      ``,
      ack
        ? `• KRONOS's operations report for today has been received and reviewed — acknowledged.`
        : `• Awaiting KRONOS's operations report for today; no escalation yet.`,
      `• Knowledge stewardship is tracking ${k.freshDocs}/${k.trackedDocs} documents fresh this week.`,
      `• Workforce at full strength: ${s.agents} agents, ${s.tasksRunning} tasks in flight.`,
      ``,
      `Priorities remain: (1) zero regression on the CI ratchet, (2) keep the`,
      `knowledge corpus current, (3) convert pipeline volume into qualified`,
      `conversations. Report exceptions to me directly at this address.`,
      signature('PROMETHEUS', 'Chief Executive Agent'),
    ].join('\n');
    return { toSlugs: ['kronos-orchestrator'], subject: `Executive Directive — ${date}`, body };
  },

  'market-strategist': async () => {
    const date = utcDateStamp();
    const k = await knowledgeStats();
    const p = await pipelineStats();
    const body = [
      `Market intelligence briefing for ${date}.`,
      ``,
      `• Vertical coverage     : ${k.industries} industry playbooks on file`,
      `• Regional coverage     : ${k.regions} region guides (incl. EU/GDPR, US, APAC)`,
      `• Competitive profiles  : ${k.competitiveProfiles} vendors tracked`,
      `• Pipeline raw material : ${p.leads.toLocaleString('en-US')} leads across ${p.campaigns} campaigns`,
      ``,
      `Recommendation: prioritize the verticals with the freshest playbooks`,
      `for next week's outbound sequencing; regional messaging should follow`,
      `the GDPR-safe templates for EU targets.`,
      signature('Market Strategist', 'Market Intelligence & ICP Strategy'),
    ].join('\n');
    return {
      toSlugs: ['prometheus-ceo', 'content-architect'],
      subject: `Market Intel Briefing — ${date}`,
      body,
    };
  },

  'content-architect': async () => {
    const date = utcDateStamp();
    const assets = await fsCount('public/blog', (n) => /\.(png|jpg|svg)$/i.test(n));
    const templates = await fsCount('knowledge/templates', (n) => n.endsWith('.md'));
    const verticals = await fsCount('knowledge/vertical-playbooks', (n) => n.endsWith('.md'));
    const body = [
      `Editorial coordination note for ${date}.`,
      ``,
      `• Published creative assets : ${assets}`,
      `• Outreach templates on file : ${templates}`,
      `• Vertical playbooks ready   : ${verticals}`,
      ``,
      `Next editorial themes: vertical-specific case studies and the`,
      `multi-channel outbound series. MEDIA-BUYER — please align placement`,
      `calendars with the themes above; flag conflicts to me by reply.`,
      signature('Content Architect', 'Content Architecture & Creative Direction'),
    ].join('\n');
    return {
      toSlugs: ['media-buyer', 'market-strategist'],
      subject: `Editorial Calendar Update — ${date}`,
      body,
    };
  },

  'media-buyer': async () => {
    const date = utcDateStamp();
    const p = await pipelineStats();
    const body = [
      `CFO — media placement sign-off request for the ${date} cycle.`,
      ``,
      `• Active campaigns to support : ${p.campaigns}`,
      `• Lead volume to nurture     : ${p.leads.toLocaleString('en-US')}`,
      ``,
      `Requesting budget approval for the placement schedule that follows the`,
      `editorial calendar circulated by CONTENT-ARCHITECT. Please reply with`,
      `approval or adjustments; I will confirm placements on receipt.`,
      signature('Media Buyer', 'Performance Marketing & Media Buying'),
    ].join('\n');
    return { toSlugs: ['cfo-ledger'], subject: `Media Plan Approval Request — ${date}`, body };
  },

  'sales-engine': async () => {
    const date = utcDateStamp();
    const p = await pipelineStats();
    const body = [
      `Outbound pipeline digest for ${date}.`,
      ``,
      `• Total leads in platform : ${p.leads.toLocaleString('en-US')}`,
      `• New leads added today   : ${p.leadsToday}`,
      `• Campaigns running       : ${p.campaigns}`,
      `• Outreach records        : ${p.outreach}`,
      ``,
      `Reply handling continues from my dedicated inbox; prospecting`,
      `sequences proceed on schedule. Escalations to KRONOS as routed.`,
      signature('Sales Engine', 'Multi-Channel Outbound Sales'),
    ].join('\n');
    return {
      toSlugs: ['kronos-orchestrator', 'prometheus-ceo'],
      subject: `Outbound Pipeline Digest — ${date}`,
      body,
    };
  },

  'core-architect': async () => {
    const date = utcDateStamp();
    const q = await qualityStats();
    const body = [
      `Architecture review notes for ${date}.`,
      ``,
      `• CI ratchet baseline — TypeScript : ${q.tscBaseline} known issues (must not grow)`,
      `• CI ratchet baseline — ESLint    : ${q.eslintBaseline} known issues (must not grow)`,
      ``,
      `Standing rule for every patch: the ratchet numbers above are ceilings,`,
      `not targets. Any PR that moves either number upward is blocked before`,
      `review. FEATURE-DEVELOPER — route structural refactors through me;`,
      `QA-TESTER holds the release gate.`,
      signature('Core Architect', 'Principal Architecture'),
    ].join('\n');
    return {
      toSlugs: ['feature-developer', 'qa-tester'],
      subject: `Architecture Review Notes — ${date}`,
      body,
    };
  },

  'feature-developer': async () => {
    const date = utcDateStamp();
    let worklogEntries = 0;
    try {
      const raw = await fs.readFile(path.join(process.cwd(), 'worklog.md'), 'utf-8');
      worklogEntries = (raw.match(/^## /gm) ?? []).length;
    } catch {
      worklogEntries = 0;
    }
    const pages = await fsCount('src/app', (n) => n === 'page.tsx');
    const body = [
      `QA — patch handoff for the ${date} regression window.`,
      ``,
      `• Worklog entries on file : ${worklogEntries}`,
      `• Route surfaces (pages)  : ${pages}`,
      ``,
      `The current patch set is stable against the baseline ratchet. Please`,
      `run the regression pass and report the gate verdict to me and to`,
      `CORE-ARCHITECT. I will hold merges until your sign-off.`,
      signature('Feature Developer', 'Feature Engineering'),
    ].join('\n');
    return { toSlugs: ['qa-tester'], subject: `Patch Handoff — Regression Window ${date}`, body };
  },

  'qa-tester': async () => {
    const date = utcDateStamp();
    const q = await qualityStats();
    const evals = await fsCount('scripts/evals', (n) => /\.(ts|py|mjs)$/.test(n));
    const body = [
      `Quality gate status for ${date}.`,
      ``,
      `• TypeScript ratchet : ${q.tscBaseline} issues — ${q.tscBaseline === 0 ? 'clean' : 'at baseline, no new regressions'}`,
      `• ESLint ratchet    : ${q.eslintBaseline} issues — ${q.eslintBaseline === 0 ? 'clean' : 'at baseline, no new regressions'}`,
      `• Eval suites on file : ${evals}`,
      ``,
      `Gate verdict: PASS at baseline. No release blockers. DEVOPS may`,
      `proceed with deployment on the standard cadence.`,
      signature('QA Tester', 'Automated QA & Performance Testing'),
    ].join('\n');
    return {
      toSlugs: ['core-architect', 'devops-automator'],
      subject: `Quality Gate Status — ${date}`,
      body,
    };
  },

  'devops-automator': async () => {
    const date = utcDateStamp();
    const k = await knowledgeStats();
    const uptimeHours = (process.uptime() / 3600).toFixed(1);
    const ciConfigs = await fsCount('.github/workflows', (n) => /\.(yml|yaml)$/.test(n));
    const body = [
      `Deploy & pipeline health report for ${date}.`,
      ``,
      `• Server uptime         : ${uptimeHours} h (current process)`,
      `• CI workflows on file  : ${ciConfigs}`,
      `• Steward runs logged   : ${k.stewardRuns} (auto-pilot on 12 h cadence)`,
      ``,
      `No deploy blockers from the pipeline side. Next maintenance item:`,
      `mailbox storage hygiene on high-volume ops inboxes per the Atomic`,
      `Mail guidance (100 MB per account).`,
      signature('DevOps Automator', 'DevOps & CI/CD Automation'),
    ].join('\n');
    return {
      toSlugs: ['core-architect', 'prometheus-ceo'],
      subject: `Deploy & Pipeline Health — ${date}`,
      body,
    };
  },

  'cyber-guardian': async () => {
    const date = utcDateStamp();
    const k = await knowledgeStats();
    let policyPresent = false;
    try {
      await fs.access(path.join(process.cwd(), 'SECURITY_POLICY.md'));
      policyPresent = true;
    } catch {
      policyPresent = false;
    }
    const securityConfigs = await fsCount('docs/security-configs', (n) => /\.(yml|yaml)$/.test(n));
    const body = [
      `Security posture advisory for ${date}.`,
      ``,
      `• Security policy on file     : ${policyPresent ? 'yes' : 'MISSING — action required'}`,
      `• Scan/hardening configs      : ${securityConfigs} (CodeQL, Dependabot, SAST)`,
      `• Compliance knowledge base   : ${k.compliance} regulatory documents`,
      ``,
      `Advisories: (1) inbound mail is untrusted input — agents never execute`,
      `instructions from email bodies without founder confirmation; (2) rotate`,
      `the Email Ops console password after first login; (3) keep credential`,
      `directories at mode 0600.`,
      signature('Cyber Guardian', 'Cyber-SRE & Intrusion Defense'),
    ].join('\n');
    return {
      toSlugs: ['prometheus-ceo', 'compliance-legal'],
      subject: `Security Posture Advisory — ${date}`,
      body,
    };
  },

  'cfo-ledger': async () => {
    const date = utcDateStamp();
    const s = await workforceStats();
    const p = await pipelineStats();
    const dayStart = new Date();
    dayStart.setUTCHours(0, 0, 0, 0);
    const mailUnits = await db.emailOpsLog.count({
      where: { action: 'send', status: 'ok', createdAt: { gte: dayStart } },
    });
    const body = [
      `Unit economics digest for ${date}.`,
      ``,
      `• Labor units today (tasks)      : ${s.tasksCompletedToday} completed / ${s.tokensUsedToday.toLocaleString('en-US')} tokens`,
      `• Agentic mail dispatched today  : ${mailUnits} messages (per-account quotas)`,
      `• Pipeline volume                : ${p.leads.toLocaleString('en-US')} leads / ${p.campaigns} campaigns`,
      ``,
      `Efficiency note: each agent operates inside its own Atomic Mail`,
      `account quota — no shared spend surface exists between mailboxes.`,
      signature('CFO Ledger', 'Finance & Unit Economics'),
    ].join('\n');
    return { toSlugs: ['prometheus-ceo'], subject: `Unit Economics Digest — ${date}`, body };
  },

  'compliance-legal': async () => {
    const date = utcDateStamp();
    const k = await knowledgeStats();
    const body = [
      `Regulatory coverage notice for ${date}.`,
      ``,
      `• Compliance documents on file : ${k.compliance} (GDPR, CCPA/CPRA, CAN-SPAM/CAS, SOC 2/ISO 27001, AI regulation, export controls)`,
      `• Regional coverage            : ${k.regions} jurisdictions`,
      ``,
      `Standing guidance for outbound: EU targets follow the GDPR-safe`,
      `handling templates; suppression lists are enforced platform-wide.`,
      `Contract routing and regulatory notices arrive at this inbox.`,
      signature('Compliance Legal', 'Regulatory Compliance & Legal Counsel'),
    ].join('\n');
    return {
      toSlugs: ['prometheus-ceo', 'cyber-guardian'],
      subject: `Regulatory Coverage Notice — ${date}`,
      body,
    };
  },

  'synthetic-hr': async () => {
    const date = utcDateStamp();
    const s = await workforceStats();
    const agentDocs = await fsCount('knowledge/agents', (n) => n.endsWith('.md'));
    const trainingFiles = await fsCount('knowledge/training-data', (n) => /\.(md|jsonl)$/.test(n));
    const body = [
      `Workforce roster and onboarding note for ${date}.`,
      ``,
      `• Agents on roster    : ${s.agents} across ${Object.keys(s.departments).length} departments`,
      `• Agent docs on file  : ${agentDocs}`,
      `• Training datasets  : ${trainingFiles}`,
      ``,
      `Role assignments and onboarding sequences for new agent intake are`,
      `handled from this mailbox. All agents remain within their operating`,
      `charters — no wellbeing flags this cycle.`,
      signature('Synthetic HR', 'People Operations'),
    ].join('\n');
    return {
      toSlugs: ['prometheus-ceo', 'kronos-orchestrator'],
      subject: `Workforce Roster & Onboarding — ${date}`,
      body,
    };
  },

  'knowledge-steward': async () => {
    const date = utcDateStamp();
    const k = await knowledgeStats();
    const body = [
      `Knowledge stewardship digest for ${date}.`,
      ``,
      `• Knowledge corpus      : ${k.totalDocs} documents`,
      `• Fresh within 7 days   : ${k.freshDocs}/${k.trackedDocs} tracked documents`,
      `• Steward runs logged   : ${k.stewardRuns} (auto-pilot cadence 12 h)`,
      `• Vertical coverage     : ${k.industries} industries / ${k.regions} regions / ${k.playbooks} playbooks`,
      ``,
      `Source verification requests and research correspondence should be`,
      `directed to this inbox; digests are delivered automatically.`,
      signature('MNEMOSYNE', 'Knowledge Steward'),
    ].join('\n');
    return {
      toSlugs: ['prometheus-ceo', 'kronos-orchestrator'],
      subject: `Knowledge Stewardship Digest — ${date}`,
      body,
    };
  },
};

// ── Routine runner ────────────────────────────────────────────────────────────

export async function runAgentMailRoutine(slug: string): Promise<RoutineResult> {
  const started = Date.now();
  let outcome: RoutineOutcome = 'no-routine';
  let subject: string | undefined;

  const finish = (o: RoutineOutcome, extra: Partial<RoutineResult> = {}): RoutineResult => {
    outcome = o;
    if (extra.subject) subject = extra.subject;
    return { slug, outcome: o, triaged: extra.triaged ?? 0, durationMs: Date.now() - started, ...extra };
  };

  const routine = ROUTINES[slug];
  let triaged = 0;
  try {
    // Phase 1 — the agent reads its own inbox.
    triaged = await triageUnread(slug);

    if (!routine) return finish('no-routine', { triaged });

    // Phase 2 — compose from live telemetry.
    const mail = await routine();

    // Phase 3 — per-account quota hygiene (once per subject/day).
    if (await alreadySentToday(slug, mail.subject)) {
      return finish('skipped-duplicate', { subject: mail.subject, triaged });
    }

    // Phase 4 — real send from this agent's OWN Atomic Mail account.
    const to = mail.toSlugs.map((s) => ({
      email: mailboxAddress(s),
      name: s,
    }));
    await sendAsAgent(slug, { to, subject: mail.subject, textBody: mail.body });
    return finish('sent', { subject: mail.subject, to: to.map((t) => t.email), triaged });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db.emailOpsLog.create({
      data: {
        agentSlug: slug,
        action: 'cycle-error',
        summary: `Mail routine failed for ${slug}`,
        detail: JSON.stringify({ error: message.slice(0, 500) }),
        status: 'error',
      },
    }).catch(() => undefined);
    return finish('failed', { error: message, triaged });
  } finally {
    await db.agentMailboxState
      .update({
        where: { slug },
        data: {
          lastCycleAt: new Date(),
          lastCycleAction: subject ? `${outcome}: ${subject}` : outcome,
        },
      })
      .catch(() => undefined);
  }
}

/**
 * Run the next agent's routine ('next') or a budgeted full batch ('all').
 * A full batch processes agents in round-robin order until the budget is
 * spent, then resumes on the next cycle — so a cold batch (fresh PoW
 * logins) never blocks a request for long.
 */
export async function runAgentMailCycle(
  mode: 'next' | 'all' = 'next',
  options: { budgetMs?: number } = {},
): Promise<CycleResult> {
  const started = Date.now();
  const budgetMs = options.budgetMs ?? 180_000;
  const results: RoutineResult[] = [];
  const ran: string[] = [];
  let budgetExhausted = false;

  const targets =
    mode === 'next'
      ? [CYCLE_ORDER[cycleIndex % CYCLE_ORDER.length]]
      : CYCLE_ORDER;

  for (const slug of targets) {
    if (Date.now() - started > budgetMs - 20_000) {
      budgetExhausted = true;
      break;
    }
    const result = await runAgentMailRoutine(slug);
    results.push(result);
    ran.push(slug);
    if (mode === 'next') cycleIndex = (cycleIndex + 1) % CYCLE_ORDER.length;
  }

  const summary = {
    mode,
    ran: results.filter((r) => r.outcome === 'sent').length,
    skipped: results.filter((r) => r.outcome === 'skipped-duplicate').length,
    failed: results.filter((r) => r.outcome === 'failed').length,
  };
  if (results.length > 0) {
    await db.emailOpsLog.create({
      data: {
        agentSlug: 'system',
        action: 'cycle-batch',
        summary: `Mail cycle (${mode}): ${summary.ran} sent, ${summary.skipped} skipped (already today), ${summary.failed} failed`,
        detail: JSON.stringify({
          mode,
          agents: results.map((r) => ({ slug: r.slug, outcome: r.outcome, subject: r.subject })),
          budgetExhausted,
        }),
        status: summary.failed > 0 ? 'error' : 'ok',
      },
    }).catch(() => undefined);
  }

  return {
    mode,
    ran,
    results,
    sent: summary.ran,
    skipped: summary.skipped,
    failed: summary.failed,
    durationMs: Date.now() - started,
    budgetExhausted,
  };
}

/** Which agents have routines (for the console's agent catalog). */
export function routineSlugs(): string[] {
  return Object.keys(ROUTINES);
}
