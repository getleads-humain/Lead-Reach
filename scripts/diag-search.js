// Diagnose: how long does each search path take, and why?
async function main() {
  const t0 = Date.now();

  // 1. DNS resolution timing for DDG
  const dns = await import('dns');
  const t1 = Date.now();
  try {
    const r = await dns.promises.lookup('html.duckduckgo.com', { family: 4 });
    console.log(`DNS html.duckduckgo.com -> ${r.address} (${Date.now() - t1}ms)`);
  } catch (e) {
    console.log(`DNS html.duckduckgo.com FAILED (${Date.now() - t1}ms): ${e instanceof Error ? e.message : e}`);
  }

  const t2 = Date.now();
  try {
    const r = await dns.promises.lookup('www.bing.com', { family: 4 });
    console.log(`DNS www.bing.com -> ${r.address} (${Date.now() - t2}ms)`);
  } catch (e) {
    console.log(`DNS www.bing.com FAILED (${Date.now() - t2}ms): ${e instanceof Error ? e.message : e}`);
  }

  // 2. directDuckDuckGoSearch timing
  const { directDuckDuckGoSearch } = await import('../src/lib/direct-search');
  const t3 = Date.now();
  const ddg = await directDuckDuckGoSearch('independent cafes in austin texas', 10);
  console.log(`directDuckDuckGoSearch: success=${ddg.success} n=${ddg.data.length} err=${ddg.error || '-'} (${Date.now() - t3}ms)`);

  // 3. discoverBusinesses (z-ai-web-dev-sdk) timing
  const { discoverBusinesses } = await import('../src/lib/agent-reach-bridge');
  const t4 = Date.now();
  try {
    const res = await discoverBusinesses('independent cafes in austin texas', 'Austin, TX', 'Cafes');
    console.log(`discoverBusinesses: success=${res.success} n=${Array.isArray(res.data) ? res.data.length : 0} (${Date.now() - t4}ms)`);
    if (res.success && Array.isArray(res.data) && res.data.length > 0) {
      console.log('sample:', JSON.stringify(res.data[0]).slice(0, 200));
    } else {
      console.log('full result:', JSON.stringify(res).slice(0, 400));
    }
  } catch (e) {
    console.log(`discoverBusinesses THREW (${Date.now() - t4}ms): ${e instanceof Error ? e.message : e}`);
  }
  console.log(`TOTAL: ${Date.now() - t0}ms`);
  process.exit(0);
}
main();
