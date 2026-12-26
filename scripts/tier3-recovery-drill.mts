/**
 * Tier-3 recovery drill — simulates the worst-case sandbox rebuild:
 *   1. Wipe the local credential store for one agent (tier 1)
 *   2. Delete its AtomicMailBackup row (tier 2)
 *   3. loadCredentials() must transparently restore from Supabase Storage
 *      (tier 3), self-heal tier 2, and re-materialize the local file.
 * The restored apiKey must match the pre-wipe key byte-for-byte.
 */
import { readFileSync, rmSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';

const SLUG = 'qa-tester';
const credsPath = `/home/z/my-project/.atomicmail-agents/${SLUG}/credentials.json`;
const before = JSON.parse(readFileSync(credsPath, 'utf8'));

const url = readFileSync('/home/z/my-project/.env', 'utf8').match(/^DATABASE_URL=(.*)$/m)[1].trim();
const db = new PrismaClient({ datasources: { db: { url } } });

// 1+2. Simulate the rebuild: remove local file + DB row.
rmSync(`/home/z/my-project/.atomicmail-agents/${SLUG}`, { recursive: true, force: true });
const del = await db.atomicMailBackup.deleteMany({ where: { slug: SLUG } });
console.log(`wiped tier-1 dir + tier-2 rows (${del.count} row deleted) for '${SLUG}'`);

// 3. Run the real ladder.
const { loadCredentials } = await import('../src/lib/atomicmail/client.ts');
const restored = await loadCredentials(SLUG);

const match = restored?.apiKey === before.apiKey;
console.log('restored apiKey matches pre-wipe key:', match);
const row = await db.atomicMailBackup.findUnique({ where: { slug: SLUG } });
console.log('tier-2 self-healed:', row !== null);
let fileBack = false;
try {
  fileBack = JSON.parse(readFileSync(credsPath, 'utf8')).apiKey === before.apiKey;
} catch {}
console.log('tier-1 local file re-materialised:', fileBack);
await db.$disconnect();
if (!match || !row || !fileBack) process.exit(1);
console.log('TIER-3 RECOVERY DRILL: PASS');
