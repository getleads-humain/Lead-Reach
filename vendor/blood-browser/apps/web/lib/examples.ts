import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export interface Example { id: string; label: string; lang: string; file: string; code: string }

const all = [
  { id: 'cli', label: 'Command line', lang: 'bash', file: 'cli.sh' },
  { id: 'playwright', label: 'Playwright', lang: 'js', file: 'playwright.mjs' },
  { id: 'puppeteer', label: 'Puppeteer', lang: 'js', file: 'puppeteer.mjs' },
  { id: 'selenium', label: 'Selenium', lang: 'python', file: 'selenium-page.py' },
  { id: 'mcp', label: 'MCP', lang: 'bash', file: 'mcp.sh' },
];

/** The examples that tests/samples.mjs has run against the real browser, unchanged since. */
export function examples(): Example[] {
  const dir = path.join(process.cwd(), 'examples');
  const passed: Record<string, string> = JSON.parse(readFileSync(path.join(dir, 'passed.json'), 'utf8'));
  return all.flatMap((e) => {
    const file = path.join(dir, e.file);
    if (!existsSync(file)) return [];
    const code = readFileSync(file, 'utf8').trim();
    return passed[e.id] === code ? [{ ...e, code }] : [];
  });
}
