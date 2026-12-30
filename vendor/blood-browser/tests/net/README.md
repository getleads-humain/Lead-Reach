# Network proof

Run at repository root with the pinned Blood toolchain. The Python dependencies for the
loopback servers are `cryptography`, `h2`, `brotli` and `zstandard`. No Python is used
by the browser. The probe uses the same `net.with_io` and `net.Handle` as a page.

```sh
blood check
blood test pkg/net pkg/netio
blood build netprobe.main -o /tmp/net-release
timeout 200 python3 tests/net/local.py /tmp/net-release --bench 10000
```

All servers bind loopback on ephemeral ports. Temporary test CAs and keys are generated
locally. Each probe process has a timeout. The benchmark queues up to 64 uncached GETs
at a time, verifies every body, and measures start of dispatch to last completion in the
Blood process (no compilation or Python startup). The HTTP/1.1 fixture serves a five-byte
body on up to six keep-alive connections. The H2 fixture checks single-connection
multiplexing and a 17 MB body larger than either receive window.

**Separate, opt-in live check:** `timeout 200 python3 tests/net/sites.py /tmp/net-release`.
One HTTPS GET each to twelve public home pages, no redirects followed, no subresources,
no credentials, no private networks. Reports the negotiated protocol, status, decoded
size and elapsed time including process startup. This is a connectivity check, not an
assertion about the content or current status of any of these sites.

## Against Chrome

Three tools put the same question to our browser and to Chrome. All three print each case where Chrome gets
something and we don't, and exit with 1 then.

* `oddities.py BIN`: 423 answers that aren't quite as the standards want them, sent from raw bytes made here: HTTP/1.1
  heads, lengths, chunks and codings, HTTP/2 frames, redirects, what another origin may load without CORS, and
  `Set-Cookie` lines. What Chrome made of each is in `oddities.json` (`oddities.py google-chrome --write` asks it again).
  Where we differ on purpose, `KEPT` says why.
* `tlsodd.py BIN google-chrome`: one OpenSSL server for each version, cipher, group, key type and record layout.
* `live.py`: every request of real pages, with its outcome, by us and by Chrome. One visit per site and browser, ever;
  only where robots.txt allows it; a pause between visits; no logins. The list of sites and the records stay on the
  machine that made them, and only totals are written down here. Our `Network.loadingFailed` has a `detail` with the
  real reason, which this tool sorts by.

What we don't speak, though Chrome still does: TLS 1.2 with CBC and SHA-1 (`ECDHE-RSA-AES*-SHA`, `AES*-SHA`) and RSA
keys under 2048 bits. Blood has no AES-CBC, and in some 1,790 handshakes of Chrome's with live sites none used it. Two
used RSA key transport with AES-GCM, which is why we have that. HTTP/3 isn't there either; sites offer it beside HTTP/2, never alone.

## Decisions and limits

* HTTP/2 is a client of our own (`pkg/netio/h2.blood`) over the `http` package's header compression. That package's
  connection is written for servers and refuses answers which the web is full of, first of all a 204 with
  `content-length: 0`.
* A server that forgets its intermediate certificate works when the certificate names its address
  (`pkg/netio/issuer.blood`): fetched once, never trusted by itself.

* The `net` namespace crosses two packages. Put message types and pure interchange
  helpers in `pkg/net`; the worker and any dependency needing authority belong in
  `pkg/netio`. Blood 0.0.21 makes private companion methods file-local, so methods
  used across worker files need `pub`. The app and probe use only the entry points.
* The page thread captures host paths before the fork because Env is not shareable.
  The worker reads fontconfig directory/include elements and XDG paths on Linux, and
  system, local and user font directories on macOS. It does not interpret arbitrary
  fontconfig XML rules. It lists files; the engine selects the formats it can index.
  The small named profile cache uses atomic whole-file replacement.
* DNS uses hosts and resolv.conf plus connected UDP sockets (A and AAAA, TTL cache,
  search list, short grace period); not NSS, mDNS or TCP fallback. A configured
  proxy is trusted infrastructure. With private access disabled the target must
  resolve publicly here too. A proxy resolving the name again must enforce the
  same policy itself; the client cannot observe the proxy's actual upstream address.
* Both TLS versions use the negotiated client from `pkg/tls12` on top of `tls`
  verification primitives. The connection loop only passes bytes through `net.Tls`.
  These packages are unaudited. No retry with verification disabled.
* Brotli, Zstandard and deflate are whole-body decoders. Gzip and identity can emit
  Data incrementally. Incomplete non-document bodies fail; a document may display
  a partial load but it is never cached. Opaque is a flag for the engine: non-script
  consumers such as images still need the bytes.
* Cache complete GET 200s with explicit freshness or validators. Keep variants in
  memory; optional disk storage keeps one variant per URL and is off for private
  network restrictions, insecure TLS, cookies, authorization and private responses.
  Use a private, caller-managed directory; disk files have no background eviction.
* Regenerate the packed Mozilla public suffix rules with `python3 tests/net/psl.py`
  from the installed publicsuffix list or pass a local list file. Netscape cookie
  files have no SameSite field; the JSON representation preserves all Cookie fields.

## Observations on this Linux worker (2026-12-24 UTC)

* Release probe at `ee4500b`: 104/104 loopback checks passed. The bench command
  above completed 10,000 GETs with six connections, no failures, in
  1,126,214,947 ns (8,879 requests/s). This includes the Python fixture and is
  not a remote throughput estimate. ListFonts and unique fontconfig file paths
  both counted 167; the page filters unsupported formats before indexing.
* `blood build app.main --dev -o /tmp/net-app` and
  `node tests/smoke/smoke.mjs /tmp/net-app`: 24 passed, 0 failed.
* One live run at `4e314d9`, before the subsequent rebases, with the command above.
  No retries or redirect following. Timings include process startup:

| Host | Protocol | Status | ms |
| --- | --- | ---: | ---: |
| example.com | h2 | 200 | 32 |
| www.iana.org | h2 | 200 | 33 |
| www.w3.org | h2 | 200 | 43 |
| www.wikipedia.org | h2 | 200 | 92 |
| www.mozilla.org | h2 | 302 | 91 |
| www.python.org | h2 | 200 | 35 |
| www.debian.org | h2 | 200 | 271 |
| www.gnu.org | http/1.1 | 200 | 392 |
| www.rust-lang.org | h2 | 301 | 38 |
| github.com | h2 | 200 | 88 |
| www.cloudflare.com | h2 | 200 | 99 |
| www.google.com | h2 | 200 | 161 |
