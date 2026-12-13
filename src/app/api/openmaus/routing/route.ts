/**
 * /api/openmaus/routing — the OpenMausBot decision model for Lead-Reach
 *
 * POST { message: string, useLlm?: boolean }
 * Routes a user message to the workforce agent that fits it:
 * deterministic word-share ranking first (no model call, ~1ms), one small
 * LLM call only when ambiguous, lead (orchestrator) fallback when the
 * decision model is off or unsure. This is the same router Ask AI uses.
 */
import { NextRequest, NextResponse } from 'next/server';

import { routeMessage } from '@/lib/openmaus/decision-routing';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const message = typeof body?.message === 'string' ? body.message.trim() : '';
    if (!message) {
      return NextResponse.json({ error: 'Request body must include a non-empty "message"' }, { status: 400 });
    }
    const useLlm = body?.useLlm !== false;
    const decision = await routeMessage(message, { useLlm });
    return NextResponse.json(decision);
  } catch (error) {
    console.error('[openmaus:routing] POST error:', error);
    return NextResponse.json({ error: 'Routing failed' }, { status: 500 });
  }
}
