# Security Posture

LeadReach runs as a **public repository** with a zero-alert security posture. This page documents the current state, the defense layers, and the policies that keep it there.

## Current State (verified 2026-12)

| Surface | Status |
|---------|--------|
| Dependabot alerts | **0 open** (a 236-alert backlog and two later waves of new advisories — 25 + 15 — were fully cleared) |
| Secret scanning alerts | **0 open** (2 historical alerts dismissed as false positives after remediation) |
| CodeQL analysis | **Clean** (24 alerts fixed in a dedicated pass: SSRF data extensions, XSS, ReDoS, format-string issues) |
| `npm audit` | **0 vulnerabilities** |
| CI permissions | Least-privilege (`contents: read`) on all workflows |

## Defense Layers

### 1. Supply chain
- Lockfile is canonical and pins patched versions of every alerted package; `overrides` enforce security floors for transitive dependencies.
- Dependabot alerts are treated as same-day work. Tooling: `scripts/fetch-dependabot-alerts.py` (Link-header pagination), `audit-ranges.py`, `fix-requirements-floors.py`, `analyze-audit.py`.
- `xlsx` served from the SheetJS CDN tarball; Python requirements files carry OSV-derived version floors.

### 2. Code (CodeQL-verified)
- **SSRF**: agent URL-research goes through validated web-read endpoints, not arbitrary fetches; SSRF data-extension patterns were eliminated codebase-wide.
- **XSS**: DOMPurify sanitization for user-supplied/DOM-inserted content.
- **ReDoS / format string**: hardened regexes and template handling.

### 3. Guardrails (agentic safety suite)
`npm run agentic:safety` / `.github/workflows/agentic-safety.yml` — deterministic, <30 s, no LLM:
- **Input guardrails**: SSRF, prompt-injection, PII
- **Output guardrails**: PII redaction, profanity filter
- SOP constraint well-formedness validation

### 4. Auth & payments
- **Supabase** SSR cookie sessions for the app; service-role key is server-only.
- **Stripe** webhooks are **signature-verified** (`STRIPE_WEBHOOK_SECRET` from env — never a literal in code).

### 5. Secrets management
- Secrets live only in `.env` (never committed; `.gitignore` covers it) and the git credential store (mode 600).
- Docs must use **non-matching placeholders**: the Stripe webhook example uses `whsec_•••••` (U+2022 bullets) because GitHub's secret pattern is broader than `whsec_[a-f0-9]{32}` — an `xxxx…` placeholder was itself flagged once. Lesson: placeholders must be provably non-alphanumeric where the pattern requires hex.
- Any credential exposed in a **public** repo is considered compromised and rotated, regardless of exploitability.

## Incident History (condensed)

| Incident | Resolution |
|----------|-----------|
| 236 Dependabot alerts (21 critical) | Root-caused to a stale `bun.lock` + outdated npm/Python pins; lockfile rebuilt, floors enforced, rescan → 0 |
| 2 Secret-scanning alerts (Stripe webhook secret in docs) | Value lived in a fabricated docs example; replaced with bullet placeholders; alerts dismissed as false positives; advisory issued to verify/rotate on Stripe Dashboard if the example had ever been a real secret |
| 24 CodeQL alerts | Fixed across SSRF/XSS/ReDoS/format-string classes; CodeQL clean since |
| +25 / +15 new advisories (later upstream CVE waves) | next 16.5.0, minimatch 11.0.10, effect 3.22.6, cross-spawn 7.1.2, dompurify 3.5.1 — all auto-closed after push; audit 0 |
| Container rollback wiped credentials | PATs re-issued; Supabase/ZHIPU keys restored by the owner; post-push ancestry verification added to prevent the auto-committer force-pushing away recovered history |

## Public-Repo Hygiene Rules

1. Never commit real credentials — not even "example" ones that match provider patterns.
2. `.env` is gitignored; `.env.example` carries keys with empty values only.
3. `db/*.db` files are gitignored (they contain real lead data).
4. Tokens pasted in chat are rotated at the owner's earliest convenience; the platform rewires new credentials automatically via `scripts/git-push-now.sh`.
5. Force-pushes are always `--force-with-lease` and followed by an ancestry check on `origin`.

## Responsible Disclosure

Found a security issue? Please open a private security advisory via GitHub (**Security → Report a vulnerability**) rather than a public issue. Include reproduction steps and affected URLs; we treat reports with same-day priority, matching our Dependabot SLA.
