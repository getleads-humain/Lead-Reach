# Packaging

- [install.ps1](../install.ps1) installs or updates the [Windows CLI](../docs/WINDOWS.md) for the current user.
- `../install.sh` installs the finished program, or builds it with `build`.
- `../Dockerfile` and `../compose.yaml` use the finished program. `source.Dockerfile` compiles.
- `docker-entrypoint.sh` starts the container: CDP and WebDriver, `api`, or any command.
- `release.sh PROGRAM OUT_DIR` makes a release's files: the packed program, SHA256SUMS and NOTICES.txt. Build the program
  with `./install.sh build` on Linux x86-64: that recipe puts often used functions together ([tools/order](../tools/order/README.md)),
  which saves about 7 MB for a server with one page. The program of 0.1.0 was built without it.
- `blood-browser.service` runs the HTTP service under systemd.
- `test-install.sh IMAGE` builds from source in a clean container.
- `glibc/`: the glibc 2.28 sysroot and link wrapper for Linux programs that run on Ubuntu 20.04, Debian 10, RHEL 8
  and newer; `systems.sh` tests a program on ten real systems, `compare.mjs` times two builds ([portability](PORTABILITY.md)).
- `npm/`: the npm packages (`pack.mjs`, never publishes) and their container tests (`test/test.sh`).
- `docker/`: the image `ghcr.io/context-dot-dev/blood-browser` from built programs: `build.sh`, `test.sh`.
- `mcp/` and `claude-plugin/`: `server.json` for the MCP registry, Cursor and VS Code install links, a Claude Code plugin.
- [MAC.md](MAC.md): the Mac program's signature, notarization, and building it on a Mac by hand.
- Manual **Programs**, **Release archive** and **Docker image** runs build or test only.
  A manual **MCP registry** run retries the latest release using its tagged manifest.

## Publishing from main

A push to `main` in `context-dot-dev/blood-browser`, including a merged PR, starts
[Publish](../.github/workflows/publish.yml). Pull requests and forks only run checks.
GitHub runs one release at a time. If several merges arrive during a build, GitHub keeps the newest
pending run, which includes the earlier merges.

The workflow increments the patch of the latest stable GitHub release. For example, after `v0.1.1` it builds
`0.1.2`. It stamps the CLI, Blood package and MCP version in the build checkout. The tag points to the
merged commit and there is no version commit on `main`. To reproduce a tagged binary from source, run
`node packaging/version.mjs stamp 0.1.2` in a disposable checkout of that tag before building.

1. CI, four platform builds, unit and smoke tests, checksum verification, npm packing and an offline
   launcher test must pass before the workflow creates the GitHub release. This updates `install.sh` and `install.ps1` downloads.
2. npm receives the four platform packages, starting with Windows, before the launcher. The workflow verifies their integrity
   against the public registry. The MCP publisher waits for that exact npm version.
3. In parallel with npm, Docker tests both Linux platforms from the GitHub release and pushes the version
   and `latest` tags to `ghcr.io/context-dot-dev/blood-browser`.

### Maintainer setup

Keep `main` protected and review workflow and packaging changes as release code. Restrict the GitHub
Actions environment `npm` to the `main` **branch**. In npm settings for each package below, configure
GitHub Actions as a trusted publisher with repository `context-dot-dev/blood-browser`, workflow filename
`publish.yml`, environment `npm` and **Allow npm publish**. No separate dist-tag permission is needed. Complete the first publish before the validation deadline shown by npm.

- `@context-dot-dev/blood-browser`
- `@context-dot-dev/blood-browser-linux-x64`
- `@context-dot-dev/blood-browser-linux-arm64`
- `@context-dot-dev/blood-browser-darwin-arm64`
- `@context-dot-dev/blood-browser-win32-x64`

npm and the MCP registry use GitHub OIDC. GitHub Releases and GHCR use the job's GitHub token.
Keep the repository's write access to the linked GHCR package. No long-lived registry secrets are needed.

### Recovery

In the affected **Publish** run choose **Re-run failed jobs**. A full rerun of the current release
reuses its GitHub binaries. Only identical npm tarballs and identical active MCP versions can be skipped.
If a newer release is already live, retry that release or merge a fix. Never move an old tag to a new commit.
Run `node --test packaging/publish.test.mjs` to exercise version selection and retries offline.

## Building

Targets: macOS 15+ on Apple silicon and Linux (glibc, x86-64-v3 or
Armv8.2 with dot product). See [portability](PORTABILITY.md) for what has
actually been run. From a clone, as the user who will run the browser:

```sh
./install.sh doctor                # preflight; prints commands for missing packages
./install.sh build                 # or build --prefix /some/directory
export PATH="$HOME/.local/bin:$PATH"
blood-browser doctor
blood-browser --help
blood-browser serve --help
./install.sh build update          # git pull --ff-only on this branch, then build again
./install.sh uninstall             # removes only the executable
```

All take the same optional `--prefix DIR` (or `PREFIX`); the file is
`DIR/bin/blood-browser`. A failed build leaves the previous program in place.
The build downloads Blood and first-party sources from GitHub. A fresh Linux
install with at least eight available CPUs skips saving incremental build
state. Smaller machines keep the normal cache: our four-CPU tests took longer
without it. Use `BLOOD_QUERY_V2_COLD=0` to keep the cache or
`BLOOD_QUERY_V2_COLD=1` for a disposable build. An existing local object store
or an explicit `BLOOD_OBJ_CACHE` also keeps ordinary cache behavior unless you
override it. With eight available CPUs and enough memory on Linux,
`BLOOD_JOBS=8 ./install.sh build` can use all eight for compilation instead of
Clang's conservative default. [Build measurements](../tests/buildtime/README.md).

Prerequisites include Clang 16+, git, curl, a CA store and fonts:

- Apple silicon: `xcode-select --install` (current Command Line Tools).
- Ubuntu 24.04: `sudo apt-get install clang-18 lld-18 curl git ca-certificates fonts-liberation`.
- Ubuntu 22.04: `sudo apt-get install curl git ca-certificates fonts-liberation`,
  then review and run `sudo sh packaging/jammy-llvm.sh` (adds the signed
  apt.llvm.org Jammy repository for Clang 18).
- Debian 12: `sudo apt-get install clang-16 lld-16 curl git ca-certificates fonts-liberation`.
- Fedora: `sudo dnf install clang lld curl git ca-certificates liberation-fonts-all tar gzip findutils`.

This uses the workspace toolchain pin and lockfile. If Blood isn't available
at that version the script verifies the pinned installer, which checks the
release archive and installs under ~/.blood. Builds are release builds.

## CLI

```sh
blood-browser text --html '<h1>Hello</h1>'
blood-browser screenshot localhost:8000 --viewport 800x600 --scale 2 -o shot.png
blood-browser markdown -j 2 localhost:8000/a localhost:8000/b -o 'page-{n}.md'
blood-browser eval localhost:8000 --script 'document.title' --json
```

Rendering commands call the engine's `app.render`. Until a feature lands there,
the CLI reports unsupported (exit 6) and HTTP returns 501. No substitute renderer
is built into the release. A single URL runs directly; batches use the same
worker pool as the service. In batches use --script/--spec explicitly, since
in their absence the last positional operand after a URL is source/spec.
`--urls-file` reads more URLs from a text file, one per line, or from stdin with `-`.
The ordered JSON Lines output has one object per URL, even on failure. Use
`--cookie-file` for Netscape files, JSON name/value objects, JSON arrays of
cookie objects or simple name=value lines. Avoid putting secrets in argv.

File output stages privately and renames into place. For power-loss durability
use `--sync` to flush each output file and parent directory before returning.
`--timings` adds microseconds to the JSON envelope: single-URL `cli setup`
covers command parsing and job preparation, outside the renderer's `total`.

## HTTP

```sh
blood-browser serve --workers 4 --queue 64
# In another terminal on the server:
curl -fsS http://127.0.0.1:9222/ready
curl -fsS http://127.0.0.1:9222/openapi.json
curl -fsSG http://127.0.0.1:9222/v1/text --data-urlencode 'html=<p>Hello</p>'
curl -fsS http://127.0.0.1:9222/v1/screenshot -H 'Content-Type: application/json' \
  -d '{"html":"<h1>Hello</h1>","viewport":{"width":640,"height":480}}' -o shot.png
```

Port 9222 is familiar to browser automation users. This is a REST API, not a
CDP websocket. GET takes query parameters (repeat header and cookie); POST
takes JSON. Don't put secrets in query strings. Page responses default to
native data. Request `Accept: application/json` or `json:true` for a JSON
envelope with `data`, `content` or `base64`. The response status reports the
render operation; the envelope's status reports the document's HTTP status.
Use X-Request-Id to correlate with stderr JSON logs. Errors have
`error.code`, `error.message` and `request_id`. Readiness means there's room to
accept work. A full queue returns 429. SIGTERM stops admission and drains for
up to ten seconds.

The default bind is 127.0.0.1. On shared machines use a bearer token even
on loopback: `--token-file PATH` (restrict permissions) or BLOOD_BROWSER_TOKEN.
Send `Authorization: Bearer …` on **all** endpoints. Every other listen address
requires a token. The service itself speaks cleartext HTTP, so use a trusted
private transport for remote access. Authenticated mode disables
private destinations and per-job proxies unless --allow-private-networks is set.
HTTP never permits file: jobs. Private address checks run at connection time
in netio, including for redirects and subresources. Unnamed jobs start fresh.
To retain cookies across requests, send a high-entropy secret `session` name
in the JSON body. Anyone with service access and that name can use the jar.
Cookies and bounded HTTP cache snapshots follow a session. Compatible
sessions can also reuse idle connections, TLS and DNS state, parsed CSS
and decoded fonts on the same worker. Page storage and JS state never
persist. The service supports up to 64
in-memory jars, 256 KiB serialized each; names expire after 15 minutes idle.
Use one request at a time per name (409 if busy). Sessions don't survive
a service restart.

By default `serve` starts one warm worker per online CPU (up to 8).
On Linux, if network jobs stall while requests queue, extra isolated
processes may run, up to three times that count in total. For a fixed
memory budget, set `--workers N` to cap the pool at N. To allow limited
growth specify both `--workers N --in-flight M` (N ≤ M ≤ 64).
`--cold-workers` restores the previous defaults: four fixed workers,
fresh network tasks and buffered responses.

The parent bounds bodies and results, and monitors worker RSS via Linux
procfs or Darwin proc_pidinfo (at most 50 ms between scheduled samples
while busy, plus completion). Only Linux uses a higher RLIMIT_DATA as a
backstop. Neither OS provides an exact RSS ceiling here. Size the
machine for the number of workers, limits and buffered results. Keep the
service private: Blood is pre-alpha, its TLS is unaudited, and process
separation isn't an OS sandbox for hostile multi-tenant use.

## Running as a service on Linux

Install the binary in /usr/local/bin and copy packaging/blood-browser.service
to /etc/systemd/system/. Then run `systemctl daemon-reload` and
`systemctl enable --now blood-browser` as root. The unit runs under a dynamic
user and fixes the pool at four workers and caps the entire group at 5 GiB. Adjust MemoryMax with worker count.
For credentials use a systemd LoadCredential and an ExecStart override with
`--token-file %d/token` rather than storing a token in the unit.

For Docker see the [README](../README.md#docker) and [the server guide](../apps/web/content/docs/server.mdx).

## Verification

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood pkg fetch
blood check
blood test pkg/app
blood build app.main -o /tmp/blood-browser
timeout 120 python3 tests/service/check.py /tmp/blood-browser --core
```

The last command requires HTML, Markdown, screenshots, text and links,
exercises the other URLs and reports engine 501s separately. Remove --core for the strict
suite that requires the complete engine. The test origin is local; private
stylesheet access is tested with the policy both on and off.
For deterministic controller tests while page features are in development:

```sh
tests/service/fixture.sh /tmp/service-fixture
timeout 120 python3 tests/service/check.py /tmp/service-fixture --fixture
```

This makes a temporary workspace with a Blood renderer double; it never
changes the checkout. The double echoes Job values to test CLI/API mapping,
returns binary bytes for framing tests and sleeps on delay_ms. The harness
checks all routes, keep-alive and pipelining, chunked input, authentication,
private addresses, slow uploads and downloads, overload, SIGKILL, deadlines,
memory, cancellation, recycling and draining. It times 200 connected clients
making five GETs each and reports the sum of RSS just afterward. The fixture
rate measures transport, **not** browser throughput.
