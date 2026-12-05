// Inspect campaigns + leads + schema drift for Task 23
import { PrismaClient } from '@prisma/client';
const db = new PrismaClient();

async function main() {
  const campaigns = await db.campaign.findMany({
    orderBy: { createdAt: 'desc' },
    take: 8,
    select: { id: true, name: true, status: true, createdAt: true, leadsFound: true },
  });
  console.log('=== Recent campaigns ===');
  console.log(JSON.stringify(campaigns, null, 2));

  const leadGroups = await db.lead.groupBy({
    by: ['campaignId'],
    _count: { _all: true },
    orderBy: { campaignId: 'desc' },
    take: 10,
  });
  console.log('=== Lead counts by campaign ===');
  console.log(JSON.stringify(leadGroups, null, 2));

  // Reproduce the exact with-leads query for the newest campaign
  if (campaigns.length > 0) {
    const newest = campaigns[0];
    try {
      const campaign = await db.campaign.findUnique({
        where: { id: newest.id },
        include: { leads: { orderBy: { leadScore: 'desc' } } },
      });
      console.log(`=== with-leads query OK for "${newest.name}" — ${campaign?.leads.length} leads ===`);
      if (campaign && campaign.leads.length > 0) {
        console.log('sample lead:', JSON.stringify({
          companyName: campaign.leads[0].companyName,
          leadScore: campaign.leads[0].leadScore,
          city: campaign.leads[0].city,
          email: campaign.leads[0].email,
        }));
      }
    } catch (e) {
      console.error('=== with-leads query FAILED ===');
      console.error(e instanceof Error ? e.message : e);
    }
  }
  await db.$disconnect();
}
main().catch((e) => { console.error('FATAL', e); process.exit(1); });
