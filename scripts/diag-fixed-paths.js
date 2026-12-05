// Sanity test: new searchWeb() + callLLM SDK-gateway path (with .env loaded)
import fs from 'fs';
import path from 'path';

const envPath = path.join(__dirname, '..', '.env');
for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}

async function main() {
  // 1. searchWeb (SDK engine)
  const { searchWeb } = await import('../src/lib/direct-search');
  let t0 = Date.now();
  const r1 = await searchWeb('independent cafes in austin texas', 10);
  console.log(`searchWeb#1: engine=${r1.engine} n=${r1.data.length} (${Date.now() - t0}ms)`);
  for (const x of r1.data.slice(0, 3)) console.log('  -', x.title.slice(0, 50), '=>', x.url.slice(0, 60));

  // 2. searchWeb again (DDG should be marked unhealthy → fast)
  t0 = Date.now();
  const r2 = await searchWeb('top accounting firms dubai', 10);
  console.log(`searchWeb#2: engine=${r2.engine} n=${r2.data.length} (${Date.now() - t0}ms)`);

  // 3. callLLM through SDK gateway
  const { callLLM } = await import('../src/lib/llm');
  t0 = Date.now();
  const out = await callLLM({
    systemPrompt: 'You are a terse assistant.',
    userMessage: 'Reply with exactly: PIPELINE OK',
    temperature: 0.1,
    maxTokens: 100,
  });
  console.log(`callLLM: "${(out || 'NULL').slice(0, 50)}" (${Date.now() - t0}ms)`);
  process.exit(0);
}
main();
