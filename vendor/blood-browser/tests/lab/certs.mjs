// Certificates for the HTTPS servers: a lab CA, good leaves and every common way to be bad.
// Made with openssl once per machine, in $BB_LAB/certs. Nothing here is a secret worth keeping.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { at, mkdir } from './util.mjs';

const KINDS = { good: {}, h2only: {}, rsa: { rsa: true }, expired: { start: '20200101000000Z', end: '20210101000000Z' }, future: { start: '20400101000000Z', end: '20410101000000Z' }, wronghost: { san: 'DNS:other.example' }, selfsigned: { self: true }, untrusted: { otherCa: true } };

export function certs() {
  const d = mkdir(at('certs')), f = (n) => path.join(d, n), ssl = (...a) => execFileSync('openssl', a, { cwd: d, stdio: 'pipe' });
  if (!fs.existsSync(f('OK3'))) {
    for (const ca of ['ca', 'otherca']) ssl('req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-nodes', '-days', '3650', '-keyout', `${ca}.key`, '-out', `${ca}.pem`, '-subj', `/CN=Lab ${ca}`, '-addext', 'basicConstraints=critical,CA:TRUE', '-addext', 'keyUsage=critical,keyCertSign,cRLSign');
    for (const [n, k] of Object.entries(KINDS)) {
      const san = k.san || 'DNS:localhost,DNS:*.localhost,IP:127.0.0.1,IP:::1', key = k.rsa ? ['-newkey', 'rsa:2048'] : ['-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256'];
      if (k.self) { ssl('req', '-x509', ...key, '-nodes', '-days', '3650', '-keyout', `${n}.key`, '-out', `${n}.pem`, '-subj', '/CN=localhost', '-addext', `subjectAltName=${san}`); continue; }
      ssl('req', '-new', ...key, '-nodes', '-keyout', `${n}.key`, '-out', `${n}.csr`, '-subj', '/CN=localhost');
      fs.writeFileSync(f(`${n}.ext`), `subjectAltName=${san}\nbasicConstraints=CA:FALSE\nextendedKeyUsage=serverAuth\n`);
      const ca = k.otherCa ? 'otherca' : 'ca';
      if (k.start) { // openssl 3.0's x509 can't set dates, its ca can
        fs.writeFileSync(f('index.txt'), ''); fs.writeFileSync(f('ca.cnf'), '[ca]\ndefault_ca=c\n[c]\ndatabase=index.txt\nnew_certs_dir=.\nrand_serial=yes\ndefault_md=sha256\npolicy=p\n[p]\ncommonName=supplied\n');
        ssl('ca', '-batch', '-notext', '-config', 'ca.cnf', '-in', `${n}.csr`, '-cert', `${ca}.pem`, '-keyfile', `${ca}.key`, '-out', `${n}.pem`, '-extfile', `${n}.ext`, '-startdate', k.start, '-enddate', k.end); continue;
      }
      ssl('x509', '-req', '-in', `${n}.csr`, '-CA', `${ca}.pem`, '-CAkey', `${ca}.key`, '-CAcreateserial', '-out', `${n}.pem`, '-extfile', `${n}.ext`, '-days', '800');
    }
    fs.writeFileSync(f('OK3'), '');
  }
  return { caFile: f('ca.pem'), server: Object.fromEntries(Object.keys(KINDS).map((n) => [n, { key: fs.readFileSync(f(`${n}.key`)), cert: fs.readFileSync(f(`${n}.pem`)) }])) };
}
