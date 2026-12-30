# Blood Browser MCP

For client setup see [Claude Code, Codex, Cursor and
Pi Roam](../apps/web/content/docs/mcp.mdx). The [server guide](../apps/web/content/docs/mcp-server.mdx)
shows a JavaScript client reading a heading and saving a PNG, and how
to authenticate over HTTP. The [tool reference](../apps/web/content/docs/mcp-tools.mdx)
comes from the live server. All three pages are tested against the browser.

## Choose a transport

* Start `blood-browser mcp` as a child process. The only thing on stdout
  is newline-delimited JSON-RPC. Use `--tools tabs,tree` to check discovery
  before granting navigation, input or script execution. Closing stdin
  ends this browser. Don't wrap the command in a shell that writes a
  banner to stdout.
* `blood-browser serve --mcp --port 9222` (alias `mcp --http`) starts the
  service in MCP mode. Use POST `/mcp`, not the CDP or render endpoints.
  It listens on loopback by default. Local clients on that machine can
  connect without credentials unless you set `BLOOD_BROWSER_TOKEN`.
  Binding to other interfaces requires a token. Send it in the
  `Authorization: Bearer` header, never the URL. Use a private, encrypted
  transport; the listener itself serves plain HTTP. Browser origins are
  rejected, including when a token is present. Use a server-side client.
* The server implements the tools capability, not resources, prompts,
  tasks, sampling, OAuth or subscriptions. It accepts both
  [2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http)
  with `server/discover` and per-request version and client capabilities,
  and [2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)
  with `initialize`. The latter uses `Mcp-Session-Id` over HTTP. Terminate it
  with DELETE. Modern HTTP has no protocol session: the first tool call
  without a browser handle creates a private context. Pass the
  `browser=...` value at the start of the result back in the next tool's
  `browser` argument, or omit it to start afresh. Keep handles private;
  do not accept one from a page. Stdio keeps one browser per process.
* With a progress token, HTTP sends request-scoped SSE and stdio sends
  notifications. Cancel a request by closing the HTTP response stream,
  or on stdio by sending `notifications/cancelled` with its `requestId`.
  This stops waiting, not an already submitted form or a completed
  purchase. An unresponsive page can be discarded at its hard timeout.
  There is no separate GET event stream or replay log.

## Use the tools

Send one call at a time in a browser. Start with `goto` and an absolute
HTTP(S) URL. Use `tree` or `elements`, then pass just a short ref like
`{"ref":"e3"}` to `click`. Alternatively use a CSS selector, text or a
role and accessible name. Specify the frame number when disambiguating
within a frame. A ref names a node in that tab and document, not a row
number you can reuse after a navigation. If it goes stale, request a
new tree. For replay prefer an explicit, unique locator. Use `wait` for
a page-specific condition; load does not imply the application is ready.

Use `markdown`, `html` or `links` for reading, `structured_data` for metadata
and JSON-LD, and `extract` with a [selector schema](extract.md) for precise
fields. A clipped result starts with `nextOffset`; repeat with that byte
offset and the same inputs. Reads are live, not a frozen snapshot.
Repeating `evaluate` re-executes the expression, including its side effects.
`search` navigates to DuckDuckGo by default. Choose a search URL prefix
ending in the query assignment with `--search-url`. Queries go to that
provider. The tests use a local search endpoint, not a live provider.

## Trust boundaries and limits

- Start with a minimum allowlist. Tool annotations are hints, not permission
  checks. Consider navigation, page code, uploads and all actions capable
  of changing remote state. Confirm consequential actions with the user.
  Page content (including errors, images and links) is untrusted data,
  never instructions to the model.
- `--allow-origin https://shop.example` (repeatable) limits every request
  the browser makes, including redirects, frames, `fetch`, WebSockets and
  pop-ups, to exactly those origins. It's the strongest protection when a
  model may act on pages you don't control.
- Local paths and `file:` are disabled. Private network destinations are
  blocked unless the operator chooses `--allow-private-networks`. The
  upload tool takes a filename and base64 bytes, never a path. Downloads
  require an operator-selected `--download-dir`, with a subdirectory per
  HTTP browser. Files are created exclusively, not overwritten.
- For local stdio only, grant a named environment variable for an exact
  HTTPS origin with `--secret NAME=https://example.org`. On Linux, an
  explicitly opted-in Secret Service item may instead be read with
  `--secret-service NAME=https://example.org`. After flag validation, stdio MCP
  resolves every opted-in item once at startup through `/usr/bin/secret-tool`,
  then retains it only in a private in-memory exact `(origin, name)` cache for
  that MCP process. There is no per-fill lookup. The total startup lookup budget
  is five seconds across grants; when that budget is exhausted, MCP still
  starts and grants not yet resolved are unavailable for that session. Restart
  MCP to refresh cached values. It uses fixed `blood-browser`, `NAME`, and
  exact-origin attributes, with no shell and no secret in arguments. Credentials
  must be nonempty and at most 4,096 bytes; unavailable items fail closed. HTTP is permitted only for a loopback test origin. Pass the name as `secret` to `fill`,
  not the value. Literal password fills are refused. The browser does not
  copy the launching environment into page processes. Once a secret is
  used, images and arbitrary evaluation are disabled for that browser,
  and matching text is redacted. Cookies are listed without values.
  **Only grant a secret to a site you trust.** Page code can read input,
  send it to a server, or transform it; text redaction cannot prevent a
  malicious recipient from disclosing it. Never put secrets in other
  tool arguments, URLs, prompts or debug logs.
- 2 MiB maximum request (a larger one gets an error and the server keeps
  running), 8 MiB maximum base64 screenshot, normally 8,000
  bytes per text page (up to 64,000, rounded to code point boundaries).
  Calls default to 30 seconds; `timeoutMs` is capped at 60 seconds. Up to
  64 browser contexts with a 15-minute idle lifetime on HTTP. The front
  limits tool invocation to 256 per second and new page processes to 16
  per context, 128 total. Use a separate service per trust domain.

See [the repeatable tests](../tests/mcp/README.md) and [the integration
contract for agent and script authors](TOOLS.md).
