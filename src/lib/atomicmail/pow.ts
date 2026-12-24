/**
 * Atomic Mail — Proof-of-Work solver
 * ===================================
 * Faithful port of `vendor/atomic-mail-agentic/ts/src/lib/agent/auth/agent-pow.ts`.
 *
 * The auth-service issues a challenge JWT whose payload carries a `jti`
 * (challenge id) and a `difficulty` (leading zero bits). The client must find
 * a nonce such that:
 *
 *   scrypt(`${jti}:${nonce}`, SCRYPT_SALT, N=16384, r=8, p=1, 64 bytes)
 *
 * has at least `difficulty` leading zero bits. Difficulty 10 ⇒ ~2^10 = 1024
 * scrypt evaluations on average ⇒ roughly 30-60 s of CPU per registration —
 * the anti-abuse price of a fully hands-free signup (no CAPTCHA, no human).
 *
 * The salt is the UTF-8 text of the hex string (see constants.ts).
 */

import { scrypt } from 'node:crypto';

import { POW_HASH_BYTES, POW_SCRYPT_PARAMS } from './constants';

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function hasLeadingZeroBits(hash: Uint8Array, bits: number): boolean {
  if (bits > hash.length * 8) return false;
  const fullBytes = Math.floor(bits / 8);
  const remainingBits = bits % 8;
  for (let i = 0; i < fullBytes; i++) {
    if (hash[i] !== 0) return false;
  }
  if (remainingBits > 0) {
    const mask = (0xff << (8 - remainingBits)) & 0xff;
    if ((hash[fullBytes] & mask) !== 0) return false;
  }
  return true;
}

function scryptHash(data: string, salt: string): Promise<Uint8Array> {
  const bytes = new TextEncoder().encode(data);
  return new Promise((resolve, reject) => {
    scrypt(
      bytes,
      salt,
      POW_HASH_BYTES,
      // scrypt's typing wants a plain mutable options record; our const
      // object is structurally identical but flagged readonly.
      { ...POW_SCRYPT_PARAMS },
      (err, derived) => {
        if (err) return reject(err);
        resolve(new Uint8Array(derived));
      },
    );
  });
}

export interface PowSolution {
  powHex: string;
  nonce: string;
}

export async function solvePow(
  challenge: string,
  difficulty: number,
  salt: string,
  onProgress?: (nonce: bigint, hashesTried: bigint) => void,
): Promise<PowSolution> {
  // BigInt literals (0n) require target ES2020; this project targets ES2017,
  // so use BigInt() calls (identical at runtime on Node 20+).
  let nonce = BigInt(0);
  while (true) {
    const digest = await scryptHash(`${challenge}:${nonce}`, salt);
    if (hasLeadingZeroBits(digest, difficulty)) {
      return { powHex: bytesToHex(digest), nonce: nonce.toString() };
    }
    nonce++;
    if (onProgress && nonce % BigInt(64) === BigInt(0)) onProgress(nonce, nonce);
  }
}
