/**
 * Shared guard for the Atomic Mail machine endpoints — mirrors the platform's
 * lifecycle-endpoint pattern (`src/app/api/lifecycle/product-events`):
 *
 *   - When ATOMICMAIL_API_SECRET is configured: require
 *     `Authorization: Bearer <ATOMICMAIL_API_SECRET>`.
 *   - When not configured: allow same-origin requests (local dev / platform
 *     UI), reject cross-origin with setup instructions.
 *
 * `/api/atomicmail/status` stays open (public inventory, no secrets).
 */

import type { NextRequest } from 'next/server';

export function authorizedAtomicMail(request: NextRequest): { ok: boolean; reason?: string } {
  const key = process.env.ATOMICMAIL_API_SECRET;
  const auth = request.headers.get('authorization');
  if (key && auth === `Bearer ${key}`) return { ok: true };
  if (key) {
    return { ok: false, reason: 'Invalid or missing Authorization: Bearer <ATOMICMAIL_API_SECRET>' };
  }
  const origin = request.headers.get('origin') ?? request.headers.get('referer');
  const host = request.headers.get('host');
  if (origin && host && origin.includes(host)) return { ok: true };
  return {
    ok: false,
    reason:
      'Atomic Mail API secret not configured. Set ATOMICMAIL_API_SECRET in the ' +
      'environment and send it as a Bearer token.',
  };
}
