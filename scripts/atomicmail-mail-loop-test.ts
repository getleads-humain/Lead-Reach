/**
 * End-to-end mail loop test: send from one agent's dedicated inbox to
 * another's, read it in the recipient's inbox, and mark it seen.
 * Verifies the full chain: PoW login → capability → JMAP send → JMAP read.
 */
import { getClient } from '../src/lib/atomicmail/client';

async function run(): Promise<void> {
  const sender = await getClient('prometheus-ceo');
  console.log(`sender inbox : ${sender.inbox}`);

  const recipient = await getClient('kronos-orchestrator');
  console.log(`recipient    : ${recipient.fullInboxAddress()}`);

  const stamp = new Date().toISOString();
  const subject = `Lead-Reach agent mail loop test ${stamp}`;
  const body =
    'Hello KRONOS — this is a cross-agent deliverability test from the ' +
    'Lead-Reach Atomic Mail integration. If you can read this, dedicated ' +
    'per-agent inboxes work end to end.\n';

  console.log('sending …');
  const sent = await sender.sendEmail({
    to: [{ email: recipient.fullInboxAddress() }],
    subject,
    textBody: body,
  });
  console.log(`sent: emailId=${sent.emailId.slice(0, 14)}… submissionId=${sent.submissionId.slice(0, 14)}…`);

  // Poll the recipient inbox briefly (delivery is usually seconds).
  let found = false;
  for (let attempt = 1; attempt <= 6 && !found; attempt++) {
    await new Promise((r) => setTimeout(r, 5000));
    const messages = await recipient.readInbox(10);
    console.log(`attempt ${attempt}: inbox has ${messages.length} message(s)`);
    const hit = messages.find((m) => m.subject === subject);
    if (hit) {
      found = true;
      console.log(`RECEIVED: "${hit.subject}" from ${hit.from?.[0]?.email ?? 'unknown'} at ${hit.receivedAt}`);
      const full = await recipient.getMessage(hit.id);
      console.log(`full text: ${(full?.textBody ?? '').trim().slice(0, 80)}…`);
      const marked = await recipient.markSeen([hit.id]);
      console.log(`marked seen: ${marked}`);
    }
  }
  if (!found) {
    console.error('TEST FAILED: message not delivered within polling window.');
    process.exit(1);
  }
  console.log('\nEND-TO-END MAIL LOOP: PASS');
}

void run().catch((err) => {
  console.error('TEST FAILED:', err instanceof Error ? err.message : err);
  process.exit(1);
});
