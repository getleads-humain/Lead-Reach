/**
 * AgenticMail — environment configuration
 * ========================================
 * The comms layer is ENTIRELY env-gated: with AGENTICMAIL_API_URL +
 * AGENTICMAIL_API_KEY unset, every route and tool degrades to a clean
 * "not configured" state (same philosophy as the Supabase demo mode).
 *
 *   AGENTICMAIL_API_URL        — server root, e.g. https://comms.leadreach.ai
 *                                (the /api/agenticmail prefix is appended).
 *   AGENTICMAIL_API_KEY        — master key (mk_...) used to mint agent
 *                                accounts and for health checks.
 *   AGENTICMAIL_DEFAULT_AGENT  — workforce slug probed for capability status
 *                                (default: kronos-orchestrator).
 *   AGENTICMAIL_BACKUP_KEY     — key material for sealing per-agent ak_ keys
 *                                at rest (see credentials.ts; documented
 *                                fallback mirrors AtomicMailBackup).
 *   AGENTICMAIL_AGENT_KEYS_JSON — optional ops override mapping workforce
 *                                slugs to ak_ keys, e.g.
 *                                {"sales-engine":"ak_..."} (takes precedence
 *                                over the sealed DB store).
 *   AGENTICMAIL_SKILLS_DIR     — overrides the vendored call-skill directory.
 */

export interface AgenticMailEnv {
  /** Server root URL (no trailing slash, no /api/agenticmail path). */
  apiUrl: string;
  /** Master key (mk_...). */
  apiKey: string;
  /** Workforce slug used for default capability probes. */
  defaultAgentSlug: string;
}

export function resolveAgenticMailEnv(): AgenticMailEnv | null {
  const apiUrl = (process.env.AGENTICMAIL_API_URL || '').trim().replace(/\/+$/, '');
  const apiKey = (process.env.AGENTICMAIL_API_KEY || '').trim();
  if (!apiUrl || !apiKey) return null;
  const defaultAgentSlug = (process.env.AGENTICMAIL_DEFAULT_AGENT || 'kronos-orchestrator').trim();
  return { apiUrl, apiKey, defaultAgentSlug };
}

export function isAgenticMailConfigured(): boolean {
  return resolveAgenticMailEnv() !== null;
}

/** Standard, actionable message for every "not configured" path. */
export function agenticMailNotConfiguredMessage(): string {
  return (
    'AgenticMail is not configured — set AGENTICMAIL_API_URL and AGENTICMAIL_API_KEY ' +
    '(self-host the server with vendor/agenticmail/docker-compose.yml; see ' +
    'docs/agentic-mail-integration.md).'
  );
}
