/**
 * AgenticMail — platform bridge (public surface)
 * ================================================
 * Self-hosted email / SMS / agent-driven voice-call infrastructure for
 * the LeadReach AI workforce. Upstream project vendored at
 * vendor/agenticmail (MIT); full runbook in docs/agentic-mail-integration.md.
 *
 *   config.ts       — env gating (AGENTICMAIL_API_URL / _API_KEY / …)
 *   client.ts       — typed REST client (master + per-agent auth)
 *   agents.ts       — the 15 workforce agent → lrxam-* account registry
 *   credentials.ts   — per-agent ak_ provisioning + AES-256-GCM sealing
 *   skills.ts       — vendored call-skill library loader
 *   actions.ts      — server actions used by routes, tools and loops
 *   tools.ts        — agenticmail_* Vellum Core tool registration
 */

export {
  agenticMailNotConfiguredMessage,
  isAgenticMailConfigured,
  resolveAgenticMailEnv,
  type AgenticMailEnv,
} from './config';
export { AgenticMailClient, AgenticMailError, type AgenticMailRequestOptions } from './client';
export { AGENT_COMMS, AGENT_COMMS_MAP, COMMS_AGENT_SLUGS, commsForAgent, type AgentCommsSpec } from './agents';
export {
  agentClientFor,
  findCommsCredential,
  provisionCommsAgent,
  storedCredentialSlugs,
  type CommsCredential,
} from './credentials';
export {
  applyCallSkillToTask,
  getCallSkill,
  listCallSkills,
  RECOMMENDED_SKILL_IDS,
  type CallSkillDetail,
  type CallSkillSummary,
} from './skills';
export {
  agentCommsStatus,
  agentInbox,
  listAgentCalls,
  listAgentSms,
  provisionAgent,
  refreshCallMissions,
  sendAgentEmail,
  sendAgentSms,
  startAgentCall,
  syncAgentSms,
  type CallMissionRow,
  type CallOutcome,
  type CommsStatus,
  type SmsSendOutcome,
} from './actions';
export { registerAgenticMailTools } from './tools';
export * from './types';
