// Test the LLM path (directChatCompletion via Zhipu JWT) with .env loaded
import fs from 'fs';
import path from 'path';

const envPath = path.join(__dirname, '..', '.env');
for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}

async function main() {
  const llm = await import('../src/lib/llm');
  const t0 = Date.now();
  try {
    const result = await llm.callLLMForJSON(
      'You return only valid JSON.',
      'Return this exact JSON object: {"ok": true, "city": "Austin"}',
      { temperature: 0.1 },
    );
    console.log(`callLLMForJSON OK (${Date.now() - t0}ms):`, JSON.stringify(result).slice(0, 200));
  } catch (e) {
    console.log(`callLLMForJSON FAILED (${Date.now() - t0}ms): ${e instanceof Error ? e.message : e}`);
  }
  process.exit(0);
}
main();
