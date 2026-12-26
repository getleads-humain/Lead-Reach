/**
 * Enumerate tables in the Supabase Postgres (DIRECT_URL / ecosystem.config.js DB).
 * Goal: determine whether the platform ever ran against this Postgres and
 * whether an AtomicMailBackup table (15 sealed apiKeys) exists there.
 */
import { readFileSync } from 'node:fs';
import pg from 'pg';

const env = readFileSync('/home/z/my-project/.env', 'utf8');
const url = env.match(/^DIRECT_URL=(.*)$/m)?.[1]?.trim();

const client = new pg.Client({
  connectionString: url,
  ssl: { rejectUnauthorized: false },
  options: '-c statement_timeout=15000',
});
// Force IPv4 — the sandbox has no IPv6 route to db.*.supabase.co.
const origLookup = pg.defaults.options;
import dns from 'node:dns';
dns.setDefaultResultOrder('ipv4first');
try {
  await client.connect();
} catch (e) {
  console.error('CONNECT_FAIL:', e.code ?? e.message);
  process.exit(2);
}

const res = await client.query(
  `SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name`,
);
const names = res.rows.map((r) => r.table_name);
console.log('public tables:', names.length);
console.log(names.join(' '));
const hit = names.find((n) => /atomic/i.test(n));
console.log('atomic-related tables:', hit ?? '(none)');
await client.end();
