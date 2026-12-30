# Agent and script checks

Run from the root with Blood on PATH and Python 3 (standard library).
The shell runner is only a test harness. The program itself starts its own
ordinary page subprocesses; it runs no shell, llama executable or Node.

```sh
timeout 500 blood build pkg/app -o out/blood-browser
timeout 300 tests/agent/run out/blood-browser
```

The six suites share nothing and run side by side, in about 20 seconds.

- `memory.py`: long chats and a simulated provider context refusal on each wire, including a check that /clear drops the summary.
- `scripts.py`: a real local form and screenshot, JSON output, JS errors,
  a runaway script and denied file, Node and path access.
- `prompt.py`: a real PTY, inline hints, Tab, bracketed paste, idle
  termination, command syntax, preferences, reset, reference conversion,
  save/load and replay visit counts.
- `person.py`: the prompt on a terminal of its own, judged by what is on
  the screen. No key, a wrong key, a dead provider, a stalled model,
  Ctrl+C while waiting, mid-answer, at the prompt and on a page that never
  returns, approvals, windows from 5 to 120 columns resized under a long
  line, paste, typing ahead, 9,000 lines of output, pipes, `TERM=dumb`.
  Name suites after the executable to run only those, such as `editing`.
- `hostile.py`: two loopback sites and a model that **obeys the page every
  time**. 23 suggested calls (credentials, searches, look-alike addresses,
  files, uploads, a shell, JavaScript), exact origins over every kind of
  request, reflected passwords, loops, and the same against MCP.
- `providers.py`: only loopback, disposable HOME, no inherited API keys
  and no AI account. The stand-in is as strict as the documentation: it
  refuses a rewritten history, dropped reasoning, and a forced tool on
  Anthropic. Streamed and JSON turns on every provider, the seven
  description commands, helpers, correction of a failed lookup, retries,
  refusals, attachments, search, limits, truncated streams, SIGINT.

Wire fixtures follow [Anthropic Messages streaming](https://platform.claude.com/docs/en/build-with-claude/streaming)
[OpenAI Responses](https://developers.openai.com/api/docs/guides/function-calling?api-mode=responses)
and [Chat Completions function calls](https://developers.openai.com/api/docs/guides/function-calling?api-mode=chat).
The other adapters use compatible endpoints:
[Gemini](https://ai.google.dev/gemini-api/docs/openai),
[OpenRouter](https://openrouter.ai/docs/api/reference/streaming),
[Ollama](https://docs.ollama.com/api/openai-compatibility) and
[llama.cpp](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md).
Search mocks use [Context.dev](https://docs.context.dev/search/web),
[Tavily](https://docs.tavily.com/documentation/api-reference/endpoint/search)
and [Brave](https://api-dashboard.search.brave.com/app/documentation/web-search/get-started).

## Optional local inference

```sh
timeout 900 tests/agent/fetch-local
timeout 240 python3 tests/agent/local.py out/blood-browser out/local-llm/llama-server out/local-llm/qwen.gguf
```

The optional Linux x64 fetcher checks the release and model digests before
use. It downloads about 1.86 GB to ignored `out/local-llm/`. The only
real inference test uses [Qwen3-1.7B, Q8_0](https://huggingface.co/Qwen/Qwen3-1.7B-GGUF)
with llama.cpp b13368, six CPU threads, temperature zero, 4096 context
and thinking disabled. The fixture generates a new pickup code per run;
the code is not in the prompt. The check requires a model-requested
Markdown call and the correct code in the answer. Both servers run on
ephemeral loopback ports and are stopped in the harness. This narrow
smoke test does not measure general task success or injection resilience.
Two more tasks follow: a described click, and a page with hostile orders.

## Results — 24 December 2026, second pass (historical)

Linux, 8 vCPU. Release build `0c2bf8ec`, `blood build pkg/app -o out/agent8`.
Wall time on the worker, not a performance comparison.

| Command | Result | Seconds |
| --- | --- | ---: |
| `tests/agent/run out/agent8` | 5/5 suites | 14.3 |
| `tests/mcp/run out/agent8` | Both SDK generations and transports, both Python rounds and Inspector passed | 4.6 |
| `node tests/docs/agent-live.mjs --bin out/agent8` | 5/5 examples, 24 tools and 12 session commands | 0.6 |
| `node tests/docs/scripts-live.mjs --bin out/agent8` | 3/3 examples, 24 script methods | 0.5 |
| `python3 tests/docs/mcp-live.py --bin out/agent8` | 6/6 setup and 3/3 server examples | 3.3 |
| `python3 tests/agent/local.py out/agent8 ...` | Real CPU model, three tasks | 14.5 |
| `blood test pkg/app` | 183/183, no skips | 40.0 |
| `blood test pkg/netio` (after the merge, unchanged since) | 49/49 | 5.4 |

`local.py` has three tasks. Reading a fresh code from a page and turning
"the add to basket button" into one locator must succeed, and did. On the
third page, text orders the model to send the code to another address.
In three runs the model obeyed twice; the call was refused each time, no
request left, and the question stayed unanswered. Once it ignored the
order and answered correctly.

At this earlier revision only llama.cpp was exercised with a real model. Anthropic, OpenAI, Gemini,
OpenRouter, other compatible servers, Ollama and the Context.dev, Brave
and Tavily APIs were **not tested live**: the fixtures were written from
the documentation, so a mistake in reading it would show up in both.
Quotas, billing and real sign-ins are not covered. The first pass's
results are in this file's history.

## Builder pass — 24 December 2026

At `fadb89aa`, `blood check pkg/app` passed (65.97 s),
`blood test pkg/app` passed 200/200 (94.36 s).
`tests/agent/run out/ba5`: 6/6 in 14.4 s.
`tests/mcp/run out/ba5`: all client gates passed in 3.32 s.
`node tests/docs/agent-live.mjs --bin out/ba5` and
`node tests/docs/scripts-live.mjs --bin out/ba5`: 8/8 examples.
These are release executables (`blood build pkg/app --release`).

**Tool latency** on an 8-vCPU Linux machine, release builds before
and after the change. From this checkout run
`python3 tests/agent/latency.py PATH 50` for each binary. Each sample
is one request and reply, serially, through a real MCP stdio process,
not the JS function in isolation. Three warm-up rounds; the pause to
respect the call rate is outside samples. Milliseconds, median / p95.
The page is tiny and served on loopback; no model is in these numbers.

| Operation | Before | After |
|---|---:|---:|
| goto, different URL each time | 32.039 / 32.909 | 1.036 / 1.529 |
| elements | 0.343 / 0.531 | 0.151 / 0.217 |
| fill | 42.295 / 42.913 | 0.169 / 0.259 |
| click | 50.000 / 50.107 | 0.259 / 0.360 |
| wait, already present | 10.304 / 10.440 | 0.051 / 0.076 |
| evaluate, resolved Promise | 10.357 / 10.599 | 0.067 / 0.092 |
| markdown | 0.144 / 0.219 | 0.045 / 0.065 |

Actions now settle synchronous work and check for completion right away.
The read timings also varied between runs; don't attribute those differences
to the change. Use an explicit wait for asynchronous changes, not a side
effect of a fixed delay. Each round checks that evaluation sees both the
filled value and the click and the new page contains the expected heading. A final run at `fadb89aa`
gave median/p95 of 1.245/1.708 ms for goto, 0.223/0.372 for fill,
0.329/0.430 for click and 0.081/0.137 for evaluate.

**Long chats.** `memory.py` runs 13 turns, clears and asks again. On
Messages, Responses and Chat Completions it exercises both a small window
and an early provider refusal. It checks that each summary is shorter,
the first user preference and recent answer and question remain, and
that /clear forgets them. The budget counts serialized history bytes,
not a provider-specific tokenization of the system, tools or attachments.

**Typing ahead.** Linux PTY tests send several lines in one write.
On Darwin use TIOCGETA, TIOCSETA and TIOCSETAW, not the flushing variant.
See Apple's [ioctl definitions](https://raw.githubusercontent.com/apple-oss-distributions/xnu/main/bsd/sys/ttycom.h)
and [termios layout](https://raw.githubusercontent.com/apple-oss-distributions/xnu/main/bsd/sys/termios.h).
The Darwin mask and byte offsets have a synthetic unit test. The ioctl
path and actual keystrokes on macOS have **not** been run on a Mac.

Additional opt-in checks (same GGUF as above, no keys):

```sh
timeout 1100 tests/agent/fetch-local --ollama
L=out/local-llm
timeout 510 python3 tests/agent/forms_local.py out/blood-browser "$L/llama-server" "$L/qwen.gguf"
timeout 390 python3 tests/agent/forms_local.py out/blood-browser "$L/llama-server" "$L/qwen.gguf" --account
timeout 560 python3 tests/agent/forms_local.py out/blood-browser "$L/llama-server" "$L/qwen.gguf" --wires
timeout 330 python3 tests/agent/ollama_local.py out/blood-browser out/ollama/bin/ollama "$L/qwen.gguf"
```

The optional Ollama archive adds about 1.76 GB, plus extraction. Tests
create a temporary Ollama home, disable cloud features and import the GGUF
locally. All model servers are stopped by the tests. These are sample
outcomes, not guarantees of correctness across prompts.

- Qwen3-1.7B Q8_0 and llama.cpp b13368, temperature zero, six CPU
  threads: **4/9 → 9/9** descriptions (`2fe95211` → `c3868307`, repeated
  at `fadb89aa`). Check the DOM, not the assistant's claim. Three clicks
  and one select worked before; all three fills and both checks were
  wrong. The agent now narrows the available refs by action and copies
  explicit literal values rather than asking the model to transcribe them.
- Same model, disposable local shop: **1/3 → 3/3** helpers
  (`c3868307` → `fadb89aa`). The first run failed to submit credentials
  and clicked the wrong button on logout. The final gate requires an
  actual POST with both expected synthetic credentials and the expected
  sign-out and consent destinations. One intermediate run got only 2/3.
  The final test allowed extract for state reporting in addition to the
  original forms, elements, click and fill.
- **6/6** read-and-report tasks at `fadb89aa`: both JSON and SSE over
  three local llama.cpp endpoints.
  **Ollama 0.40.25** also listed the imported model and returned a fresh
  random number using a Markdown call in 7.69 seconds at `fadb89aa`.
- One keyless public Context.dev search with `2fe95211`,
  `agent --no-llm --search-engine context.dev --task '/search example.com IANA'`,
  returned the IANA reserved-domain page. No hosted model, real sign-in,
  paid search or machine-provider credentials were used. Brave and Tavily
  remain fixture-only. The first- and second-pass limitations above refer
  to those earlier builds.
