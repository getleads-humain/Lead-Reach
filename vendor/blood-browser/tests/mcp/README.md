# MCP client gates

From the repository root, with Blood on PATH, Node 24, npm and Python 3.12
with venv:

```sh
timeout 600 blood build pkg/app -o out/blood-browser
timeout 420 tests/mcp/setup.sh
timeout 240 tests/mcp/run out/blood-browser
```

Setup installs the official TypeScript SDKs (`@modelcontextprotocol/sdk`
1.32.3 and `@modelcontextprotocol/client` 2.6.0), Inspector 2.20.0 and
AJV under ignored node_modules, and the Python SDK 2.4.1 and jsonschema
in out/mcp-python. These are test dependencies only. The runner invokes
setup automatically if needed. No web search, AI login or hosted site is
required; the fixtures listen on ephemeral loopback ports.

- `client.mjs`: tools/list, schema compilation and annotations, valid
  and failed calls, previous and current protocol, stdio and HTTP.
- `transport.py` and `python_http.py`: auth, hostile Origin, wrong headers,
  disconnect cancellation, chunked input, progress, version negotiation,
  separate credentials and cookie/heap contexts, session teardown.
- `rpc.py`: malformed requests, allowlist enforcement, wait and promise
  deadlines, cancellation, retained state, clean stdout and exit on EOF.
- `flows.py`: sends all 24 tools through the Python SDK on both protocol
  generations. It exercises local sign-in using a fresh random test
  password, deliberate password reflection, hostile page text, search,
  the cart, CSS and role locators, refs, frames, shadow DOM, uploads,
  downloads, cookies, tabs, screenshots and bounded reads.
- Inspector CLI: check both discovery and a real evaluation.

For configuration and frontend documentation checks install Claude Code,
Codex CLI and Cursor Agent on PATH, then run:

```sh
timeout 85 python3 tests/mcp/configs.py out/blood-browser
timeout 25 node tests/docs/mcp.mjs
timeout 25 node tools/docs/mcp.mjs --bin out/blood-browser
timeout 150 python3 tests/docs/mcp-live.py --bin out/blood-browser
```

The clients are launched with disposable homes, project directories and
a minimal environment. `configs.py` checks JSON/TOML files and Cursor
discovery. The docs worker's live gate runs all nine setup and service
examples including Claude Code's connection check, Codex app-server
discovery, Cursor discovery and the local shop screenshot. It does not
send a prompt. Regenerate the reference with
`node tools/docs/mcp.mjs --bin out/blood-browser --write` after changing
the tool schema or help. Both tests remove disposable registrations.

## Results — 24 December 2026

Linux, 8 vCPU, release executable built from the source at `1aeda49b`
(`blood build pkg/app -o out/mcp5`; separate build store for the worker).
Times are wall seconds on this VM, not performance comparisons.

| Command | Result | Seconds |
| --- | --- | ---: |
| `blood check pkg/app` | pass | 33.607 |
| `blood test pkg/app` | 126/126, no skips | 49.571 |
| `tests/mcp/run out/mcp5 --configs` | all client gates below | 10.244 |
| `python3 tests/docs/mcp-live.py --bin out/mcp5` | 6/6 setup, 3/3 server examples and reference drift check | 3.847 |

Both TypeScript SDKs compiled all 24 input schemas and verified all four
annotations over both transports. Python verified the tool schemas and
used all 24 tools on the local fixtures in both protocol eras (2025-11-25
and 2026-07-28). Python HTTP progress and session isolation passed in both
eras. Inspector listed 24 tools and returned 42 for the evaluation. The
raw checks passed, including denial of calls outside the allowlist,
blocked private navigation, stream disconnect and stdio cancellation.
Tested Claude Code 2.1.357, Codex CLI 0.180.0 and Cursor Agent
2026.12.23-045d656 in temporary homes. Claude Code connected; Codex and
Cursor each discovered only the two allowed tools. This tests browser
tools and protocol integration, not an AI model, the future agent,
live accounts, paid search providers or arbitrary Internet sites.
