// Task 32 audit: current state of the AI workforce (agents, health, tasks, logs)
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();

const pad = (s, n) => String(s).padEnd(n, ' ');

async function main() {
  const agents = await db.workforceAgent.findMany({ orderBy: [{ priority: 'desc' }, { name: 'asc' }] });
  console.log(`=== ${agents.length} WorkforceAgents ===`);
  console.log(
    pad('slug', 28) + pad('status', 10) + pad('health', 10) + pad('score', 6) +
    pad('sr%', 6) + pad('done', 6) + pad('fail', 6) + pad('prog', 6) + pad('cap', 5) + 'lastActive'
  );
  for (const a of agents) {
    const last = a.lastActiveAt ? new Date(a.lastActiveAt).toISOString().replace('T', ' ').slice(0, 16) : 'never';
    console.log(
      pad(a.slug, 28) + pad(a.status, 10) + pad(a.health, 10) + pad(a.healthScore, 6) +
      pad((a.successRate * 100).toFixed(0), 6) + pad(a.tasksCompleted, 6) + pad(a.tasksFailed, 6) +
      pad(a.tasksInProgress, 6) + pad(a.maxConcurrentTasks, 5) + last
    );
  }

  const avgHealth = agents.length ? Math.round(agents.reduce((s, a) => s + a.healthScore, 0) / agents.length) : 0;
  console.log(`\navgHealthScore = ${avgHealth}`);

  const statuses = await db.workforceAgent.groupBy({ by: ['status'], _count: true });
  console.log('statuses:', JSON.stringify(statuses));

  // Tasks stats
  const taskAgg = await db.workforceTask.groupBy({ by: ['status'], _count: true });
  console.log('tasks by status:', JSON.stringify(taskAgg));

  // recent task timestamps
  const recent = await db.workforceTask.findMany({ orderBy: { createdAt: 'desc' }, take: 5, select: { title: true, status: true, createdAt: true, agentId: true } });
  console.log('\n5 most recent tasks:');
  for (const t of recent) console.log(` - [${t.status}] ${t.title} @ ${new Date(t.createdAt).toISOString()}`);

  // Logs in last 24h
  const dayAgo = new Date(Date.now() - 24 * 3600 * 1000);
  const logs24 = await db.workforceLog.count({ where: { logDate: { gte: dayAgo } } });
  const logsTotal = await db.workforceLog.count();
  console.log(`\nworkforce logs: last24h=${logs24} total=${logsTotal}`);

  // How stale are agents?
  const now = Date.now();
  const buckets = { fresh5m: 0, fresh1h: 0, stale4h: 0, stale24h: 0, stale7d: 0, ancient: 0 };
  for (const a of agents) {
    if (!a.lastActiveAt) { buckets.ancient++; continue; }
    const age = (now - new Date(a.lastActiveAt).getTime()) / 60000;
    if (age <= 5) buckets.fresh5m++;
    else if (age <= 60) buckets.fresh1h++;
    else if (age <= 240) buckets.stale4h++;
    else if (age <= 1440) buckets.stale24h++;
    else if (age <= 10080) buckets.stale7d++;
    else buckets.ancient++;
  }
  console.log('lastActiveAt age buckets (min):', JSON.stringify(buckets));

  // Ops state
  const opsCount = await db.opsCycle.count().catch(() => -1);
  console.log(`opsCycles=${opsCount}`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());
