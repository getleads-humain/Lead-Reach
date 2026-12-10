import { db } from '@/lib/db';
import { spawn } from 'child_process';
import { NextRequest, NextResponse } from 'next/server';
import { buildDiscoveryQuery } from '@/lib/campaign-query';

const runningPipelines = new Set<string>();

/**
 * Spawn-argument safety (mirrors POST /api/campaigns): reject strings with
 * shell metacharacters / null bytes / excessive length before passing them
 * to the child process. spawn() uses an argument array (no shell), so this
 * is defense-in-depth against uncontrolled command-line arguments.
 */
function isSafeSpawnArg(value: string, maxLength = 1000): boolean {
  if (typeof value !== 'string') return false;
  if (value.length === 0 || value.length > maxLength) return false;
  if (/[\x00`$\\!;|&<>(){}\[\]#~]/.test(value)) return false;
  return true;
}

/**
 * POST /api/campaigns/[id]/run-pipeline
 *
 * Triggers the full 4-stage lead generation pipeline for a campaign.
 * Uses detached bun process for pipeline execution.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: campaignId } = await params;
    const body = await request.json().catch(() => ({}));

    const campaign = await db.campaign.findUnique({ where: { id: campaignId } });
    if (!campaign) {
      return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });
    }

    if (campaign.status === 'archived') {
      return NextResponse.json(
        { error: 'Cannot run pipeline on archived campaign.' },
        { status: 400 },
      );
    }

    if (runningPipelines.has(campaignId)) {
      return NextResponse.json({
        started: false,
        status: 'already_running',
        message: 'A pipeline is already running for this campaign.',
      });
    }

    const runningTasks = await db.agentTask.findMany({
      where: { campaignId, status: 'running' },
    });
    // STALE DETECTION: a 'running' task whose startedAt is older than
    // STALE_TASK_MS belongs to a run that died with its process (server
    // restart, crashed worker, pre-fix aborted stream). Refusing to start
    // because of those ghosts wedged campaigns permanently. Cancel them
    // and proceed; genuinely fresh tasks still block a double start.
    const STALE_TASK_MS = 15 * 60 * 1000;
    const freshRunningTasks = runningTasks.filter(
      (t) => t.startedAt && Date.now() - t.startedAt.getTime() < STALE_TASK_MS,
    );
    if (freshRunningTasks.length > 0) {
      return NextResponse.json({
        started: false,
        status: 'already_running',
        message: 'A pipeline is already running for this campaign.',
      });
    }
    if (runningTasks.length > freshRunningTasks.length) {
      // Cancel the stale ghosts so the UI stops showing "running"
      await db.agentTask.updateMany({
        where: { campaignId, status: 'running' },
        data: { status: 'cancelled', completedAt: new Date() },
      });
    }

    if (campaign.status !== 'active') {
      await db.campaign.update({
        where: { id: campaignId },
        data: { status: 'active' },
      });
    }

    const industry = campaign.targetIndustry || '';
    const location = campaign.targetLocation || '';
    // Shared query builder — searchKeywords → campaign name (main
    // keywords) → targetIndustry. See @/lib/campaign-query for rationale.
    const query: string =
      body.query || buildDiscoveryQuery(campaign) || campaign.name;

    // Validate every spawn argument before launching the worker
    if (!isSafeSpawnArg(query)) {
      return NextResponse.json(
        { error: 'Query contains characters that cannot be used in a pipeline run.' },
        { status: 400 },
      );
    }
    if (industry && !isSafeSpawnArg(industry, 200)) {
      return NextResponse.json(
        { error: 'Campaign industry contains invalid characters.' },
        { status: 400 },
      );
    }
    if (location && !isSafeSpawnArg(location, 200)) {
      return NextResponse.json(
        { error: 'Campaign location contains invalid characters.' },
        { status: 400 },
      );
    }

    runningPipelines.add(campaignId);

    // Spawn the pipeline as a completely detached process.
    //
    // RUNTIME: `npx tsx` (Node) — NOT `bun run`. Bun 1.3.14 crashes
    // silently mid-Prisma-call in this worker (documented in
    // spawnPipelineWorker in POST /api/campaigns); the legacy route used
    // bun anyway, so its runs could die without a trace and campaigns
    // hung at "running". Same argument-array spawn as the main route:
    // no shell interpolation, inputs pre-validated.
    try {
      const logFile = `/tmp/pipeline-${campaignId}.log`;
      const child = spawn(
        'npx',
        [
          'tsx',
          'src/lib/workers/pipeline-worker.ts',
          campaignId,
          query,
          industry || '',
          location || '',
        ],
        {
          stdio: ['ignore', 'pipe', 'pipe'],
          detached: true,
          env: {
            ...process.env,
            // ABSOLUTE path — see spawnPipelineWorker for the Prisma
            // relative-sqlite-path crash this prevents.
            DATABASE_URL: 'file:/home/z/my-project/db/custom.db',
          },
          cwd: '/home/z/my-project',
        },
      );

      const fs = await import('fs');
      const logStream = fs.createWriteStream(logFile, { flags: 'a' });
      child.stdout?.pipe(logStream);
      child.stderr?.pipe(logStream);

      child.unref();

      // Clean up the running set after a timeout
      setTimeout(() => {
        runningPipelines.delete(campaignId);
      }, 10 * 60 * 1000); // 10 minutes
    } catch (spawnError) {
      runningPipelines.delete(campaignId);
      console.error('[Pipeline] Failed to spawn worker:', spawnError);
    }

    return NextResponse.json({
      started: true,
      status: 'running',
      campaignId,
      campaignName: campaign.name,
      message: 'Pipeline started in the background. Poll /api/campaigns/[id]/pipeline-status for progress.',
    });
  } catch (error) {
    console.error('[Pipeline] Failed to start:', error);
    return NextResponse.json(
      { error: 'Pipeline execution failed to start', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 },
    );
  }
}
