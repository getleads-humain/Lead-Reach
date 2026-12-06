import { NextRequest, NextResponse } from 'next/server';
import { executeLifecycleAction, getLifecycleAgent } from '@/lib/lifecycle/agents';

/**
 * POST /api/lifecycle/agents/[slug]/act
 * Body: { action: string, accountId?: string, ...params }
 *
 * Executes a REAL agent action against the customer graph. Deterministic
 * engines do the work; the LLM is only used for text artifacts (briefs,
 * proposals) and never for scores, state or amounts.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await params;
    const agent = getLifecycleAgent(slug);
    if (!agent) return NextResponse.json({ error: `Unknown lifecycle agent "${slug}"` }, { status: 404 });

    const body = (await request.json()) as Record<string, unknown>;
    const action = typeof body.action === 'string' ? body.action : '';
    const actionDef = agent.actions.find((a) => a.action === action);
    if (!actionDef) {
      return NextResponse.json({ error: `Unknown action "${action}" for ${agent.name}. Available: ${agent.actions.map((a) => a.action).join(', ')}` }, { status: 400 });
    }

    const params2: Record<string, string> = {};
    for (const [k, v] of Object.entries(body)) {
      if (k !== 'action' && v != null) params2[k] = String(v);
    }
    if (actionDef.requiresAccountId && !params2.accountId) {
      return NextResponse.json({ error: `Action "${action}" requires an accountId` }, { status: 400 });
    }

    const result = await executeLifecycleAction(slug, action, params2);
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (error) {
    console.error('[lifecycle/agent act] failed:', error);
    return NextResponse.json({ error: 'Agent action failed' }, { status: 500 });
  }
}
