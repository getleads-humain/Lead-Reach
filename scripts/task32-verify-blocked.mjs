// Verify blocked git_sync did NOT increment devops tasksFailed
import { PrismaClient } from '@prisma/client';
const db = new PrismaClient();

async function main() {
  const devops = await db.workforceAgent.findUnique({ where: { slug: 'devops-automator' }, select: { tasksCompleted: true, tasksFailed: true, tasksInProgress: true } });
  console.log('devops-automator:', JSON.stringify(devops));
  const blocked = await db.workforceTask.count({ where: { status: 'blocked' } });
  const failed = await db.workforceTask.count({ where: { status: 'failed' } });
  const completed = await db.workforceTask.count({ where: { status: 'completed' } });
  console.log(`tasks: completed=${completed} failed=${failed} blocked=${blocked}`);
  const blockedRows = await db.workforceTask.findMany({ where: { status: 'blocked' }, select: { title: true, error: true } });
  for (const b of blockedRows) console.log(`  [blocked] ${b.title}: ${(b.error || '').slice(0, 90)}`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());
