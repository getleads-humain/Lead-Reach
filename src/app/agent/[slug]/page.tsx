import { AGENT_DETAILS_FULL } from '@/lib/agent-details';
import { notFound } from 'next/navigation';
import { AgentDetailPage } from './agent-detail-page';

interface PageProps {
  params: Promise<{ slug: string }>;
}

/**
 * Normalize an agent detail record before rendering: the static registry is
 * curated by hand (and was restored across sandbox generations), so any
 * missing array/string field must fall back to a safe empty value instead of
 * crashing the static prerender of /agent/[slug].
 */
function normalizeAgent(slug: string, raw: (typeof AGENT_DETAILS_FULL)[keyof typeof AGENT_DETAILS_FULL]) {
  const arrays = [
    'capabilities', 'pipelineStages', 'knowledgeBase', 'tools', 'metrics',
    'channels', 'dependencies', 'faqs', 'userPromptTemplates', 'toolCallExamples',
    'examples', 'guardrails', 'decisionMatrix', 'failureModes', 'evaluationCases',
  ] as const;
  const agent: Record<string, unknown> = { ...raw, slug };
  for (const key of arrays) {
    if (!Array.isArray(agent[key])) agent[key] = [];
  }
  agent.config = {
    ...(raw.config ?? {}),
    systemPromptFull: raw.config?.systemPromptFull ?? '',
    systemPromptSummary: raw.config?.systemPromptSummary ?? '',
    name: raw.config?.name ?? raw.displayName ?? raw.name,
  };
  return agent as typeof raw;
}

export default async function AgentSlugPage({ params }: PageProps) {
  const { slug } = await params;
  const raw = AGENT_DETAILS_FULL[slug as keyof typeof AGENT_DETAILS_FULL];

  if (!raw) {
    notFound();
  }

  return <AgentDetailPage agent={normalizeAgent(slug, raw)} />;
}

// Generate static params for all agents
export async function generateStaticParams() {
  return Object.keys(AGENT_DETAILS_FULL).map((slug) => ({ slug }));
}
