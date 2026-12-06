import { NextRequest, NextResponse } from 'next/server';
import { PLAYBOOKS, triggerPlaybook } from '@/lib/lifecycle/playbooks';
import type { PlaybookId } from '@/lib/lifecycle/types';

/** GET  /api/lifecycle/playbooks — registry with full step plans.
 *  POST /api/lifecycle/playbooks — trigger: { playbookId, accountId } */
export async function GET() {
  return NextResponse.json({ playbooks: PLAYBOOKS });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { playbookId?: string; accountId?: string };
    const { playbookId, accountId } = body;
    if (!playbookId || !accountId) {
      return NextResponse.json({ error: 'playbookId and accountId are required' }, { status: 400 });
    }
    const result = await triggerPlaybook(playbookId as PlaybookId, accountId, { actorType: 'user', actorId: null });
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
    return NextResponse.json(result);
  } catch (error) {
    console.error('[lifecycle/playbooks POST] failed:', error);
    return NextResponse.json({ error: 'Failed to trigger playbook' }, { status: 500 });
  }
}
