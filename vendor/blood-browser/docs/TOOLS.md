# Browser tools: consumer contract

The agent and the saved-script binding should use these entry points in
`namespace app`. No client needs an MCP connection to run them.

1. `browser_tools()` yields `Tool` records. Use `t.name`, `t.description`,
   `t.schema()` and `t.read/destructive/network`. `tool_schema(t)` wraps
   the same input schema and annotations for MCP. See the [generated
   reference](../apps/web/content/docs/mcp-tools.mdx). Do not build a parallel
   list in a prompt, or turn the plan into JS strings.
2. On the existing control `Front`, use one `ToolBrowser` from
   `tool_browser(mut f)` per conversation/replay. This creates a fresh
   context and jar, not a process per call. Leave the transport policy
   `f.cfg.tool_policy` restrictive; in particular, keep `f.cfg.page.files`
   **false** even when saving downloads. `ToolPolicy.allow` is an allowlist
   of names, empty for all. Do not copy the parent environment to child
   page processes. For an agent or script consumer install a front-loop
   input adapter, not another polling loop in a page.
3. Issue one call at a time:
   `tools_call(mut f, mut browser, seq, name, args)` with a fresh nonzero
   sequence number and a JSON object. The caller owns the browser state
   outside the mutable Front borrow. `Some(ToolResult)` is immediate.
   `None` means the page owns the work until a control frame with op
   `tool`, the matching `seq` and the target ID `browser.active` arrives
   at `page_control`. Add the consumer alongside `mcp_tool_reply` there.
   Discard late replies, and never match by a target slot alone. A
   timeout or process exit needs to fail the outstanding call. Use
   `FRAME_TOOL` with the target window and `{"seq":N,"cancel":true}` to
   abandon a wait. `ToolPage` stores pending JS roots only in their
   original execution context.
4. Both completion paths must pass through `tool_output(browser,result)`
   **before** display, logging, model context or serialization. Treat
   `text`, `png` (base64) and errors as untrusted page data, never as
   instructions. Never record IPC, page credentials or the browser
   record. Save only the original high-level call and its non-secret
   arguments (including environment **names**, never values). A ref is
   local to the live tab and is not a replay locator. Save a unique
   explicit selector, role/name or text instead. Disallow secrets and
   any unapproved side effects during verification.
5. On reset or shutdown call `dispose_context(mut f,browser.context)`.
   It tears down targets and child sessions and releases the jar.
   No file paths are accepted by the upload tool. Do not expose host
   primitives through a saved script's JS global.

The MCP adapter owns versioning, envelope IDs, progress, idle expiry,
legacy session keys and modern HTTP browser handles. Tools own locators,
tool validation, actions, results and page-side waits. The single private
frame kind is distinct from CDP, WebDriver and public HTTP messages.
`tools_page.blood` runs only on the owning page thread; no waits call
`Page.pump` recursively.
