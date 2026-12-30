/**
 * Blood Browser — engine adapter
 * ===============================
 *
 * TypeScript adapter around the vendored Blood Browser binary
 * (vendor/blood-browser — a headless browser written from scratch in Blood:
 * HTML, Markdown, screenshots, Playwright/Puppeteer/Selenium bridge and MCP
 * in one file, no Chromium). Upstream: https://github.com/context-dot-dev/blood-browser
 *
 * All credit for the browser itself belongs to the Blood Browser authors
 * (Context.dev, MIT). This adapter only spawns the binary and shapes output.
 *
 * Binary resolution order:
 *   1. $BLOOD_BROWSER_BIN (explicit override)
 *   2. <repo>/vendor/local/bin/blood-browser   (scripts/install-superpowers.sh)
 *   3. `blood-browser` on PATH
 *   4. `npx -y @context-dot-dev/blood-browser` (zero-install fallback)
 *
 * Every command is SSRF-guarded with the same url-guard barrier used by
 * browser-service / gmaps-service / scraper-service, runs with a hard
 * timeout, and never throws for "binary missing" — callers get
 * { success: false } and can fall through their own chain.
 */

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { assertSafeUrlSync } from './url-guard';

const execFileAsync = promisify(execFile);

// ── Types ────────────────────────────────────────────────────────────────

export type BloodFormat = 'markdown' | 'html';

export interface BloodResult<T = undefined> {
  success: boolean;
  data?: T;
  error?: string;
  /** Which engine actually served the request, e.g. "blood-browser 0.1.12". */
  engine?: string;
}

export interface BloodReadData {
  url: string;
  title: string;
  content: string;
  wordCount: number;
}

export interface BloodLinksData {
  url: string;
  links: string[];
}

export interface BloodScreenshotData {
  url: string;
  path: string;
  fullPage: boolean;
}

// ── Binary resolution ────────────────────────────────────────────────────

let cachedBin: string | null | undefined;
let cachedVersion: string | null | undefined;

function candidatePaths(): string[] {
  const candidates: string[] = [];
  if (process.env.BLOOD_BROWSER_BIN) candidates.push(process.env.BLOOD_BROWSER_BIN);
  // Repo-root relative to THIS file (src/lib/../../vendor/local/bin/...) —
  // works regardless of the caller's process.cwd() (Next.js server,
  // browser-service, verification scripts).
  candidates.push(path.resolve(__dirname, '..', '..', 'vendor', 'local', 'bin', 'blood-browser'));
  // Walk up from cwd (covers services started from subdirectories).
  let dir = process.cwd();
  for (let i = 0; i < 4; i++) {
    candidates.push(path.join(dir, 'vendor', 'local', 'bin', 'blood-browser'));
    dir = path.dirname(dir);
  }
  candidates.push('blood-browser'); // PATH lookup — execFileAsync resolves via PATH
  return candidates;
}

/**
 * Resolve the Blood Browser binary. Cached; null when unavailable.
 */
export async function resolveBloodBin(): Promise<string | null> {
  if (cachedBin !== undefined) return cachedBin;
  for (const candidate of candidatePaths()) {
    if (candidate === 'blood-browser' || existsSync(candidate)) {
      try {
        await execFileAsync(candidate, ['version'], { timeout: 10_000 });
        cachedBin = candidate;
        return cachedBin;
      } catch {
        // not runnable (missing or wrong arch) — try next candidate
      }
    }
  }
  cachedBin = null;
  return null;
}

/**
 * Synchronous availability probe using only filesystem hints (no spawn).
 * Good enough to decide whether to *try* Blood in a fallback chain;
 * resolveBloodBin() gives the authoritative answer.
 */
export function isBloodProbablyAvailable(): boolean {
  if (process.env.BLOOD_BROWSER_BIN && existsSync(process.env.BLOOD_BROWSER_BIN)) return true;
  return existsSync(path.resolve(__dirname, '..', '..', 'vendor', 'local', 'bin', 'blood-browser'));
}

async function bloodVersion(bin: string): Promise<string> {
  if (cachedVersion !== undefined) return cachedVersion ?? 'blood-browser';
  try {
    const { stdout } = await execFileAsync(bin, ['version'], { timeout: 10_000 });
    cachedVersion = stdout.trim() || 'blood-browser';
  } catch {
    cachedVersion = 'blood-browser';
  }
  return cachedVersion;
}

// ── Core spawn ───────────────────────────────────────────────────────────

interface RunOptions {
  timeoutMs?: number;
  maxBuffer?: number;
}

async function runBlood(bin: string, args: string[], opts: RunOptions = {}): Promise<{ stdout: string; stderr: string }> {
  return execFileAsync(bin, args, {
    timeout: opts.timeoutMs ?? 30_000,
    maxBuffer: opts.maxBuffer ?? 32 * 1024 * 1024,
    // Keep Blood's JS JIT enabled; nothing to opt out of here.
    env: { ...process.env },
  });
}

/**
 * Guard the URL exactly like the other platform fetch paths (schemes,
 * private ranges, DNS-rebind-prone hosts) before handing it to the engine.
 */
function guardUrl(url: string): void {
  assertSafeUrlSync(url);
}

// ── Public commands ──────────────────────────────────────────────────────

/**
 * Render a page with its JavaScript executed and return finished Markdown
 * or HTML. This is the capability the direct fetch path lacks — JS-heavy
 * SPA pages come back EMPTY from plain HTTP GETs, and this is where Blood
 * shines (its own engine, no Chromium, ~26 MB, milliseconds to launch).
 */
export async function bloodRead(url: string, format: BloodFormat = 'markdown', options?: { timeoutMs?: number }): Promise<BloodResult<BloodReadData>> {
  try {
    guardUrl(url);
  } catch (error) {
    return { success: false, error: `Blocked by SSRF guard: ${error instanceof Error ? error.message : String(error)}` };
  }

  const bin = await resolveBloodBin();
  if (!bin) {
    return { success: false, error: 'blood-browser binary not available (run scripts/install-superpowers.sh)' };
  }

  try {
    const { stdout } = await runBlood(bin, [format, url], { timeoutMs: options?.timeoutMs ?? 30_000 });
    const content = stdout ?? '';
    if (!content.trim()) {
      return { success: false, error: `Blood Browser returned empty ${format} for ${url.slice(0, 100)}`, engine: await bloodVersion(bin) };
    }
    let title = '';
    if (format === 'html') {
      const m = content.match(/<title[^>]*>([^<]+)<\/title>/i);
      if (m) title = m[1].trim();
    } else {
      const m = content.match(/^#\s+(.+)$/m);
      if (m) title = m[1].trim();
    }
    return {
      success: true,
      engine: await bloodVersion(bin),
      data: {
        url,
        title: title || new URL(url).hostname,
        content: content.slice(0, 200_000),
        wordCount: content.split(/\s+/).filter(Boolean).length,
      },
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { success: false, error: `Blood Browser ${format} failed for ${url.slice(0, 100)}: ${msg.slice(0, 300)}`, engine: await bloodVersion(bin) };
  }
}

/**
 * List every link on a page (after JS execution). Used by deep-crawlers and
 * link-discovery pipelines.
 */
export async function bloodLinks(url: string, options?: { timeoutMs?: number }): Promise<BloodResult<BloodLinksData>> {
  try {
    guardUrl(url);
  } catch (error) {
    return { success: false, error: `Blocked by SSRF guard: ${error instanceof Error ? error.message : String(error)}` };
  }

  const bin = await resolveBloodBin();
  if (!bin) {
    return { success: false, error: 'blood-browser binary not available (run scripts/install-superpowers.sh)' };
  }

  try {
    const { stdout } = await runBlood(bin, ['links', url], { timeoutMs: options?.timeoutMs ?? 30_000 });
    const links = (stdout ?? '')
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean);
    return { success: true, engine: await bloodVersion(bin), data: { url, links } };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { success: false, error: `Blood Browser links failed for ${url.slice(0, 100)}: ${msg.slice(0, 300)}` };
  }
}

/**
 * Pull just the fields you want from a page with Blood's extraction spec,
 * e.g. spec = { about: 'p', price: '.price' } (CSS selectors → text).
 */
export async function bloodExtract(url: string, spec: Record<string, string>, options?: { timeoutMs?: number }): Promise<BloodResult<Record<string, unknown>>> {
  try {
    guardUrl(url);
  } catch (error) {
    return { success: false, error: `Blocked by SSRF guard: ${error instanceof Error ? error.message : String(error)}` };
  }

  const bin = await resolveBloodBin();
  if (!bin) {
    return { success: false, error: 'blood-browser binary not available (run scripts/install-superpowers.sh)' };
  }

  try {
    const { stdout } = await runBlood(bin, ['extract', url, '--spec', JSON.stringify(spec)], { timeoutMs: options?.timeoutMs ?? 30_000 });
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(stdout);
    } catch {
      parsed = { raw: (stdout ?? '').slice(0, 20_000) };
    }
    return { success: true, engine: await bloodVersion(bin), data: parsed ?? {} };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { success: false, error: `Blood Browser extract failed for ${url.slice(0, 100)}: ${msg.slice(0, 300)}` };
  }
}

/**
 * Screenshot a page (JS executed first). Returns the absolute output path;
 * callers own the artifact and should clean it up.
 */
export async function bloodScreenshot(url: string, outPath: string, options?: { fullPage?: boolean; timeoutMs?: number }): Promise<BloodResult<BloodScreenshotData>> {
  try {
    guardUrl(url);
  } catch (error) {
    return { success: false, error: `Blocked by SSRF guard: ${error instanceof Error ? error.message : String(error)}` };
  }

  const bin = await resolveBloodBin();
  if (!bin) {
    return { success: false, error: 'blood-browser binary not available (run scripts/install-superpowers.sh)' };
  }

  const args = ['screenshot', url, '-o', outPath];
  if (options?.fullPage !== false) args.push('--full-page');

  try {
    await runBlood(bin, args, { timeoutMs: options?.timeoutMs ?? 45_000 });
    return {
      success: true,
      engine: await bloodVersion(bin),
      data: { url, path: outPath, fullPage: options?.fullPage !== false },
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { success: false, error: `Blood Browser screenshot failed for ${url.slice(0, 100)}: ${msg.slice(0, 300)}` };
  }
}

// ── Notes for platform developers ────────────────────────────────────────
//
// • CDP bridge for existing Playwright/Puppeteer scripts:
//     blood-browser serve --cdp            (http://127.0.0.1:9222)
// • WebDriver bridge for Selenium:
//     blood-browser serve --webdriver
// • HTTP API from any language:
//     blood-browser serve
// • MCP server (stdio) for Claude Code / Codex / Cursor:
//     blood-browser mcp
// All of these are exposed through `scripts/blood` — see
// docs/blood-browser-integration.md for the full runbook.
