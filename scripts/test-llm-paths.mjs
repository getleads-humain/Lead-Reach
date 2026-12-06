// Test all LLM paths: platform SDK gateway, internal-api.z.ai direct, public endpoints
import fs from 'fs';

const cfg = JSON.parse(fs.readFileSync('/etc/.z-ai-config', 'utf8'));
console.log('gateway baseUrl:', cfg.baseUrl);

// 1. Internal gateway direct with X-Token header
async function testGateway() {
  try {
    const r = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Token': cfg.token,
      },
      body: JSON.stringify({
        model: 'glm-4.7-flash',
        messages: [{ role: 'user', content: 'say OK' }],
        max_tokens: 20,
      }),
    });
    const t = await r.text();
    console.log('[gateway X-Token]', r.status, t.slice(0, 200));
  } catch (e) {
    console.log('[gateway X-Token] ERR', e.message);
  }
  // Also try Authorization Bearer
  try {
    const r = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${cfg.token}`,
      },
      body: JSON.stringify({
        model: 'glm-4.7-flash',
        messages: [{ role: 'user', content: 'say OK' }],
        max_tokens: 20,
      }),
    });
    const t = await r.text();
    console.log('[gateway Bearer]', r.status, t.slice(0, 200));
  } catch (e) {
    console.log('[gateway Bearer] ERR', e.message);
  }
}

// 2. Platform SDK (what the app uses)
async function testSDK() {
  try {
    const { default: ZAI } = await import('z-ai-web-dev-sdk');
    const zai = await ZAI.create();
    const completion = await zai.chat.completions.create({
      model: 'glm-4.7-flash',
      messages: [{ role: 'user', content: 'say OK' }],
      max_tokens: 20,
    });
    console.log('[SDK chat]', JSON.stringify(completion).slice(0, 200));
  } catch (e) {
    console.log('[SDK chat] ERR', e.message?.slice(0, 200));
  }
  try {
    const { default: ZAI } = await import('z-ai-web-dev-sdk');
    const zai = await ZAI.create();
    const res = await zai.functions.invoke('web_search', {
      search_query: 'Deloitte Middle East CEO',
      num: 3,
    });
    console.log('[SDK web_search]', JSON.stringify(res).slice(0, 300));
  } catch (e) {
    console.log('[SDK web_search] ERR', e.message?.slice(0, 200));
  }
}

await testGateway();
await testSDK();
