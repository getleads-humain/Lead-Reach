/**
 * AgenticMail — shared API types
 * ===============================
 * Types for the self-hosted AgenticMail comms server (vendored at
 * vendor/agenticmail, deployed via docker-compose). Shapes follow the
 * upstream REST API (vendor/agenticmail/packages/api/REFERENCE.md and
 * packages/api/src/routes/*). Where upstream is intentionally loose
 * (e.g. mission metadata), the type reflects that looseness rather than
 * inventing precision the server does not guarantee.
 */

/** Master (`mk_...`) or agent (`ak_...`) API key. */
export type AgenticMailApiKey = string;

export interface AgenticMailAccount {
  id: string;
  name: string;
  email: string;
  role?: string;
  /** Present on the POST /accounts response (the only moment a key is returned). */
  apiKey?: string;
  persistent?: boolean;
  metadata?: Record<string, unknown>;
  createdAt?: string;
  lastActivityAt?: string | null;
}

export interface AgenticMailAccountsResult {
  agents: AgenticMailAccount[];
}

export interface CreateAccountInput {
  name: string;
  domain?: string;
  password?: string;
  metadata?: Record<string, unknown>;
  role?: string;
  persistent?: boolean;
}

export interface MailAddress {
  name?: string;
  address: string;
}

export interface InboxMessageSummary {
  uid: number;
  subject: string;
  from: MailAddress[];
  to: MailAddress[];
  date: string;
  flags: string[];
  size: number;
}

export interface InboxResult {
  messages: InboxMessageSummary[];
  count: number;
  total: number;
}

export interface SendEmailInput {
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  cc?: string | string[];
  bcc?: string | string[];
  replyTo?: string;
  inReplyTo?: string;
  references?: string[];
  allowSensitive?: boolean;
}

export interface SendEmailResult {
  sent: boolean;
  messageId?: string;
  timestamp?: string;
  /** Outbound-guard block (agent keys always scan; master may bypass). */
  blocked?: boolean;
  pendingId?: string;
  warnings?: string[];
  outboundWarnings?: unknown[];
  outboundSummary?: string;
}

export interface SmsMessageRecord {
  id: string;
  agentId?: string;
  direction: 'inbound' | 'outbound';
  from: string;
  to: string;
  body: string;
  timestamp: string;
  status: string;
  metadata?: {
    provider?: string;
    providerMessageId?: string;
    providerError?: string;
    [key: string]: unknown;
  };
}

export interface SmsMessagesResult {
  messages: SmsMessageRecord[];
  count: number;
}

export interface SendSmsInput {
  to: string;
  body: string;
}

export interface SendSmsResult {
  success: boolean;
  sms: SmsMessageRecord;
  providerResult?: { provider: string; id: string; status: string };
  delivery?: string;
  error?: string;
}

export interface SmsConfigResult {
  configured: boolean;
  sms: Record<string, unknown> | null;
}

/**
 * Upstream PhoneMissionState (vendor/agenticmail/packages/core/src/phone/mission.ts).
 */
export type PhoneMissionState =
  | 'draft'
  | 'approved'
  | 'dialing'
  | 'connected'
  | 'conversing'
  | 'needs_operator'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface PhoneMission {
  id: string;
  agentId?: string;
  to: string;
  from?: string;
  task?: string;
  status?: PhoneMissionState | string;
  createdAt?: string;
  updatedAt?: string;
  transcript?: unknown;
  metadata?: Record<string, unknown>;
}

export interface PhoneMissionListResult {
  missions: PhoneMission[];
  count: number;
}

export interface StartCallInput {
  to: string;
  task: string;
  dryRun?: boolean;
}

export interface StartCallResult {
  success: boolean;
  mission: PhoneMission;
  providerResponse?: unknown;
}

export interface PhoneCapabilitiesResult {
  configured: boolean;
  provider: string | null;
  phoneNumber: string | null;
  capabilities: string[];
  supportedRegions: string[];
  realtimeReady: boolean;
}

export interface HealthResult {
  status: string;
  services: Record<string, string>;
  timestamp: string;
}
