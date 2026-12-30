# Pure WebCrypto primitives

Early pre-alpha, **unaudited**, not for production security. No host capabilities.
The engine must not acquire the filesystem access of the TLS trust-store loader.

MIT-licensed source adapted from the first-party Blood checkout
`eddefbddaf619e3a42fd85521bfc6482b1cbe430`, copyright 2026 Anomaly
(see LICENSE). Files bearing source headers are drawn from `pkg/tls`:
P-256, P-384, RSA, Montgomery arithmetic, DER and signing, SHA-2/HMAC adapters,
and only the needed fragments of the surrounding types, HKDF and byte helpers.
`sign.blood` also uses the two length patch helpers from `handshake.blood`.
The namespace is webcrypto, not tls. The bit-plane S-box and key expansion
in aes.blood are from `std/crypto/aes.blood`, with the key schedule extended
to handle six-word AES-192 keys. No TLS handshake, certificate verification,
private-key file access or trust-store code is linked from this package.

The browser-specific files are keys.blood (SPKI, PKCS#8, raw point and
agreement adapters), operations.blood (signature and RSAES-OAEP formats),
and modes.blood (CBC padding and CTR). Keep TLS's RSA import checks, including
the 2048-bit minimum; no fallback to weak keys or unauthenticated decryption.
The JS caller supplies entropy, algorithm normalization and usage checks.

RSA private-key import checks all CRT components and primes. The prepared
Montgomery parameters belong to that key. Identical reimports may reuse a
live key's preparation in the same realm, not a persistent or global key
cache. Before reuse, the library checks a SHA-256 tag over all eight
length-prefixed components. Private operations retain their independent
blinding and result checks.

P-521 uses the complete projective point formulas from Blood's
`pkg/tls/ecdsa_rcb_tests.blood` and the Montgomery adapters in
`pkg/tls/ecdsa.blood`, adapted to 9 limbs and 66-byte field encodings.
The parameters are those of FIPS 186-4 D.1.2.5. The private scalar path
uses fixed windows, not the public signature verification routine.

RSA generation accepts two-prime 2048, 3072 and 4096-bit keys with F4
(65537). Each operation takes a fresh 32-byte seed from the page's entropy
stream. Candidate search is variable time, deadline- and attempt-bounded;
the same TLS probable-prime, CRT consistency and separation checks apply
as for imported keys. A search timeout fails the operation. Never use a
fixed seed outside isolated tests.
