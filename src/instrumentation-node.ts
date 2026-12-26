/**
 * LeadReach — Node.js-only instrumentation
 * ==========================================
 * Imported exclusively from `src/instrumentation.ts` inside the
 * `process.env.NEXT_RUNTIME === 'nodejs'` guard. Because the import is
 * guarded, Next.js/webpack tree-shakes this module out of the Edge
 * runtime bundle — so Node built-ins and globals are safe here.
 */

export async function registerNode(): Promise<void> {
  // ── Global error handlers ──────────────────────────────────
  process.on('unhandledRejection', (reason) => {
    console.error('[LeadReach] Unhandled Promise Rejection:', reason);
  });

  process.on('uncaughtException', (error: Error) => {
    console.error('[LeadReach] Uncaught Exception:', error.message, error.stack);
    if (error.message?.includes('ENOMEM') || error.message?.includes('heap out of memory')) {
      console.error('[LeadReach] Catastrophic memory error — exiting for restart');
      process.exit(1);
    }
  });

  console.log('[Instrumentation] Server-side instrumentation active — long-running API routes supported');

  // ── Boot-Time Workforce Self-Healing ────────────────────────────
  // If the WorkforceAgent table is empty (e.g. container restored from a
  // snapshot that predated seeding), re-seed + deploy the full AI team so
  // the portal and the 24/7 ops engine always have a live workforce.
  setTimeout(async () => {
    try {
      const { ensureWorkforceBootstrapped } = await import('@/lib/workforce/engine');
      const boot = await ensureWorkforceBootstrapped();
      if (boot.seeded) {
        console.log(`[Instrumentation] Workforce table was empty — auto-seeded and deployed ${boot.agents} AI employees`);
      } else {
        console.log(`[Instrumentation] Workforce verified: ${boot.agents} AI employees present`);
      }
    } catch (error) {
      console.warn('[Instrumentation] Workforce bootstrap failed (non-fatal):', error);
    }
  }, 8000); // before the ops loop (12s) so employees exist when work starts

  // ── Start the 24/7 REAL Operations Engine ─────────────────────
  // The AI workforce does actual work around the clock: route sweeps,
  // repair verification, DB audits, LLM probes, live-web research,
  // prospecting pulses, training sessions and daily briefs — each job
  // creates a real task, writes real work logs and reports to KRONOS.
  setTimeout(async () => {
    try {
      const { startOpsLoop } = await import('@/lib/workforce/ops');
      startOpsLoop(4 * 60 * 1000); // one real job every 4 minutes
    } catch (error) {
      console.warn('[Instrumentation] Failed to start 24/7 real-ops engine (non-fatal):', error);
    }
  }, 12000); // Wait 12s for DB to be ready

  // ── Agentic Email Operations loop ────────────────────────────
  // Keeps every agent's dedicated @atomicmail.ai inbox warm and active:
  // syncs live mail every 20 minutes and runs the next agent's
  // autonomous mail routine (round-robin, per-account quotas).
  setTimeout(async () => {
    try {
      if ((process.env.EMAIL_OPS_LOOP_ENABLED ?? '1') === '0') {
        console.log('[Instrumentation] Email Ops background loop disabled via EMAIL_OPS_LOOP_ENABLED=0');
        return;
      }
      const { startEmailOpsLoop, emailOpsBootLog } = await import('@/lib/email-ops/loop');
      const interval = Number(process.env.EMAIL_OPS_LOOP_INTERVAL_MS) || 20 * 60 * 1000;
      startEmailOpsLoop(interval);
      await emailOpsBootLog();
    } catch (error) {
      console.warn('[Instrumentation] Email Ops loop failed to start (non-fatal):', error);
    }
  }, 15000); // after the ops loop, so the workforce tables exist

  // ── Auto-start crawl4ai ────────────────────────────────────
  setTimeout(async () => {
    try {
      // eval-indirect require keeps node built-ins invisible to the
      // bundler (no "Module not found" warnings, no Edge runtime errors).
      const nodeRequire = eval('require') as NodeRequire;
      const { existsSync } = nodeRequire('fs');
      const { spawn } = nodeRequire('child_process');
      const script = '/home/z/my-project/lib/crawl4ai-service/start-service.sh';
      const serviceUrl = process.env.CRAWL4AI_SERVICE_URL || 'http://127.0.0.1:8765';

      if (!existsSync(script)) {
        console.warn('[Instrumentation] crawl4ai startup script not found — skipping');
        return;
      }

      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 2000);
        try {
          const r = await fetch(`${serviceUrl}/health`, { signal: ctrl.signal });
          if (r.ok) {
            console.log('[Instrumentation] crawl4ai service already running');
            return;
          }
        } finally {
          clearTimeout(t);
        }
      } catch {
        // not running — proceed to start
      }

      console.log('[Instrumentation] Starting crawl4ai HTTP service on 127.0.0.1:8765...');
      const child = spawn('bash', [script, '--bg'], { detached: true, stdio: 'ignore' });
      child.unref();
      console.log('[Instrumentation] crawl4ai service start requested (detached, non-blocking)');
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.warn(`[Instrumentation] crawl4ai service failed to start (non-fatal): ${msg.slice(0, 200)}`);
    }
  }, 2000);
}
