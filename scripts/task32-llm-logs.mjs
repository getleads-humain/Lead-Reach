// Check recent LLM probe logs for the actual error
import { PrismaClient } from '@prisma/client';
const db = new PrismaClient();

async function main() {
  const probes = await db.workforceLog.findMany({
    where: { action: 'llm_probe' },
    orderBy: { createdAt: 'desc' },
    take: 6,
    select: { createdAt: true, level: true, description: true, details: true },
  });
  for (const p of probes) {
    console.log(`[${new Date(p.createdAt).toISOString().slice(11, 19)}] ${p.level}: ${p.description.slice(0, 140)}`);
    if (p.details) {
      try {
        const d = JSON.parse(p.details);
        if (d.error) console.log(`   error: ${String(d.error).slice(0, 160)}`);
      } catch { /* ignore */ }
    }
  }
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());
