// Only release runners stamp the checkout. Never push a version commit back to main.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
function check(version) {
  if (!stable.test(version)) throw new Error('Expected a stable version, got ' + version);
}

export function plan(tag) {
  const version = tag.slice(1);
  check(version);
  if (!tag.startsWith('v')) throw new Error('Expected a vX.Y.Z release tag');
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
  const released = git('rev-parse', 'refs/tags/' + tag + '^{commit}');
  if (released === git('rev-parse', 'HEAD')) return { version, resume: true };
  // An old workflow run must never move latest backwards.
  git('merge-base', '--is-ancestor', released, 'HEAD');
  const [major, minor, patch] = version.split('.');
  const next = major + '.' + minor + '.' + (BigInt(patch) + 1n);
  if (git('tag', '--list', 'v' + next)) throw new Error('Tag v' + next + ' already exists');
  return { version: next, resume: false };
}

export function stamp(version) {
  check(version);
  const fields = [
    ['pkg/app/main.blood', 'pub const VERSION: str = "'],
    ['pkg/app/package.blood', '    version: "'],
    ['pkg/app/mcp.blood', String.raw`priv const MCP_INFO: str = "{\"name\":\"blood-browser\",\"version\":\"`],
  ];
  const edits = fields.map(([file, prefix]) => {
    const source = readFileSync(file, 'utf8');
    const lines = source.split('\n').filter(line => line.startsWith(prefix));
    if (lines.length !== 1) throw new Error('Missing or ambiguous version in ' + file);
    const old = lines[0].slice(prefix.length).split('"')[0].replace(/\\$/, '');
    check(old);
    return [file, source.replace(prefix + old, prefix + version)];
  });
  for (const [file, source] of edits) writeFileSync(file, source);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , command, value] = process.argv;
  if (command === 'plan') {
    const { version, resume } = plan(value);
    console.log('version=' + version);
    console.log('resume=' + resume);
  } else if (command === 'stamp') stamp(value);
  else throw new Error('Usage: version.mjs plan vX.Y.Z | stamp X.Y.Z');
}
