# Test the docs

From a trusted checkout, with the build and tests/usecases prerequisites, curl,
Node 24, Python 3.12 with venv, Poppler (pdftotext) and the CLI clients
from the MCP quickstart (`claude`, `codex` and `cursor-agent` on PATH):

    python3 -m venv /tmp/bb-docs-venv
    . /tmp/bb-docs-venv/bin/activate
    timeout 120 pip install selenium==4.55.0
    timeout 120 npm ci --prefix tests/cdp --ignore-scripts --no-audit --no-fund
    timeout 120 tests/docs/sdk
    timeout 1700 tests/docs/run

This executes code from the checkout. The default run executes the install page
first with a temporary PREFIX, then puts that build on PATH. The installer uses
your Blood toolchain/cache as usual. For a faster editing loop only, pass
`--bin /absolute/path/to/blood-browser` to skip the install page.
Add `--webdriver-only` to check just the Selenium and WebDriver pages
against a second binary. This uses the same fences and assertions.
Use `timeout 155 tests/docs/run --bin PATH --stress-contexts` for 80
runs of the unmodified Playwright storage-state guide, four at once.
This checks for a race when the client closes a restore tab immediately
after the write. It reports every miss rather than retrying failures.
To check the whole first-use path in a clean Ubuntu 24.04 container, run
`timeout 2200 tests/docs/clean` from a committed tree with Docker. It
archives HEAD without .git, runs the preflight, installs build prerequisites,
builds and checks the CLI and Selenium as a non-root user, then brings in
Node for the remaining client tests. Run cold builds one at a time: three
concurrent compiler processes exhausted memory on a 16 GiB machine.

Keep examples as plain, unindented sh, js or python fences. The test reads
the committed source, runs each block as a fresh shell, Node module or Python
program in that page's working directory, and checks outputs. The two
public openers use a local origin and explicit loopback access here.
The only text fences are generated usage windows, checked literally
against the executable's help, not counted as runnable commands.
Add an expectation in test.mjs for every new block;
server examples get their own loopback ports. The 30 examples in
docs/examples.md have independent assertions in tests/usecases/examples.mjs.

Use sentence case and plain Markdown in MDX. Leave typography and colour
to the app (apps/web/design/DESIGN.md). No Blood build belongs in the site
build. Only list working features in meta.json.

## Weekly live check (separate, opt-in)

With the dependencies above, a trusted checkout, the built executable and
loopback port 9222 free, run this once a week and after changing a public
sample:

    timeout 550 node tests/docs/live.mjs --bin /absolute/path/to/blood-browser

This is **not** part of tests/docs/run, clean, recheck or the website build.
It runs the actual public commands in order with no retries. It checks
the CLI's HTML, screenshot, title and extracted paragraph and link, the
Playwright, Puppeteer and Selenium examples, the registered MCP browser
through SDK tool calls (no model or account), and the Agent and Saved scripts
openers on example.com. It also checks the HTTP service welcome example
and the two example.org commands from agent and run help. Registrations
use disposable homes. No public page is saved in Git. For a focused run,
append `--only website` or `--only help`. On failure, check the named step against the real site before changing a
selector or assumption. Don't replace a content check with an exit-code test.

The offline inventory in public-inventory.mjs checks the executable examples
in the website docs, landing allowlist, docs/examples.md and the README.
New public destinations must be reviewed, not automatically visited. Local
fixtures, reserved .test literal origins, code that takes a URL from the
reader, links and syntax descriptions are not public-site commands. Keep
the offline page without a heading so a missing h1 can't silently pass.

## README and troubleshooting

`tests/docs/readme` reads README.md and runs every command in it word for word in a clean Ubuntu 24.04 container: the install line, each row of
the command table, the servers, the one-line changes for Playwright, Puppeteer and Selenium (inside a script like the ones people have), the full scripts
with the file names and commands of the text, HTTP, MCP and `docker run`, and at the same time, in a second container, the build from source. A block or a command in the text that no check uses
fails the test. It looks at the pages, pictures and files they make. Compose and the agent's first task, which the README only links to, are taken from
their pages. It needs Docker, a GitHub login, 20 GB of memory and free ports 9222 and 9223, and it fetches what `main` and the latest release hold, so
run it after a push. `BUILD=no` leaves out the build, `UNIT_TESTS=1` runs the unit tests on top of it, with only the fonts the README names. One line is
only compared: the install line for a public repository. `tests/docs/oneline public` runs it against a stand-in for GitHub.

In about/troubleshooting.mdx the first command is a successful diagnostic.
Follow each subsequent shell block with its exact `Exit N:` line and
message in backticks. The suite requires that exit code, exact stderr and
no stdout. The migration client runs against Blood Browser in the normal
docs suite and unchanged against Chrome in the static export check.

## Ten newcomer jobs

With a local browser, run `timeout 90 tests/docs/run --bin PATH --shop-only`
for the five jobs from the shop guide. This starts the local site and
checks the MDX itself, including file contents. No account is needed.

For all ten, run `timeout 2100 tests/docs/docker` from the checkout on an
isolated Linux host with Docker, Node 24, tests/cdp dependencies, Python 3,
pdftotext and Chrome at /usr/bin/google-chrome. Use an ordinary user.
It builds the root Dockerfile, checks the runtime, copies its executable
out for jobs 1–9 and runs that same image behind a loopback proxy for job
10. The builder needs network access. The jobs use only local inputs.
The container uses Linux host networking and a temporary read-only token.

The other five cover an unchanged Playwright cart test in both browsers,
HAR replay with a zero-request check, following article links to Markdown,
one render returning three outputs, and authenticated Docker rendering.
Chrome is only the comparison for the cart test. For a local image already
built, use `timeout 200 node tests/docs/jobs.mjs --bin PATH --image TAG`.

## Regenerate the reference

Run `node tools/docs/reference.mjs --bin PATH --write` after building the
current checkout. Omit `--write` to check every generated byte. This also runs
in tests/docs/run. The generator reads the four help screens, the live
/openapi.json and the executable's reference JSON. It checks the environment
lookups and FailKind variants against source. The additional service errors
come from rejection sites. CDP has match arms rather than a registry, and
/json/protocol returns empty domains. `node tools/docs/methods.mjs` prints
the named dispatch table as JSON from those arms, including guards. The Classic dispatcher combines verb, session and
element suffix switches; `node tools/docs/driver.mjs` prints its paths and
BiDi commands. A handler isn't proof of complete behavior. Test actual calls in tests/cdp.

## Check the static export

After the web build, run
`timeout 600 node tests/docs/site.mjs --bin /path/to/blood-browser`.
The site must include this checkout's MDX. Pass `--web /path/to/apps/web`
for a separate build, `--chrome /path/to/chrome` for another Chrome location.
Uses the web app's loopback server and compares headings, code and table rows
(text and nonempty boxes) in Blood Browser with Chrome, page by page. Also
checks the title and exact fenced examples in each Markdown export. This is
a content check, not pixel parity. The website's own rendering test covers
pixel, layout and script differences.

## Recheck incoming main

Run `timeout 3300 tests/docs/recheck` with the Python environment above
active. This fetches main, tests a disposable merge with the current
committed HEAD, and stops on a conflict or failure. If the web app is
present, it also builds it, runs its UI tests and checks both the landing
samples and exported content with the just-installed browser. The landing
test runs in a disposable copy so a failure doesn't rewrite the web app’s
example allowlist. For a bounded foreground watch
use e.g. `timeout 10800 tests/docs/recheck 2` (two rounds, one hour
between them, skipping unchanged tips). No cron job, background service,
automatic conflict resolutions or pushes. Merge main explicitly before
making fixes. For a prebuilt static site use `tests/docs/run --web apps/web`.

## Results and release drafts

The same reference command builds the two About reports. Conformance uses
the recorded test262, WPT and client-suite tables in docs/CONFORMANCE.md
and independently totals tests/lab/html-wpt.csv. WebDriver and Selenium
use the complete tests/webdriver/RESULTS.md tables, with a second sum
over each suite's groups. Missing data fails the build of the reference
rather than reverting to an older partial run. It labels the revisions;
these are measured snapshots, not claims about the current binary. The
benchmark page reads raw.jsonl and gates.json in bench/results and shares
apps/web/lib/bench.ts for the reviewed final comparison. Pilot timing
never becomes a speed comparison. Run `node tests/docs/results.mjs` to
check malformed inputs, exclusions, contention and incomplete trials.
Nothing is measured or regenerated during a website build.

MCP setup always runs in fresh client homes, never in the current
profile. The clean-container check tests SDK examples in the image,
then runs all registration examples on the host against the same
executable. Use `timeout 150 python3 tests/docs/mcp-live.py --bin PATH`
to check just the MCP pages. The reference command also compares
`mcp --help` and the live SDK tool list with the MCP reference.

The saved-script guide starts the local shop on port 18371. Leave
that port free. Run `timeout 60 node tests/docs/scripts-live.mjs --bin PATH`
to check just this guide and the generated script API.

Run `timeout 90 node tests/docs/agent-live.mjs --bin PATH` for the
agent quickstart, task recording and command schema comparisons.
The agent examples use a scripted local provider, not a hosted account.

See tools/docs/outlines for release handoff notes. They are outside
the Fumadocs source tree by design. The export test checks that drafts
stay out of routes and the agent indexes. Promote a route only with a
working feature, real example checks, navigation and generated reference.

## Check an upcoming agent build

First install the SDK as above. Run
`timeout 350 tests/docs/agent-preview /absolute/path/to/blood-browser`.
This requires a build that supports --allow-origin, the same three
client CLIs as the normal check, and a free loopback port 18371. It
runs the agent, script and MCP examples, checks the access guide and
compares the generated agent, script and MCP pages with their staged
versions. Only --write updates the drafts; neither mode changes the
published site. See tools/docs/outlines/agent.md for promotion.

The command reference probes provider HTTP paths with a temporary
home and no inherited credentials. Its loopback receiver answers every
request with a deliberate error; recognition of a path is not a live
service test.
