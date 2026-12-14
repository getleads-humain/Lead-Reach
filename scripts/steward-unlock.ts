#!/usr/bin/env npx tsx
/**
 * steward-unlock.ts — clear a stale `running` flag left behind when a steward
 * process was killed mid-run (the engine self-clears after 30 min; this does
 * it immediately once the dead process is confirmed gone).
 */
import 'dotenv/config';
import { db } from '../src/lib/db';

async function main() {
  const row = await db.agentConfig.findUnique({
    where: { agentName_key: { agentName: 'knowledge-steward', key: 'steward.state' } },
  });
  if (!row) {
    console.log('no steward state row — nothing to unlock');
    return;
  }
  const s = JSON.parse(row.value) as Record<string, unknown>;
  console.log('before:', { running: s.running, runningSince: s.runningSince, totalRuns: s.totalRuns });
  if (s.running) {
    s.running = false;
    s.runningSince = null;
    await db.agentConfig.update({
      where: { agentName_key: { agentName: 'knowledge-steward', key: 'steward.state' } },
      data: { value: JSON.stringify(s) },
    });
    console.log('unlocked: stale running flag cleared');
  } else {
    console.log('flag already clear');
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('unlock failed:', err);
    process.exit(1);
  });
