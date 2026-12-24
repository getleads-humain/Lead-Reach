/**
 * Atomic Mail — JWT helpers
 * ==========================
 * Faithful port of `vendor/atomic-mail-agentic/ts/src/lib/agent/auth/agent-jwt.ts`
 * (Buffer-based decode so it runs identically in Node and Next.js server
 * runtime, no `atob` dependency).
 *
 * Used to read the `jti`/`difficulty` claims out of a challenge JWT, the
 * `inboxId` claim out of a capability JWT, and to check token expiry with a
 * safety margin before reusing a cached token.
 */

import { CAPABILITY_SAFETY_MARGIN_MS, SESSION_SAFETY_MARGIN_MS } from './constants';

export interface JwtPayload {
  exp?: number;
  iat?: number;
  jti?: string;
  inboxId?: string;
  difficulty?: number;
  [key: string]: unknown;
}

export function decodeJwtPayload<T = JwtPayload>(jwt: string): T {
  const parts = jwt.split('.');
  if (parts.length < 2) {
    throw new Error('Malformed JWT: expected at least 2 dot-separated segments.');
  }
  const payloadB64Url = parts[1];
  const padLen = (4 - (payloadB64Url.length % 4)) % 4;
  const base64 = payloadB64Url
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(payloadB64Url.length + padLen, '=');
  const json = Buffer.from(base64, 'base64').toString('utf-8');
  return JSON.parse(json) as T;
}

export function isJwtExpired(jwt: string, marginMs: number): boolean {
  try {
    const { exp } = decodeJwtPayload<JwtPayload>(jwt);
    if (typeof exp !== 'number') return true;
    return Date.now() >= exp * 1000 - marginMs;
  } catch {
    return true;
  }
}

export function isSessionExpired(sessionJwt: string): boolean {
  return isJwtExpired(sessionJwt, SESSION_SAFETY_MARGIN_MS);
}

export function isCapabilityExpired(capabilityJwt: string): boolean {
  return isJwtExpired(capabilityJwt, CAPABILITY_SAFETY_MARGIN_MS);
}
