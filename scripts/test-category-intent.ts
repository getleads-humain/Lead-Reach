// Unit test: category/discovery query classification (intents.ts)
import { classifyIntent } from '../src/lib/prospect-agent/intents';

function assert(cond: boolean, label: string, extra = '') {
  if (!cond) { console.error(`FAIL: ${label} ${extra}`); process.exit(1); }
  console.log(`ok: ${label}${extra ? ' — ' + extra : ''}`);
}

async function main() {
  const cases: Array<{ q: string; wantIntent: string; wantTopic?: string }> = [
    { q: 'Find me marketing automation companies', wantIntent: 'analyze_market', wantTopic: 'marketing automation' },
    { q: 'find me B2B SaaS companies in the marketing automation space', wantIntent: 'analyze_market' },
    { q: 'show me fintech startups in Berlin', wantIntent: 'analyze_market' },
    { q: 'list cybersecurity vendors', wantIntent: 'analyze_market' },
    { q: 'find companies', wantIntent: 'clarify' },
    // must NOT be caught by the new rule:
    { q: 'Find Patrick Collison', wantIntent: 'research_person' },
    { q: 'Find Acme Inc', wantIntent: 'research_company' },
    { q: 'Research Stripe', wantIntent: 'research_company' },
    { q: 'find similar', wantIntent: 'refine_search' },
    { q: 'hello', wantIntent: 'converse' },
  ];

  for (const c of cases) {
    const cl = await classifyIntent(c.q);
    const got = cl.intent;
    const pass = got === c.wantIntent;
    assert(pass, `"${c.q}" → ${c.wantIntent}`, pass
      ? (cl.extractedEntities.industry ? `topic="${cl.extractedEntities.industry}"` : '')
      : `GOT ${got} (${cl.reasoning?.slice(0, 80)})`);
  }
  console.log('ALL PASS');
}

main().catch(e => { console.error(e); process.exit(1); });
