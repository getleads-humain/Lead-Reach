// Publish the exact tarballs tested in the unprivileged job. No build or lifecycle scripts here.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const registry = 'https://registry.npmjs.org/';
const launcher = '@context-dot-dev/blood-browser';
// Verify the new platform first so a missing trusted publisher cannot leave a partial Unix release.
const packages = ['-win32-x64', '-linux-x64', '-linux-arm64', '-darwin-arm64', ''].map(suffix => launcher + suffix);

// registry.npmjs.org's CDN ignores a no-cache request header and serves packuments up to 300 seconds old, longer
// than the wait after publishing. A query it has not seen goes to the registry itself.
let reads = 0;
export async function metadata(name, from = registry) {
  const res = await fetch(from + name.replaceAll('/', '%2f') + '?fresh=' + Date.now() + '-' + reads++, {
    headers: { 'cache-control': 'no-cache' }, signal: AbortSignal.timeout(15000),
  });
  // A package with a new trusted publisher may not have any versions yet.
  if (res.status === 404 && name === launcher + '-win32-x64') return { versions: {} };
  if (!res.ok) throw new Error(name + ': registry returned ' + res.status);
  return res.json();
}

// npm reads a bare "npm/<file>.tgz" as the GitHub repository npm/<file>.tgz. An absolute path is always a local tarball.
// Tests pass a local registry and --dry-run; publishing uses the defaults.
export function publish(file, { to = registry, extra = [] } = {}) {
  const result = spawnSync('npm', ['publish', path.resolve(file), '--registry', to, '--access', 'public', '--tag', 'latest',
    '--ignore-scripts', '--provenance', ...extra], { encoding: 'utf8' });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error || result.status) {
    const error = result.error || new Error('npm publish failed with exit status ' + result.status);
    error.message += ': ' + (result.stdout || '') + (result.stderr || '');
    throw error;
  }
}

export async function publishAll(version, read = metadata, upload = publish, { now = Date.now, wait = sleep } = {}) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Invalid release version');
  const visibilityTimeout = 15 * 60 * 1000;
  const retryDelay = 5000;
  const transient = error => /registry returned (429|5\d\d)|timeout|timed? out|fetch failed|network/i.test(String(error));

  const verify = async (name, expected) => {
    const doc = await read(name);
    const existing = doc.versions[version];
    if (!existing) return false;
    if (existing.dist.integrity !== expected) throw new Error(name + '@' + version + ' has different contents');
    return true;
  };

  // Check every local artifact before the first irreversible upload.
  const artifacts = packages.map(name => {
    const file = 'npm/' + name.slice(1).replaceAll('/', '-') + '-' + version + '.tgz';
    const expected = 'sha512-' + createHash('sha512').update(readFileSync(file)).digest('base64');
    return { name, file, expected };
  });
  for (const { name, file, expected } of artifacts) {
    let visible = false;
    try {
      visible = await verify(name, expected);
    } catch (error) {
      if (!transient(error)) throw error;
      console.log('Registry read failed for ' + name + '; checking whether publish is already processing');
    }
    if (!visible) {
      try {
        upload(file);
      } catch (error) {
        // npm rejects a second upload while an accepted upload is still processing. Treat that as resumable:
        // the integrity check below remains the authority, so a conflicting existing version still fails.
        if (!/previously published|cannot publish over/i.test(String(error))) throw error;
        console.log('Publish already accepted for ' + name + '; waiting for registry visibility');
      }
      const deadline = now() + visibilityTimeout;
      let attempt = 0;
      for (;;) {
        try {
          if (await verify(name, expected)) break;
        } catch (error) {
          if (!transient(error)) throw error;
          console.log('Registry read failed for ' + name + '; retrying');
        }
        if (now() >= deadline) throw new Error(name + '@' + version + ' not visible after 15 minutes');
        attempt++;
        if (attempt % 12 === 0) console.log('Still waiting for ' + name + '@' + version + ' to become visible');
        await wait(retryDelay);
      }
    }
    console.log('Verified ' + name + '@' + version);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const env = process.env;
  if (env.GITHUB_REPOSITORY !== 'context-dot-dev/blood-browser' || env.GITHUB_REF !== 'refs/heads/main' ||
      !['schedule', 'workflow_dispatch'].includes(env.GITHUB_EVENT_NAME) || !env.ACTIONS_ID_TOKEN_REQUEST_URL) {
    throw new Error('Publishing requires the main branch GitHub Actions OIDC job');
  }
  await publishAll(process.argv[2]);
}
