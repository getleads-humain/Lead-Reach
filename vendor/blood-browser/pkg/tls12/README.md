# tls12

**Unaudited. Not for production.** This includes the underlying Blood TLS and crypto code.
This is a browser client for TLS 1.2 and 1.3. Only the probe and test tools open sockets.
The package itself has no host-service calls. Its manifest allows `.Fs` because its
first-party `tls` dependency also supplies the system trust store.

## Contract with net

[api.blood](api.blood) is the interface used by [net.Tls](../netio/tls.blood).
Keep one `Client` per I/O thread and trust policy. It owns the roots and an in-memory
ticket cache. Give `Conn.new` the URL's ASCII host (no IPv6 brackets), ALPN preferences,
32 **fresh random bytes per connection** and Unix seconds. Never clone a live connection.

- Flush `wire` after construction, after every `receive` (including failure and close),
  and after `send` or `close`. All outputs append. The caller handles short writes.
- Pass each socket read once to `receive`, with the same client. No need to align records.
  Only send application bytes at `Open`, after the peer's Finished. Check `alpn()` then;
  an empty string means no protocol was selected. `send` returns false on failure.
- A single read can bring both data and a close. On transport EOF call `eof()`;
  a handshake cut short fails, and after the handshake `truncated()` distinguishes EOF
  without close_notify. Check HTTP framing before accepting a body. Use `close` to
  shut down and clear active keys. Key erasure is best effort, not a guarantee about
  copies or an object dropped without close.
- `error().kind.is_certificate()` maps to the network thread's Certificate error.
  Validation uses `tls.verify_server_chain` with the supplied roots, time and DNS or IP
  identity. No CN fallback or revocation checking. Diagnostics distinguish expiry,
  not-yet-valid, name mismatch, self-issued leaf and unknown issuer. A missing issuer
  with an HTTP caIssuers hint is reported as `MissingIntermediate`. Without that hint
  a missing issuer and an unknown root can be indistinguishable. No automatic fetch:
  the URL is untrusted. `Client.add_intermediate` takes DER or PEM as **candidates**,
  never as roots. Retry on a new connection. `insecure` skips trust, name and time
  checks, not key parsing, handshake signatures or Finished, and disables tickets.

## Protocol decisions

Blood's `tls.TlsHandshake` has private linear state. Its first step generates its own
TLS 1.3 ClientHello and transcript; there is no entry point for an external hello.
So we implement both client flights here using Blood primitives. One ClientHello
offers both versions, with an X25519 share. No retry on an unauthenticated version
alert, extra TCP connection or fallback to an older protocol. A TLS 1.3 HelloRetryRequest
can change the share or supply a cookie once on the same connection.

- ECDHE X25519, P-256 or P-384. TLS 1.2 ECDHE_RSA and ECDHE_ECDSA with AES-128-GCM,
  AES-256-GCM and ChaCha20-Poly1305; TLS 1.3 has the corresponding three AEAD suites.
  RSA PKCS#1 handshake signatures are 1.2 only. RSA-PSS, P-256/P-384 ECDSA and Ed25519
  are supported. SNI for DNS names, ALPN and downgrade sentinels. No RSA key transport,
  compression, TLS 1.0/1.1 or CBC. The public sample showed no need for CBC, so there
  is no CBC padding or MAC path.
- TLS 1.2 offers extended master secret and empty renegotiation_info, checks any response
  and refuses renegotiation with no_renegotiation. A full handshake with a server missing
  either extension is allowed. Only EMS sessions can resume. TLS 1.3 resumption uses
  single-use tickets with fresh DHE. No 0-RTT or client credentials. An optional
  certificate request gets an empty list.
- At most 256 tickets, six per host, capped at a week and the leaf expiry. Cache keys
  are host names, not ports or browser profiles; isolate clients or disable resumption
  where stronger separation is required. `forget_sessions` clears the cache.
- Limits: 16 KiB plaintext records, 128 KiB handshake bodies, 32 certificates, 64
  consecutive idle messages. TLS 1.3 requests rotation after 2²³ incoming records
  and rotates before sending more application data at that threshold. Hard stop at
  2²⁴ records per key; use a new connection for TLS 1.2. The caller supplies deadlines.

## Reproduce from the repository root

Blood 0.0.21, OpenSSL 3.0.13, Linux x86-64, 8 vCPUs (AMD EPYC). The following are
local, apart from fetching any missing locked packages.

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood pkg fetch
blood check
blood lint pkg/tls12
blood test pkg/tls12
blood test pkg/tls12 --release
blood test pkg/tls12/fuzz_tests.blood --release --seeds 0:4096
blood test pkg/netio
blood build tls12.probe.main -o /tmp/bb-tls12-probe
python3 pkg/tls12/tools/matrix.py /tmp/bb-tls12-probe
python3 pkg/tls12/tools/bench.py /tmp/bb-tls12-probe
```

29/29 package tests, 14/14 netio tests, zero package lint findings. Four fuzz tests
× 4,096 seeds passed without a trap: arbitrary streams, mutations and truncations of
recorded flights, framed messages and DER, and protected post-handshake controls.
This is sampled coverage, not proof for all inputs.

177/177 OpenSSL cases matched expectations, including expected refusals. The matrix
makes a temporary CA and runs loopback `s_server` instances. It crosses all groups
and suites with RSA-2048, RSA-4096, P-256, P-384 and Ed25519 leaves, exercises servers
offering either or both versions, SNI selection, ALPN, resumption, split reads,
missing intermediates and bad certificates. It also checks refusal of obsolete
versions and CBC-only servers. RSA key transport with AES-GCM is offered last (a large ad
exchange speaks nothing else): the secret we send is only as safe as the server's key stays secret, and
its encryption is not constant-time. An additional netprobe smoke run
in a temporary workspace with the test root in `net.Config.ca_files` returned HTTP 200
on both versions for a loopback IP SAN and Certificate errors for a mismatched SAN.

`tools/record.py /tmp/bb-tls12-probe` (run with Python 3) emits new replay fixtures
for [recorded_tests.blood](recorded_tests.blood). They contain only test server
bytes and a test CA certificate. The probe's deterministic `--record` mode is for
loopback tests only. Use a temporary output file and check the command succeeded
before replacing fixtures. Normal connections use OS randomness.

### Release measurements

Medians from `bench.py`, serial loopback, RSA-2048 leaf, X25519, one warmup pair
then 11 full + 11 resumed connections per row. Handshake is elapsed microseconds
from Conn construction through Open and flushing the final flight, excluding TCP,
root loading and random seed acquisition. Bulk is decimal MB/s for an 8 MiB HTTP
response divided by time inside the receive loop after sending the GET (including
record handling, copies and any tickets, not socket waits). Not network throughput.

| TLS | AEAD | Full µs | Resumed µs | Bulk MB/s |
|---|---|---:|---:|---:|
| 1.2 | AES-128-GCM | 722 | 121 | 6126 |
| 1.2 | AES-256-GCM | 781 | 167 | 5186 |
| 1.2 | ChaCha20-Poly1305 | 749 | 145 | 3363.5 |
| 1.3 | AES-128-GCM | 780 | 385 | 5626 |
| 1.3 | AES-256-GCM | 827 | 340 | 4589.5 |
| 1.3 | ChaCha20-Poly1305 | 780 | 349 | 3298.5 |

### Public interoperability

The pre-handoff probe saved 80 results on this VM, before the final hardening.
No additional live requests were made to repeat them. 78 handshakes succeeded:
4 TLS 1.2, 74 TLS 1.3. The remaining two were a timeout (www.gov.pl) and an
unclassified setup error (www.aeat.es by elimination). No version was established
for either. These are observations, not claims about what a site will negotiate now.
For an **opt-in** 20-host sample, `pkg/tls12/tools/public_hosts.sh /tmp/bb-tls12-probe`
runs one `PROBE HOST 443 --alpn http/1.1` per host, no HTTP requests or retries.

TLS 1.2:
- www.mit.edu and www.usp.br — ECDHE_RSA, AES-256-GCM, X25519.
- www.12306.cn — ECDHE_RSA, ChaCha20-Poly1305, X25519.
- www.craigslist.org — ECDHE_ECDSA, AES-256-GCM, P-256.

TLS 1.3 (all names below):
www.agenziaentrate.gov.it, www.bahn.de, www.bankofamerica.com, www.bb.com.br, www.boe.es,
www.bundestag.de, www.caixa.gov.br, www.census.gov, www.correos.es, www.delta.com,
www.deutsche-bank.de, www.dhl.com, www.e-gov.go.jp, www.europa.eu, www.fedex.com,
www.freebsd.org, www.gnu.org, www.gob.mx, www.gov.br, www.gov.cn, www.gov.za,
www.gutenberg.org, www.homedepot.com, www.hsbc.com, www.icbc.com.cn, www.ietf.org,
www.iitb.ac.in, www.ikea.com, www.imdb.com, www.india.gov.in, www.inps.it, www.irctc.co.in,
www.irs.gov, www.jstor.org, www.korea.kr, www.lloydsbank.com, www.loc.gov, www.lufthansa.com,
www.mof.go.jp, www.nature.com, www.naver.com, www.nic.in, www.onlinesbi.sbi, www.openbsd.org,
www.ox.ac.uk, www.poste.it, www.qq.com, www.rakuten.co.jp, www.ryanair.com, www.santander.com,
www.sars.gov.za, www.sat.gob.mx, www.sciencedirect.com, www.sec.gov, www.service-public.fr,
www.sncf-connect.com, www.ssa.gov, www.taobao.com, www.tsinghua.edu.cn, www.tum.de,
www.turkiye.gov.tr, www.u-tokyo.ac.jp, www.uct.ac.za, www.un.org, www.unam.mx,
www.unicredit.it, www.ups.com, www.uscourts.gov, www.usps.com, www.walmart.com,
www.weather.gov, www.who.int, www.x.org, www.yahoo.co.jp.
