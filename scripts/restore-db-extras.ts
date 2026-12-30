/**
 * Restore remaining demo data after sandbox rebuild: billing plans + 3 example ICPs.
 * Usage: bun scripts/restore-db-extras.ts
 */
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();

async function main() {
  // 1. Billing plans
  const { seedBillingPlans } = await import('../src/lib/billing/engine');
  const billing = await seedBillingPlans();
  console.log('billing plans:', JSON.stringify(billing));

  // 2. Example ICP profiles matched to the seeded lead pool
  const existing = await db.iCPProfile.count();
  if (existing === 0) {
    await db.iCPProfile.createMany({
      data: [
        {
          name: 'Enterprise Accounting Firms — UAE',
          description: 'Big Four and mid-tier accounting firms in Dubai/UAE for enterprise software partnerships. Derived from the Dubai accounting campaign lead pool.',
          industries: JSON.stringify(['Accounting']),
          companySizes: JSON.stringify(['201-500', '501-1000', '1001-5000', '5000+']),
          locations: JSON.stringify(['Dubai', 'UAE']),
          revenueRange: '$10M+',
          requiredTech: JSON.stringify(['CRM', 'Cloud']),
          buyingSignals: JSON.stringify(['hiring sprees', 'tech stack modernization', 'new office launches']),
          criteria: JSON.stringify({ status: 'active', confidence: 88 }),
        },
        {
          name: 'High-Growth Tech Startups — Singapore',
          description: 'Series A–C technology startups in Singapore (super apps, fintech, SaaS) with established sales orgs. Derived from the Singapore tech campaign lead pool.',
          industries: JSON.stringify(['Technology']),
          companySizes: JSON.stringify(['201-500', '501-1000', '1001-5000']),
          locations: JSON.stringify(['Singapore']),
          revenueRange: '$5M+',
          requiredTech: JSON.stringify(['SaaS', 'API']),
          buyingSignals: JSON.stringify(['funding announcements', 'sales team expansion', 'regional expansion']),
          criteria: JSON.stringify({ status: 'active', confidence: 84 }),
        },
        {
          name: 'Marketing Agencies — London',
          description: 'Full-service and creative marketing agencies in London with new-business teams that buy outbound tooling. Derived from the London marketing campaign lead pool.',
          industries: JSON.stringify(['Marketing']),
          companySizes: JSON.stringify(['51-200', '201-500', '501-1000']),
          locations: JSON.stringify(['London', 'UK']),
          revenueRange: '$10M+',
          requiredTech: JSON.stringify(['CRM', 'Marketing Automation']),
          buyingSignals: JSON.stringify(['new business director hires', 'agency growth announcements']),
          criteria: JSON.stringify({ status: 'active', confidence: 80 }),
        },
      ],
    });
    console.log('ICP profiles: created 3');
  } else {
    console.log('ICP profiles already present:', existing);
  }

  // 3. Final counts
  for (const t of ['Lead', 'Campaign', 'ICPProfile', 'Connector', 'WorkforceAgent', 'BillingPlan', 'Outreach', 'AgentTask']) {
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
    console.error('RESTORE-EXTRAS FAILED:', e);
    process.exit(1);
  });
