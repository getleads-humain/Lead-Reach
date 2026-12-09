// Task 32: analyze failure root causes from real WorkforceTask rows
import { PrismaClient } from '@prisma/client';
const db = new PrismaClient();

async function main() {
  // Task rows by status
  const byStatus = await db.workforceTask.groupBy({ by: ['status'], _count: true });
  console.log('task rows by status:', JSON.stringify(byStatus));

  // Failed tasks by tags (job id)
  const failed = await db.workforceTask.findMany({ where: { status: 'failed' }, select: { tags: true, error: true, createdAt: true } });
  console.log(`\nfailed rows total: ${failed.length}`);
  const byJob = {};
  for (const f of failed) {
    let job = 'unknown';
    try { const t = JSON.parse(f.tags || '[]'); job = t.find((x) => x.startsWith('job:')) || t[0] || 'no-tags'; } catch { /* keep */ }
    byJob[job] = (byJob[job] || 0) + 1;
  }
  console.log('failed by job:', JSON.stringify(byJob, null, 2));

  // Sample errors per job
  const seen = new Set();
  for (const f of failed) {
    let job = 'unknown';
    try { const t = JSON.parse(f.tags || '[]'); job = t.find((x) => x.startsWith('job:')) || 'no-tags'; } catch { /* keep */ }
    if (seen.has(job)) continue;
    seen.add(job);
    console.log(`\n[${job}] sample error @ ${new Date(f.createdAt).toISOString()}:\n  ${(f.error || '').slice(0, 220)}`);
  }

  // Completed vs failed per agent over last 24h and last 7d
  for (const [label, since] of [['24h', Date.now() - 24*3600e3], ['7d', Date.now() - 7*24*3600e3]]) {
    const rows = await db.workforceTask.findMany({
      where: { createdAt: { gte: new Date(since) } },
      select: { agentId: true, status: true },
    });
    const agents = await db.workforceAgent.findMany({ select: { id: true, slug: true } });
    const bySlug = new Map(agents.map(a => [a.id, a.slug]));
    const agg = {};
    for (const r of rows) {
      const s = bySlug.get(r.agentId) || 'unknown';
      agg[s] = agg[s] || { completed: 0, failed: 0, other: 0 };
      if (r.status === 'completed') agg[s].completed++;
      else if (r.status === 'failed') agg[s].failed++;
      else agg[s].other++;
    }
    console.log(`\n=== per-agent task outcomes (${label}) ===`);
    for (const [slug, a] of Object.entries(agg)) console.log(`${slug.padEnd(22)} done=${a.completed} fail=${a.failed} other=${a.other}`);
  }

  // durationMs stats on completed ops tasks (real-time performance baseline)
  const done = await db.workforceTask.findMany({
    where: { status: 'completed', durationMs: { not: null } },
    orderBy: { completedAt: 'desc' }, take: 200, select: { durationMs: true, tags: true },
  });
  if (done.length) {
    const ds = done.map(d => d.durationMs).sort((a, b) => a - b);
    const p = (q) => ds[Math.floor(ds.length * q)] ?? 0;
    console.log(`\ndurationMs (n=${ds.length}): p50=${p(0.5)}ms p95=${p(0.95)}ms max=${ds[ds.length-1]}ms`);
  }

  // LLM health check availability
  const healthRoute = await db.workforceLog.count({ where: { action: 'llm_probe' } });
  console.log(`\nllm_probe log entries: ${healthRoute}`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());
