/**
 * Quick sanity check: our native PoW port must reproduce the upstream fixture
 * vectors exactly (vendor/atomic-mail-agentic/shared/fixtures/pow_vectors.json).
 */
import { readFileSync } from 'node:fs';

import { solvePow } from '../src/lib/atomicmail/pow';
import { decodeJwtPayload, isJwtExpired } from '../src/lib/atomicmail/jwt';

const fixture = JSON.parse(
  readFileSync('/tmp/pow_vectors.json', 'utf-8'),
) as {
  vectors: Array<{ challenge: string; difficulty: number; salt: string; nonce: string; powHex: string }>;
};

let pass = 0;
let fail = 0;

async function run(): Promise<void> {
  for (const v of fixture.vectors) {
  const t0 = Date.now();
    const solved = await solvePow(v.challenge, v.difficulty, v.salt);
  const ok = solved.nonce === v.nonce && solved.powHex === v.powHex;
  if (ok) {
    pass++;
  } else {
    fail++;
    console.error(
      `FAIL ${v.challenge}: expected nonce=${v.nonce} got ${solved.nonce}; expected pow=${v.powHex.slice(0, 16)}… got ${solved.powHex.slice(0, 16)}…`,
    );
  }
  console.log(
      `  ${ok ? 'PASS' : 'FAIL'} ${v.challenge} (difficulty ${v.difficulty}, ${(Date.now() - t0) / 1000}s)`,
    );
  }

  // JWT decode sanity: upstream challenge from live service
  const sampleJwt =
    'eyJhbGciOiJFZERTQSIsImtpZCI6InYyIn0.eyJpc3MiOiJhdXRoLXNlcnZpY2UiLCJzdWIiOiJjaGFsbGVuZ2UiLCJhdWQiOiJhdXRoLXNlcnZpY2UiLCJkaWZmaWN1bHR5IjoxMH0.x';
  const payload = decodeJwtPayload<{ sub?: string; difficulty?: number }>(sampleJwt);
  const jwtOk = payload.sub === 'challenge' && payload.difficulty === 10;
  console.log(`JWT decode: ${jwtOk ? 'PASS' : 'FAIL'} (sub=${payload.sub}, difficulty=${payload.difficulty})`);
  console.log(`JWT expiry on expired sample: ${isJwtExpired(sampleJwt, 0) ? 'PASS (treated expired)' : 'FAIL'}`);
  console.log(`\n${pass}/${fixture.vectors.length} PoW vectors passed${fail ? `, ${fail} FAILED` : ''}`);
  process.exit(fail === 0 && jwtOk ? 0 : 1);
}

void run();
