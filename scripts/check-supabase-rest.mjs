/**
 * Query Supabase PostgREST (HTTPS 443, service role) to check whether the
 * AtomicMailBackup table exists in the Supabase Postgres and how many rows.
 */
import { readFileSync } from 'node:fs';

const env = readFileSync('/home/z/my-project/.env', 'utf8');
const url = env.match(/^NEXT_PUBLIC_SUPABASE_URL=(.*)$/m)?.[1]?.trim();
const key = env.match(/^SUPABASE_SERVICE_ROLE_KEY=(.*)$/m)?.[1]?.trim();

async function probe(path) {
  const res = await fetch(`${url}/rest/v1/${path}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  const body = await res.text();
  return { status: res.status, body: body.slice(0, 300) };
}

for (const p of [
  'AtomicMailBackup?select=slug,email,provisionedAt&order=slug.asc&limit=20',
  'AgentMailboxState?select=slug,email&limit=3',
  'WorkforceAgent?select=id&limit=1',
]) {
  const r = await probe(p);
  console.log(`\n=== ${p.split('?')[0]} → HTTP ${r.status}`);
  console.log(r.body);
}
