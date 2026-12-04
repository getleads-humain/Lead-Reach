// Test z-ai SDK web_search (with .env loaded) + prototype Bing SERP parsing
import fs from 'fs';
import path from 'path';

// Load .env manually (no side effects on server)
const envPath = path.join(__dirname, '..', '.env');
for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}

async function testBing() {
  const { fetchIPv4 } = await import('../src/lib/network-helpers');
  const t0 = Date.now();
  const url = `https://www.bing.com/search?q=${encodeURIComponent('independent cafes in austin texas')}&count=20&setlang=en`;
  try {
    const res = await fetchIPv4(url, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      timeoutMs: 10_000,
    });
    const html = await res.text();
    console.log(`Bing: HTTP ${res.status}, ${html.length} bytes in ${Date.now() - t0}ms`);

    // Count b_algo result blocks
    const algoMatches = html.match(/<li class="b_algo"/g) || [];
    console.log(`b_algo blocks: ${algoMatches.length}`);

    // Extract first 5 h2 links
    const linkRe = /<h2[^>]*><a[^>]*href="(http[^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
    let m; let i = 0;
    while ((m = linkRe.exec(html)) !== null && i < 6) {
      const title = m[2].replace(/<[^>]+>/g, '').trim();
      console.log(`  [${i + 1}] ${title.slice(0, 60)} => ${m[1].slice(0, 80)}`);
      i++;
    }
  } catch (e) {
    console.log(`Bing FAILED (${Date.now() - t0}ms): ${e instanceof Error ? e.message : e}`);
  }
}

async function testZaiSdk() {
  const t0 = Date.now();
  try {
    const { getSDK } = await import('../src/lib/llm');
    const zai = await getSDK();
    const result = await zai.functions.invoke('web_search', {
      query: 'independent cafes in austin texas',
      num: 10,
    });
    const arr = Array.isArray(result) ? result : [];
    console.log(`z-ai SDK web_search: ${arr.length} results in ${Date.now() - t0}ms`);
    for (const item of arr.slice(0, 5)) {
      const it = item;
      console.log(`  - ${it.name || ''} => ${it.url || ''}`);
    }
  } catch (e) {
    console.log(`z-ai SDK FAILED (${Date.now() - t0}ms): ${e instanceof Error ? e.message : e}`);
  }
}

async function main() {
  await testBing();
  await testZaiSdk();
  process.exit(0);
}
main();
