// Reproduce the production server's z-ai SDK init path:
// env = boot process env + .env file, then ZAI.create() + functions.invoke
process.env.NODE_ENV = 'production';
import fs from 'node:fs';
const envPath = '/home/z/my-project/.env';
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i > 0) process.env[t.slice(0, i).trim()] = t.slice(i + 1).trim();
  }
}
console.log('HOME=', process.env.HOME, 'cwd=', process.cwd());
const ZAI = (await import('z-ai-web-dev-sdk')).default;
try {
  const zai = await ZAI.create();
  console.log('[test] ZAI.create() OK');
  const r = await zai.functions.invoke('web_search', { query: 'test', num: 2 });
  console.log('[test] invoke OK:', JSON.stringify(r).slice(0, 120));
} catch (e) {
  console.log('[test] FAILED:', e && e.message);
}
