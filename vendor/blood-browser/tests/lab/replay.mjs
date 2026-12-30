// Serves recorded pages. An archive is $BB_LAB/corpus/recorded/<site>/index.json plus bodies named by hash.
//
// `https://host/x` becomes `http://host.localhost:PORT/x` in every text body, so links, imports,
// srcsets and addresses built from location all stay local, with their own origins, without TLS or a proxy.
import fs from 'node:fs';
import path from 'node:path';
import { at, readJson } from './util.mjs';
import { inertMarkup } from './markup.mjs';

let table = null;
/** Every recorded response by "host path?query", for all archives together. */
function load() {
  table = new Map(); table.loose = new Map(); table.origins = new Set();
  const root = at('corpus/recorded'); let dirs = []; try { dirs = fs.readdirSync(root); } catch {}
  for (const d of dirs) {
    const ix = readJson(path.join(root, d, 'index.json'), null); if (!ix) continue;
    for (const r of ix.resources) {
      let u; try { u = new URL(r.url); } catch { continue; }
      const e = { ...r, dir: path.join(root, d) }, k = `${u.hostname}${u.pathname}${u.search}`, l = `${u.hostname}${u.pathname}`;
      table.origins.add(u.hostname.toLowerCase());
      if (!table.has(k)) table.set(k, e); if (!table.loose.has(l)) table.loose.set(l, e);
    }
  }
}
export const reload = () => { table = null; };

const HOSTS = /\b(https?|wss?):(\\?\/\\?\/)((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*)(:\d+)?/gi;
export function localize(text, port) {
  return text.replace(HOSTS, (m, sch, sl, host) => /\.localhost$/i.test(host) || /^(www\.)?w3\.org$/i.test(host) ? m : `${sch[0].toLowerCase() === 'w' ? 'ws' : 'http'}:${sl}${host}.localhost:${port}`)
    // Protocol-relative addresses in markup and CSS.
    .replace(/((?:src|href|srcset|content|data-src|action|poster)\s*=\s*["']?|url\(\s*["']?|,\s*)\/\/((?:[a-z0-9-]+\.)+[a-z]{2,})(?::\d+)?(?=[/"'?#)\s]|$)/gi, (m, a, host) => /\.localhost$/i.test(host) ? m : `${a}http://${host}.localhost:${port}`);
}
const globalize = (s) => s.replace(/http(:|%3A)(\/\/|%2F%2F)([a-z0-9.-]+)\.localhost(:|%3A)\d+/gi, 'https$1$2$3');

export async function replay(req, res, u, name) {
  if (!table) load();
  const host = name.replace(/\.localhost$/, ''), port = u.port, key = `${host}${u.pathname}${globalize(u.search)}`;
  const r = table.get(key) || table.loose.get(`${host}${u.pathname}`);
  if (!r) { res.writeHead(404, { 'content-type': 'text/plain', 'access-control-allow-origin': '*' }); res.end('not recorded'); return true; }
  const h = { 'content-security-policy': "default-src 'none'; img-src http://*.localhost:* data:; style-src http://*.localhost:* 'unsafe-inline'; font-src http://*.localhost:* data:; base-uri 'none'; form-action 'none'",
    'content-type': r.type || 'application/octet-stream', 'cache-control': 'max-age=600', vary: 'Origin' };
  const origin = req.headers.origin;
  // Recorded fixtures use multiple local hosts. Permit only known recorded origins
  // on this replay port, and do not grant credentials to public fixture bodies.
  if (origin) {
    let source; try { source = new URL(origin); } catch {}
    const localHost = source?.hostname.toLowerCase().endsWith('.localhost') ? source.hostname.slice(0, -'.localhost'.length).toLowerCase() : '';
    const canonical = localHost ? `http://${localHost}.localhost:${port}` : '';
    if (source?.protocol === 'http:' && source.port === port && origin === canonical && table.origins.has(localHost)) h['access-control-allow-origin'] = origin;
  }
  if (r.location) { h.location = localize(new URL(r.location, r.url).href, port); res.writeHead(r.status, h); res.end(); return true; }
  let b; try { b = fs.readFileSync(path.join(r.dir, r.body)); } catch { res.writeHead(404); res.end(); return true; }
  if (/^(text\/|application\/(json|javascript|x-javascript|xml|xhtml|manifest|ld\+json)|image\/svg)/.test(h['content-type'])) {
    // Latin-1 keeps every byte of any ASCII-compatible encoding.
    let t = localize(b.toString('latin1'), port);
    if (/html/.test(h['content-type'])) t = inertMarkup(t).replace(/\sintegrity\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '').replace(/<meta[^>]+http-equiv\s*=\s*["']?content-security-policy[^>]*>/gi, '');
    b = Buffer.from(t, 'latin1');
  }
  h['content-length'] = b.length; res.writeHead(r.status, h); res.end(req.method === 'HEAD' ? undefined : b);
  return true;
}
