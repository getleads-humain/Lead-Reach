/**
 * OpenMausBot decision model — Lead-Reach Ask AI router
 * =====================================================
 * Port of the OpenMausBot decision-model pattern (upstream:
 * vendor/openmausbot/docs/decision-model.md, commit c02f615): rooms set to
 * "Auto" pick the agent that fits each un-mentioned message in a few hundred
 * milliseconds, falling back to the room's lead whenever the decision model
 * is off or unsure.
 *
 * Lead-Reach adaptation for Ask AI:
 *   1. DETERMINISTIC FAST PATH — the skill-fit word-share ranking (no model
 *      call, ~1ms) scores every active agent's skills against the message.
 *      When the best agent's score clears a confidence margin, route there
 *      directly. The same words always pick the same agent, so behavior is
 *      stable and the prompt cache holds.
 *   2. LLM FALLBACK — when the deterministic ranking is ambiguous, one small
 *      LLM call (glm-4.7-flash, temperature 0) classifies the message; when
 *      the LLM is off or unsure, fall back to the lead agent
 *      (orchestrator), exactly like upstream.
 */

import { rankSkills } from './skill-fit';
import { db } from '@/lib/db';
import type { AgentName } from '@/lib/types';
import { callLLMForJSON } from '@/lib/llm';

export interface RoutableAgent {
  agent: AgentName;
  displayName: string;
  /** What this agent does, in plain words — the ranking surface. */
  about: string;
  /** Skill names + descriptions widen the surface. */
  skills: Array<{ name: string; description: string }>;
}

/** The Lead-Reach fallback "room lead" — the orchestrator routes everything
 * the decider cannot place, exactly like upstream's lead fallback. */
export const LEAD_AGENT: AgentName = 'orchestrator';

export const ROUTING_CONFIDENCE = 1.0;
/** The best agent must beat the runner-up by this margin to skip the LLM call. */
export const ROUTING_MARGIN = 0.35;

export interface RoutingDecision {
  agent: AgentName;
  displayName: string;
  method: 'deterministic' | 'llm' | 'lead-fallback';
  confident: boolean;
  scores: Array<{ agent: AgentName; score: number }>;
  /** Why the decider answered the way it did (shown in Ask AI debug output). */
  reason: string;
}

/** The platform's fixed agent roster surface (no DB needed — same words,
 * same result, prompt cache holds). */
export const AGENT_SURFACE: ReadonlyArray<RoutableAgent> = [
  {
    agent: 'orchestrator',
    displayName: 'Orchestrator',
    about: 'coordinate agents, plan multi-step workflows, delegate work, approve actions, general questions and anything unclear',
    skills: [],
  },
  {
    agent: 'prospect-discovery',
    displayName: 'Prospect Discovery',
    about: 'find leads, discover prospects, search companies, build target lists and ideal customer profiles',
    skills: [],
  },
  {
    agent: 'data-enrichment',
    displayName: 'Data Enrichment',
    about: 'enrich lead records with contact emails, phones, firmographics and company details, verify and clean data',
    skills: [],
  },
  {
    agent: 'web-research',
    displayName: 'Web Research',
    about: 'research markets, competitors, companies and people, crawl websites, read pages, gather news and signals',
    skills: [],
  },
  {
    agent: 'lead-qualification',
    displayName: 'Lead Qualification',
    about: 'score leads, qualify opportunities, prioritize pipeline, assess fit and intent',
    skills: [],
  },
  {
    agent: 'outreach-composer',
    displayName: 'Outreach Composer',
    about: 'compose outreach emails, cold messages, follow-up sequences and social posts, personalize messaging',
    skills: [],
  },
  {
    agent: 'pipeline-manager',
    displayName: 'Pipeline Manager',
    about: 'manage sales pipeline, forecast revenue, track deals, customer health and account plans',
    skills: [],
  },
  {
    agent: 'report-generator',
    displayName: 'Report Generator',
    about: 'build reports, dashboards, KPI analytics, charts and data summaries',
    skills: [],
  },
];

/** Enrich the fixed surface with each agent's active DB skills (best effort). */
export async function loadAgentSurface(): Promise<RoutableAgent[]> {
  try {
    const skills = await db.agentSkill.findMany({
      where: { status: 'active' },
      select: { agentName: true, name: true, description: true },
      take: 500,
    });
    const byAgent = new Map<AgentName, Array<{ name: string; description: string }>>();
    for (const skill of skills) {
      const list = byAgent.get(skill.agentName as AgentName) ?? [];
      list.push({ name: skill.name, description: skill.description });
      byAgent.set(skill.agentName as AgentName, list);
    }
    return AGENT_SURFACE.map((entry) => ({
      ...entry,
      skills: [...entry.skills, ...(byAgent.get(entry.agent) ?? []).slice(0, 12)],
    }));
  } catch {
    return [...AGENT_SURFACE];
  }
}

function deterministicScores(surface: readonly RoutableAgent[], message: string): Array<{ agent: RoutableAgent; score: number }> {
  // Rank each agent as if it were a "skill" whose description is its about-line
  // plus its skills; the fit words it shares with the message give the score.
  return surface
    .map((entry) => {
      const description = [entry.about, ...entry.skills.map((s) => `${s.name} ${s.description}`)].join(' ');
      const fake = [{ name: entry.displayName.replace(/\s+/g, '-').toLowerCase(), description }];
      // Rank against this message alone; the score of the only entry is the agent's score.
      const hits = rankSkills(fake, message);
      return { agent: entry, score: hits.length > 0 ? hits[0]!.fitScore : 0 };
    })
    .sort((a, b) => b.score - a.score);
}

/** Route a user message to the best agent. Deterministic first (fast,
 * stable); one small LLM call only when ambiguous; lead fallback when the
 * model is off or unsure. */
export async function routeMessage(
  message: string,
  options: { useLlm?: boolean; surface?: readonly RoutableAgent[] } = {},
): Promise<RoutingDecision> {
  const surface = options.surface ?? await loadAgentSurface();
  const scores = deterministicScores(surface, message);
  const ranked = scores.map(({ agent, score }) => ({ agent: agent.agent, score }));
  const best = scores[0];
  const runnerUp = scores[1];

  if (best && best.score >= ROUTING_CONFIDENCE && (!runnerUp || best.score - runnerUp.score >= ROUTING_MARGIN)) {
    return {
      agent: best.agent.agent,
      displayName: best.agent.displayName,
      method: 'deterministic',
      confident: true,
      scores: ranked,
      reason: `word-share ranking: ${best.agent.displayName} scored ${best.score.toFixed(2)} (runner-up ${runnerUp ? runnerUp.agent.displayName : 'none'} at ${runnerUp ? runnerUp.score.toFixed(2) : '0'})`,
    };
  }

  if (options.useLlm !== false) {
    try {
      const pick = await callLLMForJSON<Record<string, unknown>>(
        `A lead-generation platform routes user messages to one of these agents:\n${surface.map((s) => `- ${s.agent}: ${s.about}`).join('\n')}\n\nReply with JSON {"agent": "<agent id>", "confident": true|false}. Choose "orchestrator" if unsure.`,
        `User message: ${message}`,
        { temperature: 0, maxTokens: 200 },
      );
      const agent = typeof pick?.agent === 'string' ? pick.agent : null;
      const valid = surface.some((s) => s.agent === agent);
      if (valid) {
        const entry = surface.find((s) => s.agent === agent)!;
        return {
          agent: entry.agent,
          displayName: entry.displayName,
          method: 'llm',
          confident: pick?.confident === true,
          scores: ranked,
          reason: `decision model chose ${entry.displayName}${pick?.confident === true ? ' (confident)' : ' (unconfident)'}`,
        };
      }
    } catch {
      // Model off or failed — fall through to the lead agent, like upstream.
    }
  }

  const lead = surface.find((s) => s.agent === LEAD_AGENT) ?? surface[0]!;
  return {
    agent: lead.agent,
    displayName: lead.displayName,
    method: 'lead-fallback',
    confident: false,
    scores: ranked,
    reason: 'deterministic ranking ambiguous and decision model unavailable — routed to the lead (orchestrator)',
  };
}
