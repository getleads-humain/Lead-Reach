/**
 * AgenticMail — workforce tool registration
 * ==========================================
 * Registers the comms superpowers (real SMS, agent-driven outbound voice
 * calls, the vendored call-skill library, agent inbox reads) as Vellum Core
 * tools so every serving agent in the LeadReach pipeline can use them.
 * Called once at server boot from src/instrumentation-node.ts.
 *
 * Every tool degrades cleanly: when the comms server is unconfigured or
 * the calling agent has no AgenticMail account yet, the tool returns an
 * actionable message instead of throwing.
 */

import { getToolRegistry, type ToolRegistry } from '../vellum-core/tool-registry';
import type { ToolDefinition } from '../vellum-core/types';

import {
  agentInbox,
  listAgentCalls,
  sendAgentSms,
  startAgentCall,
} from './actions';
import { getCallSkill, listCallSkills } from './skills';

const AGENTIC_TOOLS: ToolDefinition[] = [
  {
    name: 'agenticmail_send_sms',
    description:
      'Send a real SMS text message from a LeadReach workforce agent\'s dedicated AgenticMail phone number. ' +
      'Use for prospect follow-ups, confirmations, and short time-sensitive touches. ' +
      'Recipient must be E.164 (+countrycode…); body up to 1600 characters. ' +
      'Only message prospects who opted into SMS contact.',
    input_schema: {
      type: 'object',
      properties: {
        agentSlug: {
          type: 'string',
          description: 'Workforce agent slug that sends the SMS (e.g. sales-engine). Defaults to sales-engine.',
        },
        to: { type: 'string', description: 'Recipient phone number in E.164 format, e.g. +12125551234' },
        body: { type: 'string', description: 'Message text (max 1600 characters)' },
      },
      required: ['to', 'body'],
    },
    defaultRiskLevel: 'medium',
    category: 'outreach',
    execute: async (input) => {
      const slug = typeof input.agentSlug === 'string' && input.agentSlug ? input.agentSlug : 'sales-engine';
      const to = typeof input.to === 'string' ? input.to : '';
      const body = typeof input.body === 'string' ? input.body : '';
      const outcome = await sendAgentSms(slug, to, body);
      return {
        content: outcome.ok
          ? `SMS sent from ${slug} to ${to} (status: ${outcome.sms?.status ?? 'sent'}, id: ${outcome.sms?.id ?? 'n/a'}).`
          : `SMS failed: ${outcome.error}`,
        isError: !outcome.ok,
      };
    },
  },
  {
    name: 'agenticmail_start_voice_call',
    description:
      'Start an agent-driven outbound voice call: the workforce agent dials the number and runs the ' +
      'call mission with the given task brief (discovery, follow-up, scheduling, escalation). ' +
      'Recipient must be E.164. Optionally attach a call-skill playbook id from agenticmail_call_skills. ' +
      'Only call numbers with a lawful contact basis — never cold-dial without per-prospect authorization.',
    input_schema: {
      type: 'object',
      properties: {
        agentSlug: {
          type: 'string',
          description: 'Workforce agent slug that places the call (e.g. sales-engine). Defaults to sales-engine.',
        },
        to: { type: 'string', description: 'Recipient phone number in E.164 format, e.g. +12125551234' },
        task: { type: 'string', description: 'The mission brief the voice agent executes on the call (min 10 chars)' },
        skillId: {
          type: 'string',
          description: 'Optional call-skill playbook id (see agenticmail_call_skills), e.g. bant-discovery-call',
        },
      },
      required: ['to', 'task'],
    },
    defaultRiskLevel: 'high',
    category: 'outreach',
    execute: async (input) => {
      const slug = typeof input.agentSlug === 'string' && input.agentSlug ? input.agentSlug : 'sales-engine';
      const to = typeof input.to === 'string' ? input.to : '';
      const task = typeof input.task === 'string' ? input.task : '';
      const skillId = typeof input.skillId === 'string' && input.skillId ? input.skillId : undefined;
      const outcome = await startAgentCall(slug, to, task, skillId);
      return {
        content: outcome.ok
          ? `Voice mission ${outcome.mission?.missionId} started from ${slug} to ${to} (status: ${outcome.mission?.status}). Track it with agenticmail_call_status.`
          : `Voice call failed: ${outcome.error}`,
        isError: !outcome.ok,
      };
    },
  },
  {
    name: 'agenticmail_call_skills',
    description:
      'Browse the vendored AgenticMail call-skill library: 200+ structured phone-call playbooks ' +
      '(discovery calls, gatekeeper handling, objection de-escalation, negotiation anchors, voicemails). ' +
      'With an id, returns the full playbook; without, returns recommended B2B playbooks.',
    input_schema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Optional playbook id for the full skill (e.g. bant-discovery-call)' },
      },
    },
    defaultRiskLevel: 'low',
    category: 'outreach',
    execute: async (input) => {
      if (typeof input.id === 'string' && input.id) {
        const skill = await getCallSkill(input.id);
        if (!skill) return { content: `No call skill found with id '${input.id}'.`, isError: true };
        return {
          content: [
            `# ${skill.name} (${skill.id})`,
            skill.description,
            skill.whenToUse ? `\nWhen to use: ${skill.whenToUse}` : '',
            skill.preconditions.length > 0 ? `\nPreconditions:\n${skill.preconditions.map((p) => `- ${p}`).join('\n')}` : '',
            skill.principles.length > 0 ? `\nPrinciples:\n${skill.principles.map((p) => `- ${p}`).join('\n')}` : '',
            skill.disclaimer ? `\nDisclaimer: ${skill.disclaimer}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
          isError: false,
        };
      }
      const skills = await listCallSkills();
      const recommended = skills.filter((skill) => skill.recommended);
      const lines = recommended.map((skill) => `- ${skill.id}: ${skill.name} — ${skill.description.slice(0, 140)}`);
      return {
        content:
          `Call-skill library: ${skills.length} playbooks vendored. Recommended for B2B outreach:\n${lines.join('\n')}\n` +
          `Pass any id to this tool for the full playbook.`,
        isError: false,
      };
    },
  },
  {
    name: 'agenticmail_check_inbox',
    description:
      'Read the inbox of a workforce agent\'s AgenticMail account (self-hosted mail channel — separate from ' +
      'the @atomicmail.ai mailboxes). Returns the latest message envelopes (subject, from, date).',
    input_schema: {
      type: 'object',
      properties: {
        agentSlug: { type: 'string', description: 'Workforce agent slug whose inbox to read' },
        limit: { type: 'number', description: 'Maximum messages to return (1-100, default 20)' },
      },
      required: ['agentSlug'],
    },
    defaultRiskLevel: 'low',
    category: 'outreach',
    execute: async (input) => {
      const slug = typeof input.agentSlug === 'string' ? input.agentSlug : '';
      const limit = typeof input.limit === 'number' ? input.limit : 20;
      const outcome = await agentInbox(slug, limit);
      if (!outcome.ok) return { content: `Inbox read failed: ${outcome.error}`, isError: true };
      const messages = outcome.inbox?.messages ?? [];
      if (messages.length === 0) return { content: `Inbox for '${slug}' is empty.`, isError: false };
      const lines = messages.map(
        (message) =>
          `- [${message.date}] ${(message.from ?? []).map((f) => f.address).join(', ') || 'unknown'}: ${message.subject}`,
      );
      return { content: `Inbox for '${slug}' (${messages.length}/${outcome.inbox?.total ?? messages.length}):\n${lines.join('\n')}`, isError: false };
    },
  },
  {
    name: 'agenticmail_call_status',
    description:
      'Check the status of voice-call missions (dialing, connected, conversing, needs_operator, completed, failed, cancelled). ' +
      'With a missionId returns that mission; without, the most recent missions.',
    input_schema: {
      type: 'object',
      properties: {
        agentSlug: { type: 'string', description: 'Optional workforce agent slug to filter missions by' },
      },
    },
    defaultRiskLevel: 'low',
    category: 'outreach',
    execute: async (input) => {
      const slug = typeof input.agentSlug === 'string' && input.agentSlug ? input.agentSlug : null;
      const missions = await listAgentCalls(slug, 10);
      if (missions.length === 0) {
        return { content: 'No voice-call missions recorded yet.', isError: false };
      }
      const lines = missions.map(
        (mission) =>
          `- ${mission.missionId} [${mission.status}] ${mission.agentSlug} → ${mission.toNumber} ` +
          `(${new Date(mission.startedAt).toISOString().slice(0, 16)})${mission.skillId ? ` skill=${mission.skillId}` : ''}`,
      );
      return { content: `Recent voice-call missions:\n${lines.join('\n')}`, isError: false };
    },
  },
];

/** Register the agenticmail_* tools (idempotent — same owner re-register just updates). */
export function registerAgenticMailTools(registry: ToolRegistry = getToolRegistry()): void {
  for (const tool of AGENTIC_TOOLS) {
    registry.registerTool(tool, 'plugin', 'agenticmail');
  }
}
