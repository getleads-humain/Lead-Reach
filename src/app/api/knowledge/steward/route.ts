/**
 * /api/knowledge/steward — Knowledge Base Auto-Pilot (MNEMOSYNE)
 * ==============================================================
 * The steward agent's control surface for the Knowledge Base Admin UI.
 *
 * GET  — auto-pilot status + configuration + run history (with real,
 *        measured improvement deltas for every past run).
 *
 * POST — { action: 'run_now' | 'pause' | 'resume' | 'configure' }
 *   run_now    — force an immediate stewardship cycle (live-web research
 *                + LLM enrichment + version advancement + gap authoring)
 *   pause      — suspend the daily auto-pilot
 *   resume     — re-enable; next update is scheduled immediately
 *   configure  — { config: { cadenceHours, docsPerRun, maxNewDocsPerRun } }
 */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300; // 5 minutes — a manual run researches + enriches several docs

import {
  getStewardStatus,
  getStewardHistory,
  setStewardConfig,
  runKnowledgeStewardOnce,
  type StewardConfig,
} from '@/lib/knowledge/steward';

export async function GET() {
  try {
    const status = await getStewardStatus();
    const history = getStewardHistory(20);
    return Response.json(
      {
        ok: true,
        status,
        history,
      },
      { status: 200 },
    );
  } catch (err) {
    console.error('[/api/knowledge/steward GET] Error:', err);
    return Response.json(
      { ok: false, error: 'Failed to load steward status' },
      { status: 500 },
    );
  }
}

interface StewardActionBody {
  action?: string;
  maxDocs?: number;
  maxNewDocs?: number;
  config?: Partial<StewardConfig>;
}

export async function POST(request: Request) {
  try {
    let body: StewardActionBody = {};
    try {
      body = (await request.json()) as StewardActionBody;
    } catch {
      body = {};
    }

    const action = body.action ?? '';

    if (action === 'run_now') {
      // Manual runs use a tighter budget so the HTTP response stays within
      // the route's maxDuration; the scheduled daily cycle uses full budget.
      const maxDocs = Math.min(Math.max(body.maxDocs ?? 3, 1), 8);
      const maxNewDocs = Math.min(Math.max(body.maxNewDocs ?? 0, 0), 3);
      const result = await runKnowledgeStewardOnce({ force: true, trigger: 'manual', maxDocs, maxNewDocs });
      const status = await getStewardStatus();
      return Response.json({ ok: true, result, status }, { status: 200 });
    }

    if (action === 'pause') {
      const config = await setStewardConfig({ enabled: false });
      return Response.json({ ok: true, config }, { status: 200 });
    }

    if (action === 'resume') {
      const config = await setStewardConfig({ enabled: true });
      const status = await getStewardStatus();
      return Response.json({ ok: true, config, status }, { status: 200 });
    }

    if (action === 'configure' && body.config) {
      const config = await setStewardConfig(body.config);
      const status = await getStewardStatus();
      return Response.json({ ok: true, config, status }, { status: 200 });
    }

    return Response.json(
      { ok: false, error: "Unknown action. Use 'run_now', 'pause', 'resume', or 'configure'." },
      { status: 400 },
    );
  } catch (err) {
    console.error('[/api/knowledge/steward POST] Error:', err);
    return Response.json(
      { ok: false, error: 'Steward action failed' },
      { status: 500 },
    );
  }
}
