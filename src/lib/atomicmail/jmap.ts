/**
 * Atomic Mail — JMAP client (RFC 8620/8621)
 * ==========================================
 * Port of the request shapes in `vendor/atomic-mail-agentic/docs/jmap.md` and
 * `ts/src/lib/agent/jmap/`.
 *
 * Capabilities (all per-account, per the vendored docs/limits.md):
 *   - session discovery (GET /.well-known/jmap → accountId, apiUrl, blob URLs)
 *   - sendEmail  (Email/set + EmailSubmission/set, sender copy filed in Sent)
 *   - listInbox  (Mailbox/query role:inbox → Email/query newest → Email/get)
 *   - searchMessages (Email/query with body/header text filter)
 *   - getMessage (Email/get full bodyValues)
 *   - markSeen   (Email/set keywords $seen)
 *
 * JMAP responses may carry a non-standard top-level `_next` hints array —
 * harmless extra keys that we ignore when reading methodResponses.
 */

import {
  JMAP_CORE_URN,
  JMAP_MAIL_URN,
  JMAP_SUBMISSION_URN,
} from './constants';

export interface JmapSessionInfo {
  raw: Record<string, unknown>;
  accountId: string;
  postUrl: string;
  uploadUrl: string;
  downloadUrl: string;
}

export interface EmailAddress {
  email: string;
  name?: string;
}

export interface SendEmailParams {
  accountId: string;
  from: EmailAddress;
  to: EmailAddress[];
  cc?: EmailAddress[];
  bcc?: EmailAddress[];
  subject: string;
  textBody: string;
  htmlBody?: string;
  replyToEmail?: string;
  inReplyToMessageId?: string;
}

export interface SendEmailResult {
  emailId: string;
  submissionId: string;
  sentAt: string;
}

export interface InboxMessageSummary {
  id: string;
  blobId?: string;
  subject?: string;
  from?: EmailAddress[];
  to?: EmailAddress[];
  receivedAt?: string;
  preview?: string;
  seen: boolean;
  hasAttachment: boolean;
  threadId?: string;
}

export interface FullMessage extends InboxMessageSummary {
  textBody?: string;
  htmlBody?: string;
  messageId?: string;
}

function jmapAddresses(addrs: EmailAddress[]): { email: string; name?: string }[] {
  return addrs.map((a) => (a.name ? { email: a.email, name: a.name } : { email: a.email }));
}

/** GET /.well-known/jmap — RFC 8620 session discovery. */
export async function fetchJmapSession(apiUrl: string, capabilityJwt: string): Promise<JmapSessionInfo> {
  const res = await fetch(`${apiUrl.replace(/\/+$/, '')}/.well-known/jmap`, {
    headers: { Authorization: `Bearer ${capabilityJwt}` },
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`JMAP session fetch failed (HTTP ${res.status}): ${text}`);
  }
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error('JMAP session response is not valid JSON.');
  }
  const primary = raw['primaryAccounts'] as Record<string, string> | undefined;
  const accountId = primary?.[JMAP_MAIL_URN];
  if (typeof accountId !== 'string' || accountId.length === 0) {
    throw new Error(`JMAP session missing primaryAccounts['${JMAP_MAIL_URN}'].`);
  }
  const postUrl = typeof raw['apiUrl'] === 'string' ? (raw['apiUrl'] as string) : `${apiUrl.replace(/\/+$/, '')}/jmap`;
  const uploadUrl = typeof raw['uploadUrl'] === 'string' ? (raw['uploadUrl'] as string) : '';
  const downloadUrl = typeof raw['downloadUrl'] === 'string' ? (raw['downloadUrl'] as string) : '';
  return { raw, accountId, postUrl, uploadUrl, downloadUrl };
}

/** POST a JMAP envelope (using + methodCalls) and return methodResponses. */
export async function jmapRequest(
  postUrl: string,
  capabilityJwt: string,
  using: string[],
  methodCalls: unknown[],
): Promise<unknown[][]> {
  const res = await fetch(postUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${capabilityJwt}`,
    },
    body: JSON.stringify({ using, methodCalls }),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`JMAP request failed (HTTP ${res.status}): ${text}`);
  }
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error('JMAP response is not valid JSON.');
  }
  const responses = body['methodResponses'];
  if (!Array.isArray(responses)) {
    throw new Error('JMAP response missing methodResponses array.');
  }
  // Surface the first JMAP method-level error (["error", {...}, "c0"]).
  for (const entry of responses as unknown[][]) {
    if (entry[0] === 'error') {
      const detail = entry[1] as Record<string, unknown>;
      throw new Error(
        `JMAP method error: ${JSON.stringify(detail).slice(0, 400)}`,
      );
    }
  }
  return responses as unknown[][];
}

function findMethodResponse(responses: unknown[][], name: string): unknown[] | undefined {
  return responses.find((r) => Array.isArray(r) && r[0] === name);
}

/**
 * Send an email — minimal RFC 8621 flow: create the message in the Sent
 * mailbox (or Inbox when the account has no Sent mailbox), then submit.
 */
export async function sendJmapEmail(
  postUrl: string,
  capabilityJwt: string,
  params: SendEmailParams,
): Promise<SendEmailResult> {
  // 1. Resolve the Sent mailbox id (fall back to Inbox).
  const mailboxResponses = await jmapRequest(postUrl, capabilityJwt, [JMAP_CORE_URN, JMAP_MAIL_URN], [
    ['Mailbox/query', { accountId: params.accountId, filter: { role: 'sent' }, limit: 1 }, 'm0'],
    ['Mailbox/query', { accountId: params.accountId, filter: { role: 'inbox' }, limit: 1 }, 'm1'],
  ]);
  const sentQuery = findMethodResponse(mailboxResponses, 'Mailbox/query')?.[1] as
    | { ids?: string[] }
    | undefined;
  const inboxQuery = findMethodResponse(mailboxResponses, 'Mailbox/query')?.[1] as
    | { ids?: string[] }
    | undefined;
  // find() above returns the FIRST Mailbox/query (m0 = sent); re-scan for the second.
  const mailboxEntries = mailboxResponses.filter((r) => r[0] === 'Mailbox/query');
  const sentIds = (mailboxEntries[0]?.[1] as { ids?: string[] } | undefined)?.ids ?? [];
  const inboxIds = (mailboxEntries[1]?.[1] as { ids?: string[] } | undefined)?.ids ?? [];
  void sentQuery;
  void inboxQuery;
  const mailboxId = sentIds[0] ?? inboxIds[0];
  if (!mailboxId) {
    throw new Error('No Sent or Inbox mailbox found on the account.');
  }

  // 2. Create the Email (draft) + submit it in one batch.
  const recipients = [
    ...jmapAddresses(params.to),
    ...(params.cc ?? []).map((a) => ({ ...a, cc: true })),
    ...(params.bcc ?? []).map((a) => ({ ...a, bcc: true })),
  ];
  const envelope: Record<string, unknown> = {
    mailFrom: { email: params.from.email },
    rcptTo: jmapAddresses(params.to)
      .concat(params.cc ?? [])
      .concat(params.bcc ?? [])
      .map((a) => ({ email: a.email })),
  };

  const emailCreate: Record<string, unknown> = {
    mailboxIds: { [mailboxId]: true },
    from: jmapAddresses([params.from]),
    to: jmapAddresses(params.to),
    ...(params.cc ? { cc: jmapAddresses(params.cc) } : {}),
    ...(params.bcc ? { bcc: jmapAddresses(params.bcc) } : {}),
    ...(params.replyToEmail ? { replyTo: [{ email: params.replyToEmail }] } : {}),
    subject: params.subject,
    bodyValues: { b: { value: params.textBody } },
    textBody: [{ partId: 'b', type: 'text/plain' }],
    keywords: { $draft: true, $seen: true },
    ...(params.inReplyToMessageId
      ? { inReplyTo: [params.inReplyToMessageId] }
      : {}),
  };
  if (params.htmlBody) {
    emailCreate['bodyValues'] = { b: { value: params.textBody }, h: { value: params.htmlBody } };
    emailCreate['htmlBody'] = [{ partId: 'h', type: 'text/html' }];
  }

  const responses = await jmapRequest(
    postUrl,
    capabilityJwt,
    [JMAP_CORE_URN, JMAP_MAIL_URN, JMAP_SUBMISSION_URN],
    [
      [
        'Email/set',
        {
          accountId: params.accountId,
          create: { d1: emailCreate },
        },
        'c0',
      ],
      [
        'EmailSubmission/set',
        {
          accountId: params.accountId,
          onSuccessUpdateEmail: {
            '#s1': { 'keywords/$draft': null, 'keywords/$sent': true },
          },
          create: {
            s1: {
              emailId: '#d1',
              envelope,
            },
          },
        },
        'c1',
      ],
    ],
  );

  void recipients;
  const emailSet = findMethodResponse(responses, 'Email/set')?.[1] as
    | { created?: Record<string, { id: string }>; notCreated?: Record<string, unknown> }
    | undefined;
  const submissionSet = findMethodResponse(responses, 'EmailSubmission/set')?.[1] as
    | { created?: Record<string, { id: string }>; notCreated?: Record<string, unknown> }
    | undefined;
  const emailId = emailSet?.created?.['d1']?.id;
  const submissionId = submissionSet?.created?.['s1']?.id;
  if (!emailId || !submissionId) {
    const reason =
      emailSet?.notCreated ?? submissionSet?.notCreated ?? { error: 'unknown' };
    throw new Error(`Email send failed: ${JSON.stringify(reason).slice(0, 400)}`);
  }
  return { emailId, submissionId, sentAt: new Date().toISOString() };
}

const MESSAGE_SUMMARY_PROPERTIES = [
  'id',
  'blobId',
  'threadId',
  'subject',
  'from',
  'to',
  'receivedAt',
  'preview',
  'keywords',
  'hasAttachment',
  'mailboxIds',
] as const;

function toSummary(email: Record<string, unknown>): InboxMessageSummary {
  const keywords = (email['keywords'] as Record<string, boolean> | undefined) ?? {};
  return {
    id: String(email['id'] ?? ''),
    blobId: typeof email['blobId'] === 'string' ? (email['blobId'] as string) : undefined,
    subject: typeof email['subject'] === 'string' ? (email['subject'] as string) : undefined,
    from: Array.isArray(email['from']) ? (email['from'] as EmailAddress[]) : undefined,
    to: Array.isArray(email['to']) ? (email['to'] as EmailAddress[]) : undefined,
    receivedAt: typeof email['receivedAt'] === 'string' ? (email['receivedAt'] as string) : undefined,
    preview: typeof email['preview'] === 'string' ? (email['preview'] as string) : undefined,
    seen: keywords['$seen'] === true,
    hasAttachment: email['hasAttachment'] === true,
    threadId: typeof email['threadId'] === 'string' ? (email['threadId'] as string) : undefined,
  };
}

/** List the newest messages in the Inbox (role:inbox). */
export async function listJmapInbox(
  postUrl: string,
  capabilityJwt: string,
  accountId: string,
  limit = 20,
): Promise<InboxMessageSummary[]> {
  const responses = await jmapRequest(postUrl, capabilityJwt, [JMAP_CORE_URN, JMAP_MAIL_URN], [
    ['Mailbox/query', { accountId, filter: { role: 'inbox' }, limit: 1 }, 'm0'],
    [
      'Email/query',
      { accountId, filter: { inMailboxOtherThan: [] }, sort: [{ property: 'receivedAt', isAscending: false }], limit },
      'm1',
    ],
  ]);
  const mailboxEntries = responses.filter((r) => r[0] === 'Mailbox/query');
  const inboxId = (mailboxEntries[0]?.[1] as { ids?: string[] } | undefined)?.ids?.[0];
  const emailQuery = findMethodResponse(responses, 'Email/query')?.[1] as { ids?: string[] } | undefined;
  const ids = emailQuery?.ids ?? [];
  if (ids.length === 0 || !inboxId) {
    return [];
  }
  const fetched = await jmapRequest(postUrl, capabilityJwt, [JMAP_CORE_URN, JMAP_MAIL_URN], [
    ['Email/get', { accountId, ids, properties: [...MESSAGE_SUMMARY_PROPERTIES] }, 'g0'],
  ]);
  const emailGet = findMethodResponse(fetched, 'Email/get')?.[1] as
    | { list?: Record<string, unknown>[] }
    | undefined;
  return (emailGet?.list ?? []).map(toSummary);
}

/** Search messages across mailboxes by free-text (subject, from, body). */
export async function searchJmapMessages(
  postUrl: string,
  capabilityJwt: string,
  accountId: string,
  text: string,
  limit = 20,
): Promise<InboxMessageSummary[]> {
  const responses = await jmapRequest(postUrl, capabilityJwt, [JMAP_CORE_URN, JMAP_MAIL_URN], [
    [
      'Email/query',
      {
        accountId,
        filter: { text },
        sort: [{ property: 'receivedAt', isAscending: false }],
        limit,
      },
      'm0',
    ],
  ]);
  const emailQuery = findMethodResponse(responses, 'Email/query')?.[1] as { ids?: string[] } | undefined;
  const ids = emailQuery?.ids ?? [];
  if (ids.length === 0) return [];
  const fetched = await jmapRequest(postUrl, capabilityJwt, [JMAP_CORE_URN, JMAP_MAIL_URN], [
    ['Email/get', { accountId, ids, properties: [...MESSAGE_SUMMARY_PROPERTIES] }, 'g0'],
  ]);
  const emailGet = findMethodResponse(fetched, 'Email/get')?.[1] as
    | { list?: Record<string, unknown>[] }
    | undefined;
  return (emailGet?.list ?? []).map(toSummary);
}

/** Fetch a full message (text + html bodies) by id. */
export async function getJmapMessage(
  postUrl: string,
  capabilityJwt: string,
  accountId: string,
  emailId: string,
): Promise<FullMessage | null> {
  const responses = await jmapRequest(postUrl, capabilityJwt, [JMAP_CORE_URN, JMAP_MAIL_URN], [
    [
      'Email/get',
      {
        accountId,
        ids: [emailId],
        properties: [...MESSAGE_SUMMARY_PROPERTIES, 'textBody', 'htmlBody', 'bodyValues', 'messageId'],
        bodyProperties: ['partId', 'type', 'text'],
        fetchTextBodyValues: true,
        fetchHTMLBodyValues: true,
      },
      'g0',
    ],
  ]);
  const emailGet = findMethodResponse(responses, 'Email/get')?.[1] as
    | { list?: Record<string, unknown>[] }
    | undefined;
  const email = emailGet?.list?.[0];
  if (!email) return null;
  const bodyValues = (email['bodyValues'] as Record<string, { value?: string }> | undefined) ?? {};
  const summary = toSummary(email);
  let textBody: string | undefined;
  let htmlBody: string | undefined;
  if (Array.isArray(email['textBody']) && (email['textBody'] as { partId?: string }[])[0]?.partId) {
    textBody = bodyValues[(email['textBody'] as { partId: string }[])[0].partId]?.value;
  }
  if (Array.isArray(email['htmlBody']) && (email['htmlBody'] as { partId?: string }[])[0]?.partId) {
    htmlBody = bodyValues[(email['htmlBody'] as { partId: string }[])[0].partId]?.value;
  }
  return {
    ...summary,
    textBody,
    htmlBody,
    messageId: typeof email['messageId'] === 'string' ? (email['messageId'] as string) : undefined,
  };
}

/** Mark messages as seen ($seen keyword). */
export async function markJmapSeen(
  postUrl: string,
  capabilityJwt: string,
  accountId: string,
  emailIds: string[],
): Promise<number> {
  if (emailIds.length === 0) return 0;
  const update: Record<string, { 'keywords/$seen'?: boolean }> = {};
  for (const id of emailIds) update[id] = { 'keywords/$seen': true };
  const responses = await jmapRequest(postUrl, capabilityJwt, [JMAP_CORE_URN, JMAP_MAIL_URN], [
    ['Email/set', { accountId, update }, 's0'],
  ]);
  const emailSet = findMethodResponse(responses, 'Email/set')?.[1] as
    | { updated?: Record<string, unknown>; notUpdated?: Record<string, unknown> }
    | undefined;
  return Object.keys(emailSet?.updated ?? {}).length;
}
