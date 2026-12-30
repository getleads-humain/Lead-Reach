'use client';

/**
 * Agent Infrastructure Initializer
 * Seeds the agent registry on first app load.
 * Runs once client-side and fires an initialization request to the API.
 * Uses sessionStorage to prevent repeated initialization calls.
 *
 * FIX (six-tool audit): this component mounts in the ROOT layout, so it
 * also fired on public marketing pages. There the auth proxy bounced the
 * POST to /login (307) and the browser replayed it as POST /login → 405.
 * Worse: fetch() resolves on the redirect response, so the sessionStorage
 * flag was set as "initialized" even though initialization never ran —
 * silently disabling the agent bootstrap for the whole browser session
 * (the flag persisted across the subsequent navigation into /app).
 *
 * The initializer now only fires on authenticated app surfaces, where the
 * session cookie is present and the POST reaches the real route.
 */

import { useEffect } from 'react';

/** App surfaces where a session exists and the bootstrap is meaningful. */
const APP_PATH_PREFIXES = ['/app', '/portal', '/admin', '/agent', '/vellum', '/ai-hub'];

export function AgentInfrastructureInit() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Only initialize on authenticated app surfaces — on public marketing
    // pages the auth proxy would bounce the POST to /login (405 after
    // redirect) and the registry is not needed there.
    const path = window.location.pathname;
    const onAppSurface = APP_PATH_PREFIXES.some(
      (prefix) => path === prefix || path.startsWith(`${prefix}/`)
    );
    if (!onAppSurface) return;

    // Skip if already initialized in this session
    if (sessionStorage.getItem('leadreach-agent-infrastructure-initialized')) {
      return;
    }

    // Fire-and-forget initialization of agent infrastructure
    fetch('/api/agent-infrastructure', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'initialize' }),
    })
      .then((res) => {
        // Only mark as initialized when the request actually reached the
        // route (a redirect to /login would surface as a 4xx/5xx here —
        // do NOT latch the flag in that case so the next app navigation
        // can retry).
        if (res.ok && typeof window !== 'undefined') {
          sessionStorage.setItem('leadreach-agent-infrastructure-initialized', 'true');
        }
      })
      .catch(() => {
        // Non-critical — infrastructure can be initialized later via API
      });
  }, []);

  return null; // No UI output
}
