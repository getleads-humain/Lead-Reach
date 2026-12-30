// Exercise changes to handler syntax that can silently distort a generated
// table. This is a parser test; the MDX samples run on the real server.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
import {cdp} from '../../tools/docs/methods.mjs';
import {driver} from '../../tools/docs/driver.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'bb-dispatch-'));
const app = pathToFileURL(tmp+path.sep);
try {
  const sources = new URL('../../pkg/app/',import.meta.url);
  for (const file of fs.readdirSync(sources)) {
    if (/^(bidi|webdriver|cdp|control).*\.blood$/.test(file))
      fs.copyFileSync(new URL(file,sources),new URL(file,app));
  }
  fs.writeFileSync(new URL('cdp_probe.blood',app),`
priv fn probe(method: str) fails { CdpError } {
    match method {
        "Probe.resume" | "Probe.reply" if paused => resume()
        "Probe.resume" => fail cdp_params("not paused")
        _ => fail unknown(method)
    }
}
priv fn note(method: str) {
    let name = match method {
        "Probe.arrived" => "Received"
        _ => return
    }
}
priv fn guarded(method: str) fails { CdpError } {
    if method == "Probe.first" {
        one()
    } else if method == "Probe.branch" {
        two()
    }
    if method != "Probe.last" { fail unknown(method) }
    three()
}
`);
  const methods = cdp(app);
  assert.equal(methods['Probe.resume'],'Handler');
  assert.equal(methods['Probe.reply'],'Handler');
  assert.equal(methods['Probe.first'],'Handler');
  assert.equal(methods['Probe.branch'],'Handler');
  assert.equal(methods['Probe.last'],'Handler');
  assert(!('Probe.arrived' in methods));

  fs.writeFileSync(new URL('bidi_probe.blood',app),`
    if op == "probe:vendor.getData" { return read_data() }
    match op {
        "probe.cancel" => fail wd_error("unsupported operation", "No cancellation")
        "driver.notify" => return "{}"
        _ if op.starts_with("GET element/") && op.ends_with("/preview") => preview()
    }
`);
  fs.writeFileSync(new URL('bidi_validate.blood',app),'if op == "probe.check" { validate() }');
  const {classic,bidi} = driver(app);
  assert.deepEqual(classic['element/:element/preview'],['GET']);
  assert.equal(bidi['probe:vendor.getData'],'Handler');
  assert.equal(bidi['probe.cancel'],'Refused');
  assert(!('driver.notify' in bidi) && !('probe.check' in bidi));
} finally { fs.rmSync(tmp,{recursive:true,force:true}); }
