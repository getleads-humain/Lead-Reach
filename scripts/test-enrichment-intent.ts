/**
 * Verify the intent classifier maps campaign enrichment messages to
 * research_url (they used to misclassify as build_icp because the
 * message mentioned "target profile").
 */
import { classifyIntent } from '../src/lib/prospect-agent/intents';

async function main() {
  const cases: Array<{ label: string; msg: string; expect: string }> = [
    {
      label: 'campaign enrichment message (website)',
      msg: 'Research the company at https://www.sativus.com. This is a lead in the campaign "Saffron Bulb Suppliers E2E - High Yield Indoor Vertical Farming" (main keywords: saffron bulb suppliers crocus sativus). While researching, confirm the company is relevant to those keywords. Focus on: industry, employees, contact info (email/phone), CEO, headquarters location, social media profiles, tech stack, and recent news. The company name is "Sativus.com | Premium Saffron Crocus Bulbs – Retail & Wholesale".',
      expect: 'research_url',
    },
    {
      label: 'campaign enrichment message (no website)',
      msg: 'Research the company "Acme Corp". This is a lead in the campaign "Q1 Push" (main keywords: accounting firms). While researching, confirm the company is relevant to those keywords. Focus on: industry, employees, contact info.',
      expect: 'research_company',
    },
    { label: 'bare URL', msg: 'https://example.com', expect: 'research_url' },
    { label: 'explicit ICP request still works', msg: 'Build an ICP for SaaS startups', expect: 'build_icp' },
    { label: 'plain research request', msg: 'Research Stripe', expect: 'research_company' },
  ];

  let failed = 0;
  for (const c of cases) {
    const cls = await classifyIntent(c.msg, undefined);
    const ok = cls.intent === c.expect;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${c.label}: intent=${cls.intent} (expected ${c.expect}) confidence=${cls.confidence}`);
    if (!ok) failed++;
  }
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => { console.error('FATAL', e); process.exit(1); });
