The landing page's tabs. `node tests/samples.mjs --bin PATH` runs each one, with a local page in place of `https://example.com`, and writes the ones that pass to `passed.json`. A tab appears only while its file is the one that passed.

`mcp.sh` is tested too: the run registers the browser with the real `claude` and `codex` commands in homes of their own, then reads the page through the command that Claude Code kept. It needs no account or model. With a browser that has no `mcp` command the run skips it, so its tab stays hidden until a build from `main` passes.

Use the shared [MCP](../../../tools/docs/outlines/mcp.md) and
[agent](../../../tools/docs/outlines/agent.md) release outlines for the
fixture, links and readiness checks. Keep drafts outside Fumadocs.
