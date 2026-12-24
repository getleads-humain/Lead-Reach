/**
 * API-route smoke harness: invokes the /api/atomicmail/* route handlers
 * directly (NextRequest is constructible under Node 24's native fetch
 * globals), verifying the full request→response path without needing a
 * server rebuild.
 *
 * Requires ATOMICMAIL_API_SECRET to be loadable from .env (the harness loads
 * it manually since Next's env loading doesn't run here).
 */
import { readFileSync } from 'node:fs';
import { NextRequest } from 'next/server';

// Load env like the server would (.env key=value lines).
for (const line of readFileSync('/home/z/my-project/.env', 'utf-8').split('\n')) {
  const m = /^([A-Z_][A-Z0-9_]+)=(.*)$/.exec(line.trim());
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}

const secret = process.env.ATOMICMAIL_API_SECRET;
if (!secret) throw new Error('ATOMICMAIL_API_SECRET missing from .env');

let pass = 0;
let fail = 0;

async function main(): Promise<void> {
  const { GET: getStatus } = await import('../src/app/api/atomicmail/status/route');
  const { POST: postSend } = await import('../src/app/api/atomicmail/send/route');
  const { GET: getInbox } = await import('../src/app/api/atomicmail/inbox/route');
  const { POST: postProvision } = await import('../src/app/api/atomicmail/provision/route');

  function check(name: string, ok: boolean, detail: string): void {
  if (ok) {
    pass++;
  } else {
    fail++;
  }
  console.log(`  ${ok ? 'PASS' : 'FAIL'} ${name} — ${detail}`);
}

// 1. status (no auth needed)
{
  const res = await getStatus();
  const body = (await res.json()) as {
    provisioned: number;
    total: number;
    independentRateLimits: boolean;
  };
  check(
    'GET status',
    res.status === 200 && body.provisioned === 15 && body.total === 15 && body.independentRateLimits,
    `HTTP ${res.status}, provisioned ${body.provisioned}/${body.total}, independentRateLimits=${body.independentRateLimits}`,
  );
}

// 2. send without secret → 401
{
  const req = new NextRequest('http://localhost/api/atomicmail/send', {
    method: 'POST',
    body: JSON.stringify({ slug: 'cfo-ledger', to: 'leadreach-qa@atomicmail.ai', subject: 'x', text: 'x' }),
    headers: { 'content-type': 'application/json' },
  });
  const res = await postSend(req);
  check('POST send unauthenticated', res.status === 401, `HTTP ${res.status} (expected 401)`);
}

// 3. send with secret → real JMAP delivery cfo-ledger → qa-tester
{
  const stamp = new Date().toISOString();
  const subject = `API route smoke ${stamp}`;
  const req = new NextRequest('http://localhost/api/atomicmail/send', {
    method: 'POST',
    body: JSON.stringify({
      slug: 'cfo-ledger',
      to: 'leadreach-qa@atomicmail.ai',
      subject,
      text: 'Smoke test through the /api/atomicmail/send route handler.',
    }),
    headers: { 'content-type': 'application/json', authorization: `Bearer ${secret}` },
  });
  const res = await postSend(req);
  const body = (await res.json()) as { sent?: boolean; from?: string; error?: string };
  check(
    'POST send (cfo-ledger → qa-tester)',
    res.status === 200 && body.sent === true && body.from === 'leadreach-cfo@atomicmail.ai',
    `HTTP ${res.status}, from=${body.from ?? body.error}`,
  );
}

// 4. inbox read with secret → message visible
{
  const req = new NextRequest('http://localhost/api/atomicmail/inbox?slug=qa-tester&limit=5', {
    headers: { authorization: `Bearer ${secret}` },
  });
  const res = await getInbox(req);
  const body = (await res.json()) as {
    inbox?: string;
    count?: number;
    messages?: Array<{ subject?: string }>;
  };
  const found = (body.messages ?? []).some((m) => (m.subject ?? '').startsWith('API route smoke'));
  check(
    'GET inbox (qa-tester)',
    res.status === 200 && body.inbox === 'leadreach-qa@atomicmail.ai' && found,
    `HTTP ${res.status}, inbox=${body.inbox}, count=${body.count}, smoke message found=${found}`,
  );
}

// 5. provision idempotent for one agent
{
  const req = new NextRequest('http://localhost/api/atomicmail/provision', {
    method: 'POST',
    body: JSON.stringify({ slug: 'media-buyer' }),
    headers: { 'content-type': 'application/json', authorization: `Bearer ${secret}` },
  });
  const res = await postProvision(req);
  const body = (await res.json()) as { results?: Array<{ status?: string }>; failed?: number };
  const status = body.results?.[0]?.status;
  check(
    'POST provision (media-buyer, idempotent)',
    res.status === 200 && (status === 'already-provisioned' || status === 'provisioned') && body.failed === 0,
    `HTTP ${res.status}, status=${status}`,
  );
}

// 6. inbox without secret → 401
{
  const req = new NextRequest('http://localhost/api/atomicmail/inbox?slug=qa-tester');
  const res = await getInbox(req);
  check('GET inbox unauthenticated', res.status === 401, `HTTP ${res.status} (expected 401)`);
}

  console.log(`\n${pass}/6 checks passed${fail ? `, ${fail} FAILED` : ''}`);
  process.exit(fail === 0 ? 0 : 1);
}

void main().catch((e) => {
  console.error('SMOKE HARNESS ERROR:', e);
  process.exit(1);
});
