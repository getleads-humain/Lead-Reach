# Agent release handoff

The quickstart, task recording and generated command reference now
live in apps/web/content/docs. The live checks use a synthetic shop
and a scripted local tool-calling endpoint, never a provider account.
Run tests/docs/agent-live.mjs and tests/docs/scripts-live.mjs as described
in tests/docs/README.md. Keep generated pages in sync with the executable.

## Agent access and provider changes, 5c548b94

The published page uses only commands tested on main. The agent-next
directory is for the build with --allow-origin, per-call approval and
OpenAI Responses. It contains the access guide and the three generated
references affected by the new commands. Don't serve both versions.

1. With the new build, run `timeout 350 tests/docs/agent-preview PATH`.
   Append --write to regenerate the staged references. This runs the
   current agent, saved script and MCP samples too.
2. After main has the changes, move agent-access.mdx to apps/web/content/docs,
   list it beside agent-tasks and link from agent.mdx. Run agent-access.mjs
   in tests/docs/test.mjs and regenerate **all** references on that checkout.
3. Drop the preview directory and preview-only wrapper when promoted.
   Replace old copies of the pages from tools/docs/outlines on other
   branches with links to the published files. Keep the two search and
   form examples. Don't replace the agent tests with the old five-block
   version.

The live inference result belongs to the agent worker's local llama.cpp
and Ollama runs (see docs/AGENT.md). The protocol checks in the docs use only loopback fixtures, and the
request-path probe expects a synthetic 400, not a model response.
