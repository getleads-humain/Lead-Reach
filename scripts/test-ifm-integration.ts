#!/usr/bin/env npx tsx
/**
 * test-ifm-integration.ts — verify the IFM K2-Horizon provider integration
 * end-to-end through the platform's central LLM funnel (src/lib/llm.ts).
 *
 * Checks:
 *   1. IFM key configured + provider health (direct probe)
 *   2. checkLLMHealth() reports the IFM model as the serving provider
 *   3. callLLM() routes a text task via IFM (fast path, no 6.5s Z.AI pacing)
 *   4. callLLMForJSON() returns a parsed object via IFM
 *   5. callLLMStreaming() streams text deltas from IFM
 *   6. Concurrency sanity: 3 parallel callLLM()s all succeed quickly
 *      (impossible on the Z.AI flash tier, which caps at 1 in-flight request)
 */
import 'dotenv/config';
import { isIFMConfigured, getIFMModel, checkIFMHealth } from '../src/lib/ifm';
import {
  callLLM,
  callLLMForJSON,
  callLLMStreaming,
  checkLLMHealth,
} from '../src/lib/llm';

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const DIM = '\x1b[2m';
const RESET = '\x1b[0m';

let passed = 0;
let failed = 0;

function report(name: string, ok: boolean, detail: string) {
  if (ok) {
    passed++;
    console.log(`${GREEN}  PASS${RESET} ${name} ${DIM}— ${detail}${RESET}`);
  } else {
    failed++;
    console.log(`${RED}  FAIL${RESET} ${name} ${DIM}— ${detail}${RESET}`);
  }
}

async function main() {
  console.log(`\nIFM K2-Horizon integration test (${new Date().toISOString()})\n`);

  // 1. Configuration
  console.log('[1] configuration');
  report('IFM_API_KEY present', isIFMConfigured(), `model=${getIFMModel()}`);
  if (!isIFMConfigured()) {
    console.log('\n.env missing IFM_API_KEY — aborting.');
    process.exit(1);
  }

  // 2. Direct provider health
  console.log('\n[2] provider health (direct)');
  const t0 = Date.now();
  const ifmHealth = await checkIFMHealth();
  report(
    'checkIFMHealth',
    ifmHealth.ok,
    `${ifmHealth.model} in ${ifmHealth.latencyMs}ms${ifmHealth.error ? ` err=${ifmHealth.error.slice(0, 80)}` : ''}`,
  );

  // 3. Central health funnel
  console.log('\n[3] central health funnel (checkLLMHealth)');
  const t1 = Date.now();
  const centralHealth = await checkLLMHealth();
  report(
    'checkLLMHealth routes to IFM',
    centralHealth.ok && centralHealth.model.includes('K2-Horizon'),
    `${centralHealth.model} ok=${centralHealth.ok} in ${Date.now() - t1}ms`,
  );

  // 4. callLLM text task
  console.log('\n[4] callLLM text task (should log "Success via IFM K2-Horizon")');
  const t2 = Date.now();
  const text = await callLLM({
    systemPrompt: 'You are a concise assistant. Answer in one sentence.',
    userMessage: 'In one sentence: what does a lead-scoring engine do?',
    temperature: 0.3,
    maxTokens: 2048,
  });
  report(
    'callLLM returns text',
    Boolean(text && text.trim().length > 30),
    `${Date.now() - t2}ms — "${(text || '').slice(0, 90).replace(/\n/g, ' ')}..."`,
  );

  // 5. callLLMForJSON structured task
  console.log('\n[5] callLLMForJSON structured task');
  const t3 = Date.now();
  const json = await callLLMForJSON<{ platform: string; capability: string[]; tier: number }>(
    'You output ONLY valid JSON. No markdown fences, no commentary.',
    'Return JSON with keys: platform (string, name of this platform: "LeadReach"), capability (array of 3 short strings), tier (number 1).',
    { temperature: 0.2 },
  );
  report(
    'callLLMForJSON parses object',
    Boolean(json && json.platform === 'LeadReach' && Array.isArray(json.capability) && json.capability.length === 3),
    `${Date.now() - t3}ms — ${JSON.stringify(json).slice(0, 100)}`,
  );

  // 6. Streaming
  console.log('\n[6] callLLMStreaming');
  const t4 = Date.now();
  let streamedText = '';
  let thinkingDeltas = 0;
  let sawDone = false;
  for await (const ev of callLLMStreaming(
    [
      { role: 'system', content: 'You are a concise assistant.' },
      { role: 'user', content: 'Count from 1 to 5 separated by commas, nothing else.' },
    ],
    { temperature: 0.3, maxTokens: 2048 },
  )) {
    if (ev.type === 'text_delta') streamedText += ev.text || '';
    if (ev.type === 'thinking_delta') thinkingDeltas++;
    if (ev.type === 'done') sawDone = true;
    if (ev.type === 'error') console.log(`    stream error: ${ev.error}`);
  }
  report(
    'callLLMStreaming yields text + done',
    streamedText.includes('1') && sawDone,
    `${Date.now() - t4}ms — text="${streamedText.slice(0, 40).replace(/\n/g, ' ')}" thinkingDeltas=${thinkingDeltas} done=${sawDone}`,
  );

  // 7. Concurrency (impossible on Z.AI flash tier)
  console.log('\n[7] concurrent callLLM x3 (IFM has no concurrency=1 gate)');
  const t5 = Date.now();
  const results = await Promise.all(
    [1, 2, 3].map(i =>
      callLLM({
        systemPrompt: 'Answer with a single word.',
        userMessage: `Reply with the word "parallel${i}" and nothing else.`,
        temperature: 0.2,
        maxTokens: 2048,
      }),
    ),
  );
  const allOk = results.every(r => r && r.trim().length > 0);
  report(
    '3 parallel calls succeed',
    allOk,
    `${Date.now() - t5}ms total — ${results.map(r => `"${(r || '').trim().slice(0, 12)}"`).join(' ')}`,
  );

  console.log(`\n${DIM}provider: ${getIFMModel()} | direct health: ${ifmHealth.latencyMs}ms${RESET}`);
  console.log(`\n${passed} passed, ${failed} failed\n`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(err => {
  console.error('fatal:', err);
  process.exit(1);
});
