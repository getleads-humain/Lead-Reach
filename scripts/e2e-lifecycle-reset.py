#!/usr/bin/env python3
"""Reset the lifecycle test state so e2e-lifecycle.py can run from scratch."""
import json
import subprocess

RESET = """
const {PrismaClient} = require('@prisma/client');
const p = new PrismaClient();
(async () => {
  const leadId = 'cmxb5sfo500raoozv67xm58nd';
  // 1. Remove test outreach (frequency-cap state)
  await p.outreach.deleteMany({ where: { leadId } });
  // 2. Cascade-delete the lifecycle graph for the Deloitte account
  const accounts = await p.account.findMany({ where: { OR: [{ name: { contains: 'Deloitte' } }, { name: { contains: 'Scratch Erasure' } }] } });
  for (const a of accounts) await p.account.delete({ where: { id: a.id } });
  // 3. Leftover governance records from the prior run
  await p.approvalRequest.deleteMany({});
  await p.decisionLedgerEntry.deleteMany({});
  await p.suppressionEntry.deleteMany({});
  await p.consentRecord.deleteMany({});
  await p.supportCase.deleteMany({});
  await p.productEvent.deleteMany({});
  await p.outcome.deleteMany({});
  await p.customerHealthSnapshot.deleteMany({});
  await p.lifecycleEvent.deleteMany({});
  // 4. Reset the lead to its pre-test stage (contacted) & unlink
  await p.lead.update({ where: { id: leadId }, data: { stage: 'contacted', accountId: null } });
  // 5. Fix campaign counters: lead was 'contacted' before; advancing to
  // negotiating decremented leadsContacted — restore it
  const lead = await p.lead.findUnique({ where: { id: leadId }, select: { campaignId: true } });
  const camp = await p.campaign.findUnique({ where: { id: lead.campaignId }, select: { leadsContacted: true, leadsResponded: true } });
  await p.campaign.update({ where: { id: lead.campaignId }, data: { leadsContacted: { increment: 1 } } });
  console.log(JSON.stringify({ ok: true, campaign: camp }));
  await p.$disconnect();
})().catch(e => { console.error('ERR:' + e.message); process.exit(1); });
"""
out = subprocess.run(["node", "-e", RESET], capture_output=True, text=True, cwd="/home/z/my-project")
print(out.stdout.strip() or out.stderr[:400])
