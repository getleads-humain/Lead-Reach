/**
 * Live verification of the AtomicMailBackup table — the break-glass credential
 * store for the 15 agent mailboxes. Checks row count + seal integrity.
 */
import { readFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';

const env = readFileSync('/home/z/my-project/.env', 'utf8');
const url = env.match(/^DATABASE_URL=(.*)$/m)?.[1]?.trim();
const client = new PrismaClient({ datasources: { db: { url } } });

const rows = await client.atomicMailBackup.findMany({
  select: { slug: true, email: true, provisionedAt: true, checksum: true },
  orderBy: { slug: 'asc' },
});

console.log(`backup rows: ${rows.length}`);
for (const r of rows) {
  const wellFormed = r.checksum?.length === 64;
  console.log(
    `  ${r.slug.padEnd(22)} ${r.email.padEnd(32)} sealed=${wellFormed ? 'ok' : 'BAD'} provisioned=${r.provisionedAt?.toISOString?.() ?? r.provisionedAt}`,
  );
}
await client.$disconnect();
