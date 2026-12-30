# User tasks

Exercise the release executable, not an engine adapter. From the repository root on Linux,
with Node 22+, OpenSSL, ImageMagick (convert), and Blood on PATH:

```sh
timeout 900 blood build app.main -o /tmp/blood-browser
timeout 180 tests/usecases/run --bin /tmp/blood-browser --report /tmp/cases.json
tests/usecases/run --bin /tmp/blood-browser --jobs 4 --shard 2/5 --match '^charset/'
tests/usecases/run --list
```

With no `--bin`, uses `blood-browser` on PATH. The lab shard function hashes stable case IDs
(1-based); apply `--match` to an ID, not to its ephemeral port. One service with up to 8
workers by default. Exit 1 for any failed task; no retries, expected-failure list or
network outside the machine. The JSON report records every selected ID and individual
failure traces, not just the first eight printed. Run the entire suite when reporting rates.

Each generator registers named callbacks with independently specified results. E.g.
`charset/Big5/chunked/html` encodes a known string as Big5 in HTML, serves it in
three-byte chunks and compares the serialized heading byte for byte. H2 has no HTTP/1
fallback; its local lab leaf is accepted explicitly. This is coverage of user workflows,
not a count of pages on the web or an estimate of standards conformance.

## What is checked

- Four localized shops, SSR and script-disabled fallback as well as synchronous,
  microtask and timer rendering. GET/query, POST, literal, percent/base64 data URLs,
  and CLI file URLs. The data model drives whole JSON values (including missing fields
  and numeric conversions), untrimmed text, markup and CSV with quoting and CRLF.
- Integer-edged CSS scenes, checked at **every** decoded RGBA pixel. The JPEG controls
  use MCU-aligned neutral blocks: no fuzzy image comparison. Bundles check the exact set
  of keys and all their contents after the same actions. PDF checks use Poppler to read
  page geometry and searchable text independently.
- Local hosts and certificates from `tests/lab`. Proxy cases check the proxy log too:
  absolute URL vs CONNECT, named vs numeric SOCKS destination and authentication.
  Bypasses have a proxy that would reject the request. The streaming origin withholds
  the tail until page JS reads the prefix and sends an acknowledgement.
- Upload uses the public **evaluate action** to place a byte-backed File on an input
  using DataTransfer. The page submits it; the server checks the multipart bytes.
  Not a native file-picker action, and no server-local path. The login case checks
  HttpOnly handling, isolation, revisit and logout. Another task holds an origin
  response open while testing same-session conflict, without a timing guess.
- Errors require the documented status, code, message and request ID match, or exit
  status and exact stderr. Origin HTTP error pages are distinct from service errors.
- [Examples](../../docs/examples.md) are data, not a second hand-written copy.
  Regenerate with `node tests/usecases/examples.mjs > docs/examples.md`; the runner
  checks the committed text, executes the displayed commands under `/bin/sh` with
  the test binary on PATH and BB set to its own service URL, and inspects stdout/files.

No npm packages or downloads. Full runs also need curl (examples), pdfinfo and
pdftotext (poppler-utils). Missing helpers are errors, never skips. The script
creates a disposable workspace, a separate lab CA per invocation and random loopback
ports, so shards can run simultaneously. Set a shell timeout on the whole run as
above; each browser invocation and HTTP request has its own watchdog.
