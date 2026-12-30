/**
 * Restore demo data after a sandbox rebuild wipes db/custom.db.
 * Reuses the /api/seed route's seed logic directly (leads + campaigns),
 * then runs the connector seed and reports table counts.
 *
 * Usage: bun scripts/restore-db-after-rebuild.ts
 */
import { POST as seedRoute } from '../src/app/api/seed/route';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();

async function main() {
  console.log('── 1. Seeding leads + campaigns via /api/seed route logic ──');
  const res = await seedRoute();
  const body = await res.json();
  console.log('seed route →', res.status, JSON.stringify(body).slice(0, 300));

  console.log('── 2. (connectors seeded by separate seed-connectors.ts run) ──');

  console.log('── 3. Final counts ──');
  for (const t of ['Lead', 'Campaign', 'ICPProfile', 'Connector', 'WorkforceAgent', 'BillingPlan', 'WorkforceTask', 'AgentTask']) {
    try {
      const n = await (db as unknown as Record<string, { count(): Promise<number> }>)[t].count();
      console.log(`  ${t}: ${n}`);
    } catch {
      console.log(`  ${t}: (table not found)`);
    }
  }
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error('RESTORE FAILED:', e);
    process.exit(1);
  });
