/**
 * Live test of searchWeb (z-ai SDK gateway → DuckDuckGo fallback)
 * for campaign keyword queries. Verifies result relevance baseline.
 */
import { searchWeb } from '../src/lib/direct-search';

const QUERIES = [
  'Saffron Bulb Suppliers',
  'Tech Startups in Singapore',
];

async function main() {
  for (const q of QUERIES) {
    const t0 = Date.now();
    const res = await searchWeb(q, 10);
    console.log(`\n=== QUERY: "${q}" | engine=${res.engine} | ${Date.now() - t0}ms | ${res.data.length} results ===`);
    if (!res.success) console.log('ERROR:', res.error);
    for (const r of res.data.slice(0, 8)) {
      console.log(`  - ${r.title.slice(0, 70)} | ${r.url.slice(0, 60)}`);
    }
  }
}

main().catch((e) => { console.error('FATAL', e); process.exit(1); });
