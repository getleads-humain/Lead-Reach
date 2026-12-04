// Test ZAI.create() (config-file gateway) for BOTH web_search and chat completions
async function main() {
  const ZAI = (await import('z-ai-web-dev-sdk')).default;
  const zai = await ZAI.create();
  console.log('[config] baseUrl =', String(zai.config?.baseUrl || '').slice(0, 40) + '…');

  // 1. web_search
  const t0 = Date.now();
  try {
    const r = await zai.functions.invoke('web_search', { query: 'specialty coffee roasters portland oregon', num: 8 });
    const arr = Array.isArray(r) ? r : [];
    console.log(`web_search OK (${Date.now() - t0}ms): ${arr.length} results`);
    for (const it of arr.slice(0, 4)) console.log('  -', (it.name || '').slice(0, 50), '=>', (it.url || '').slice(0, 60));
  } catch (e) {
    console.log(`web_search FAILED (${Date.now() - t0}ms): ${e instanceof Error ? e.message.slice(0, 150) : e}`);
  }

  // 2. chat completions
  const t1 = Date.now();
  try {
    const r = await zai.chat.completions.create({
      messages: [
        { role: 'user', content: 'Reply with exactly: {"ok": true}' },
      ],
      temperature: 0.1,
      thinking: { type: 'disabled' },
    });
    console.log(`chat OK (${Date.now() - t1}ms):`, JSON.stringify(r).slice(0, 300));
  } catch (e) {
    console.log(`chat FAILED (${Date.now() - t1}ms): ${e instanceof Error ? e.message.slice(0, 150) : e}`);
  }
  process.exit(0);
}
main();
