# The browser agent and saved scripts

Start with `blood-browser agent --no-llm`. No listener, login or model
is required. The same 24 browser tools drive the [prompt](../apps/web/content/docs/agent.mdx),
the [script API](../apps/web/content/docs/script-api.mdx) and [MCP](MCP.md).
See the [generated command reference](../apps/web/content/docs/agent-commands.mdx).

## What is covered

**Done** means a test drives it, not that every site or model works. Tests are in
[tests/agent](../tests/agent/README.md) and [tests/mcp](../tests/mcp/README.md).

| Requirement | Status | Evidence or limit |
|---|---|---|
| One set of tools: go to, search, Markdown, HTML, screenshot, links, tree, elements, forms, structured data, find, click, hover, fill, select, check, press, scroll, wait, extract, evaluate, cookies, tabs | Done | Same catalogue for agent, scripts and MCP, plus upload from supplied bytes. `tests/mcp/flows.py` calls all 24 |
| `mcp` over standard input/output and Streamable HTTP, token rules, schemas, annotations, images, choice of tools | Done | Official SDKs and Inspector, `tests/mcp/run` |
| Setup for Claude Code, Codex and Cursor | Done | Real CLIs in throwaway homes, `tests/mcp/configs.py` |
| Plain English, or one slash command per tool | Done | `prompt.py`, `person.py`, real model in `local.py` |
| `key=value`, a single value, or raw JSON | Done | Text values may contain spaces; `/fill #q mint tea`; `/goto example.org` |
| Descriptions for `/click`, `/fill`, `/hover`, `/select`, `/check`, `/extract`, `/evaluate` | Done | Selectors and code are recognised, the rest goes to the model; it may correct a failed lookup twice. Qwen 9/9 described controls on the small shop test. Without a model, words are matched as visible text |
| `/help`, `/provider`, `/model`, `/effort`, `/verbosity`, `/stream`, `/search-engine`, `/usage` | Done | Without a value they show what is in use and why |
| `/save`, `/load`, `/clear`, `/reset`, `/quit` | Done | `prompt.py` |
| `/login`, `/logout`, `/accept-cookies` | Done | Real Qwen completed all three on local forms. No real accounts, one-time codes or CAPTCHAs |
| Hints, Tab completion | Done | Commands, arguments and settings |
| Saved history | Done | Per directory, 200 lines, mode 0600. Lines that may hold something private are left out |
| Multi-line paste, `!` for JavaScript | Done | A pasted list of commands runs line by line |
| One-shot: `--task`, `--url`, `--attach`, `--save`, `--trace`, `--system-prompt` | Done | `providers.py`, `prompt.py` |
| Answer on standard output, everything else on standard error | Done | Text before a tool call goes to standard error; long results are complete in pipes and scripts |
| Anthropic, OpenAI, Gemini, OpenRouter, any compatible address, Ollama, llama.cpp | Partly | Real llama.cpp and Ollama, including three local wire shapes. Hosted providers exercised with fixtures only |
| Keys from the environment, detection, `--provider`, `--model`, `--base-url`, `--effort`, `--list-models` | Done | `providers.py` |
| Choices remembered per directory; `--no-llm` | Done | Addresses and keys are never stored |
| Web search with a choice of providers, including [Context.dev](https://link.context.dev/blood) | Partly | Live keyless [Context.dev](https://link.context.dev/blood) search; all three wire fixtures. No paid Brave or Tavily calls |
| Save with explicit selectors and schemas, replay with `run` | Done | `prompt.py` saves real tab IDs as tab positions and rebinds upload data from named inputs |
| Page API for scripts, nothing from Node | Done | `scripts.py` |
| `--save` replays a read-only script once | Done | Counted visits in `prompt.py` |
| Page text is data, never instructions | Done | Checked on every call, not left to the model: `hostile.py` |
| No shell, no files beyond the chosen folder | Done | `hostile.py`, `scripts.py` |
| Secrets from the environment, never to the model, scripts or logs | Partly | Only `/login`, only on the granted site, masked in five encodings. A site can always transform what it was given |
| Scripted stand-in and a small local model; say what wasn't live | Done | `providers.py`, `local.py` |

Conversation length, macOS input and tool-call latency are also covered
[in the measurements](../tests/agent/README.md).

Beyond the list: `--allow-origin` limits what the browser may contact,
and a model asks at the terminal before it changes anything.

## What a model may do

Rules are checked on each call, in `pkg/app/agent_guard.blood`. A model
that obeys a hostile page gets the same refusals as one that doesn't.

| Call | Rule |
|---|---|
| Reading, scrolling, waiting | Always |
| `goto` | Freely until a page, search result or attachment is in the conversation. After that, only addresses you wrote, the `--url` page, and addresses from your search results |
| `search` | Freely until then. After that, only words you used |
| Clicking, typing, JavaScript, uploads, clearing cookies, opening or closing tabs | You are asked: yes, no, or always in this conversation. Without a terminal it's refused, unless you pass `--allow-actions` |
| `fill` with a `secret` | Only in `/login`, only on the site named in `--secret`, whatever else is allowed |
| `/click the sign in button` and the like | One call of that tool. The chosen call is printed |
| `/login`, `/logout`, `/accept-cookies` | Click and read; `/login` also types. No JavaScript, no navigation |
| Files, shell, other programs | There is no such tool |

`--allow-origin https://shop.example` (repeat it for more) limits the
**browser**: pages, redirects, frames, images, scripts, `fetch`, WebSockets
(`wss://` is an origin of its own) and pop-ups. It also applies to the
search providers, to `run` and to `mcp`. It doesn't cover the connection
to the model. Most sites load parts from other origins and will look
broken until you add them. With `--allow-actions` on a page you don't
fully trust, use it: allowed JavaScript could otherwise send what the
page shows anywhere.

## Drive a page

Use `/goto https://example.org` and then `/tree` or `/elements`. Try
`/help click` for the description and schema. Browser commands accept
a single value, key/value pairs or a JSON object:

```text
/click #expand
/fill #q mint tea
/fill selector=#q value=mint tea
/click {"role":"button","name":"Search"}
/wait selector=.result timeoutMs=4000
/extract {"title":"h1","items":{"selector":".result","all":true}}
!document.title
```

The exclamation mark evaluates JavaScript in the **page**, not a shell.
Refs such as `e3` are scoped to a tab and document. Request a fresh tree
after navigation. The prompt has hints, Tab completion, history, the usual
Emacs keys, paste of several lines, and Alt+Enter for a line break. On Linux,
input typed during a command survives the return to raw mode. Darwin
also uses non-flushing terminal transitions; tested against the ABI
layout here, not on a Mac. Ctrl+C drops the line, or stops
what is running and keeps the tab; a second one closes a tab that doesn't
answer. Ctrl+D leaves. The last 200 lines are saved, except typed values,
uploads, multi-line input, lines that start with a space, and lines that
mention a password, token, session or similar. Successful interactive commands remember provider, model,
effort, verbosity, streaming and search choices in per-directory files
under `~/.blood-browser-agent`. They do not persist keys, API addresses,
prompts, form values or attachments. `/clear` forgets the conversation,
not the browser. `/reset` discards it, the browser and the recording.
`/quit` ends the process.

## Ask a model

Use ordinary language or `--task TEXT`. For example, with a model server
you have already started and trust, whose model alias is `local`:

```sh
blood-browser agent --provider llama.cpp --model local \
  --base-url http://127.0.0.1:8080/v1 --tools goto,markdown \
  --url https://example.org --task 'Use markdown to read and return the heading.'
```

The agent does **not** install or start a model. Select the model with
`--provider`, `--model` and optionally `--base-url`; `--list-models` queries
the selected server's models endpoint. The URL is a prefix, not the
chat endpoint. A bare origin gets `/v1`. Only HTTPS or HTTP loopback is
accepted, with no redirects. A custom address receives the chosen
provider's credential. **Do not point a keyed provider at an untrusted
address.** Use a clean environment for local servers.

| Provider | Credential | Optional API prefix | Wire format |
| --- | --- | --- | --- |
| anthropic | ANTHROPIC_API_KEY | ANTHROPIC_BASE_URL | Messages |
| openai | OPENAI_API_KEY | OPENAI_BASE_URL | Responses |
| gemini | GEMINI_API_KEY or GOOGLE_API_KEY | GEMINI_BASE_URL | Gemini's OpenAI-compatible endpoint |
| openrouter | OPENROUTER_API_KEY | OPENROUTER_BASE_URL | Chat Completions |
| compatible | OPENAI_API_KEY if needed | OPENAI_BASE_URL or explicit prefix | Chat Completions |
| ollama | OLLAMA_API_KEY if needed | OLLAMA_HOST | Chat Completions |
| llama.cpp | LLAMA_CPP_API_KEY if needed | LLAMA_CPP_BASE_URL | Chat Completions |

`BLOOD_BROWSER_PROVIDER` and `BLOOD_BROWSER_MODEL` select defaults. With
no selection the agent can detect a compatible prefix or a provider from
these variables. `OPENAI_BASE_URL` alone means a compatible server; name
`openai` for OpenAI itself. The hosted defaults are `claude-opus-5-6` (Anthropic keeps its
data for 30 days), `gpt-6.2-sol`, `gemini-helium` and `openrouter/auto`.
They can be expensive: choose with `/model`. Prefer an explicit provider when several are available.
In the prompt, use `/provider`, `/model`, `/stream on`, `/effort low`,
`/verbosity verbose` and `/usage`. Model support for tools, images and
effort parameters varies. Use `--no-stream` for JSON-only endpoints.

- `/click`, `/fill`, `/hover`, `/select`, `/check`, `/extract` and
  `/evaluate` accept descriptions. The model sees the page tree and must
  choose one call of that kind. For example, `/fill the delivery city with Kyoto`
  gives the model the relevant fields, not every paragraph on the page.
  It chooses a ref; the program copies the explicit value after “with”.
  `/check gift wrap` turns it on; `/check uncheck gift wrap` turns it off.
  Use an explicit locator when the description could match several controls. Use `selector=...` or JSON when CSS could
  be read as words, and `!` for literal JavaScript.
- These, `/login`, `/logout` and `/accept-cookies` run on their own: they
  don't see the conversation and don't join it.
- For credentials pass `--secret NAME=https://example.org` to grant an
  environment variable to that exact origin, then `/login`, or fill it
  yourself with `/fill selector=#pw secret=NAME`. Never put the value in an
  argument or a prompt. During `/login` the model hears only whether the
  page moved on and whether a password field is left. Afterwards it can
  read pages again with the value masked, but screenshots and JavaScript
  stay off until `/reset`. Only grant a secret to a site you trust: its
  code can read, transform and send what is typed there.
- See [what a model may do](#what-a-model-may-do). Text and images from
  sites are data, but they still go to the provider: don't open pages you
  wouldn't show it.
- `--attach FILE` sends explicitly selected UTF-8 text or PNG, JPEG, GIF
  or WebP to the model. Up to eight files, 2 MiB each, 4 MiB combined.
  `--system-prompt` adds instructions to the built-in policy. Do not
  attach credentials or confidential files.
- `/search-engine web` navigates to a search page. `context.dev`
  (CONTEXT_DEV_API_KEY), `tavily` (TAVILY_API_KEY) and `brave`
  (BRAVE_SEARCH_API_KEY) return search results. The query goes to the
  chosen provider. Set `--search-engine` to choose at startup.
- Default limits: 25 model rounds and 25 tool calls per task,
  200,000 tokens and 180 seconds per provider request. A provider that is
  busy (HTTP 429 or 5xx) is asked again twice. Change them with
  `--max-steps`, `--max-tokens` and `--timeout`. The client checks usage
  after each reply, estimating when counts are absent. This is not a
  billing limit. Ctrl+C cancels waiting, not a side effect already sent.
- Older conversation turns become a local extractive summary, not an
  additional paid model request. It keeps short excerpts of questions,
  observations and answers, and tool names, not old images, tool arguments
  or private provider reasoning. The latest user request stays intact.
  `--context-bytes N` controls the trigger (4096 to 8388608 bytes of
  messages; default 12000 for llama.cpp/Ollama, 196608 elsewhere).
  An explicit context-size refusal gets one shorter retry if possible.
  The summary is lossy; re-read the page for current details. A single
  oversized request, tool catalogue or attachment can still be refused.
  `/clear` also discards the summary.
- `--trace` emits JSON Lines on stderr with call names, timing, outcome
  and model usage, not tool arguments or answers. One-shot answers and
  extracted data go to stdout. Never mix the streams when saving a script.

## Save a program

See [recording](../apps/web/content/docs/agent-tasks.mdx) and
[running scripts](../apps/web/content/docs/saved-scripts.mdx). Use `/save`
to print or `/save name.js` and `/load name.js` inside the chosen
`--download-dir`. One-shot `--save` prints a script instead of an answer;
`--save FILE.js` creates an explicit new output. Never execute a downloaded
file without reviewing it. The saved source records browser operations,
not a provider transcript. Short refs become CSS paths with frame numbers.
Tab selection is recorded by one-based position in the live tabs list
(`@1`, `@2`, ...), not a process-local tab ID. Replay in a fresh browser;
a changed popup order can change these positions. Uploads are recorded
by filename without embedding bytes. To replay a recorded upload named
`menu.txt`, pass `run FILE.js --attach PATH/TO/menu.txt`. This binds a
regular file up to 1 MiB by exact basename; missing or duplicate matches
fail. The actual contents may differ on replay. The `run` command doesn't
send attachments to a model.

`blood-browser run FILE.js` runs an async JS body with a frozen `page`
object and a small log sink. It does not expose Node, the host environment
or shell access. Use `await` on each method and `return` for a final value.
When saving, a read-only sequence is checked once in a new browser; this
can repeat GET requests. Actions, API searches and arbitrary evaluation
skip automatic replay. Review before running manually. Keep private
networks blocked unless required for a trusted site. Downloads require
a chosen directory and use new files only.

## Verification

**Real inference:** Qwen3-1.7B Q8_0 with llama.cpp and Ollama on this
Linux VM. llama.cpp also exercised the OpenAI Responses, Anthropic Messages
and compatible chat adapters against its local emulation of those APIs.
That is not a test of the hosted services. A small model can select the
wrong control or report success incorrectly. Check the actual outcome.

[Context.dev](https://link.context.dev/blood) returned live public results without a key. Anthropic, OpenAI,
Gemini, OpenRouter, Brave and Tavily services and paid [Context.dev](https://link.context.dev/blood) access
were not tested live. No cloud model credentials, AI logins or real
accounts were used. See [tests and measurements](../tests/agent/README.md).
