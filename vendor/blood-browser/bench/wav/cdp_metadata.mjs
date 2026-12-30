import { spawn } from "node:child_process";
import http from "node:http";
import os from "node:os";
import path from "node:path";
const blood =
  process.env.BLOOD_BROWSER ||
  path.join(os.homedir(), "source-build/bin/blood-browser");
const wav = Buffer.alloc(8044);
wav.write("RIFF", 0);
wav.writeUInt32LE(8036, 4);
wav.write("WAVEfmt ", 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(8000, 24);
wav.writeUInt32LE(16000, 28);
wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34);
wav.write("data", 36);
wav.writeUInt32LE(8000, 40);
let hits = {};
const server = http.createServer((q, r) => {
  hits[q.url] = (hits[q.url] || 0) + 1;
  if (q.url === "/" || q.url.startsWith("/?") || q.url === "/child") {
    r.writeHead(200, { "content-type": "text/html" });
    return r.end("<!doctype html><body>fixture</body>");
  }
  if (q.url === "/tone.wav" || q.url === "/b.wav") {
    r.writeHead(200, { "content-type": "audio/wav" });
    return r.end(wav);
  }
  if (q.url === "/a.wav")
    return setTimeout(() => {
      r.writeHead(200, { "content-type": "audio/wav" });
      r.end(wav.subarray(0, 20));
    }, 100);
  if (q.url === "/bad.wav") {
    r.writeHead(200, { "content-type": "audio/wav" });
    return r.end(wav.subarray(0, 20));
  }
  if (q.url === "/mime.wav") {
    r.writeHead(200, { "content-type": "text/plain" });
    return r.end(wav);
  }
  r.writeHead(404);
  r.end();
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const origin = `http://127.0.0.1:${server.address().port}`;
function launch() {
  const p = spawn(blood, ["serve", "--cdp", "--port", "0"], {
    detached: true,
    stdio: ["ignore", "ignore", "pipe"],
  });
  return new Promise((ok, no) => {
    const t = setTimeout(() => bad(Error("startup")), 7000),
      bad = (e) => {
        clearTimeout(t);
        try {
          process.kill(-p.pid, "SIGKILL");
        } catch {}
        no(e);
      };
    p.once("error", bad);
    p.once("exit", (c) => bad(Error("exit " + c)));
    let stderr = "";
    p.stderr.on("data", (x) => {
      stderr += x;
      let m = stderr.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) {
        clearTimeout(t);
        ok({ p, ws: m[1] });
      }
    });
  });
}
async function probe(name) {
  let e, ws;
  try {
    e = await launch();
    ws = new WebSocket(e.ws);
    await new Promise((ok, no) => {
      ws.onopen = ok;
      ws.onerror = no;
    });
    let id = 0,
      pending = new Map(),
      send = (m, p = {}, sessionId) =>
        new Promise((ok, no) => {
          let i = ++id,
            t = setTimeout(() => no(Error(m + " timeout")), 7000);
          pending.set(i, {
            ok: (x) => {
              clearTimeout(t);
              ok(x);
            },
            no: (x) => {
              clearTimeout(t);
              no(x);
            },
          });
          ws.send(JSON.stringify({ id: i, method: m, params: p, sessionId }));
        });
    ws.onmessage = (x) => {
      let d = JSON.parse(x.data),
        q = pending.get(d.id);
      if (q) {
        pending.delete(d.id);
        d.error ? q.no(Error(d.error.message)) : q.ok(d.result);
      }
    };
    let target = await send("Target.createTarget", { url: origin }),
      session = await send("Target.attachToTarget", {
        targetId: target.targetId,
        flatten: true,
      }),
      call = (method, params) => send(method, params, session.sessionId);
    await call("Runtime.enable");
    await call("Page.navigate", { url: origin + "/?" + name });
    await new Promise((r) => setTimeout(r, 100));
    const r = await call("Runtime.evaluate", {
      expression: `(${check})(location.search.slice(1)).then(()=>({ok:true}),e=>({ok:false,error:String(e)}))`,
      awaitPromise: true,
      returnByValue: true,
    });
    return r.result?.value || { ok: false, error: "no value" };
  } catch (x) {
    return { ok: false, error: String(x) };
  } finally {
    try {
      ws?.close();
    } catch {}
    try {
      process.kill(-e.p.pid, "SIGKILL");
    } catch {}
  }
}
async function check(name) {
  const assert = (v, msg) => {
    if (!v) throw Error(msg);
  };
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const load = (a, expectError = false) =>
    new Promise((ok, no) => {
      const t = setTimeout(() => no(Error("event timeout")), 1800);
      a.onerror = () => {
        clearTimeout(t);
        expectError ? ok() : no(Error("unexpected error"));
      };
      a.onloadedmetadata = () => {
        clearTimeout(t);
        expectError ? no(Error("unexpected metadata")) : ok();
      };
      a.load();
    });
  let a = new Audio("/tone.wav");
  if (name === "invalid") {
    for (const path of ["/bad.wav", "/missing.wav", "/mime.wav", ""]) {
      a.src = path;
      await load(a, true);
      assert(
        a.networkState === 3 &&
          a.readyState === 0 &&
          a.error &&
          Number.isNaN(a.duration),
        "error state",
      );
    }
    return;
  }
  let sourceErrors = 0;
  if (name === "child") {
    a.removeAttribute("src");
    a.innerHTML = '<source><source src="/bad.wav"><source src="/tone.wav">';
    a.children[1].onerror = () => { sourceErrors++; };
  }
  if (name === "reset") {
    await load(a);
    a.removeAttribute("src");
    a.load();
    assert(
      a.currentSrc === "" &&
        a.error === null &&
        a.networkState === 0 &&
        a.readyState === 0 &&
        Number.isNaN(a.duration),
      "reset",
    );
    return;
  }
  if (name === "frame") {
    const f = document.createElement("iframe");
    await new Promise((ok) => {
      f.onload = () => ok();
      f.src = "/child";
      document.body.appendChild(f);
    });
    a = new f.contentWindow.Audio("/tone.wav");
  }
  let events = "";
  a.ondurationchange = () => {
    events += "d";
    if (name === "reload" && events === "d") {
      a.src = "/b.wav";
      a.load();
    }
  };
  if (name === "stale") {
    a.src = "/a.wav";
    a.load();
    a.src = "/b.wav";
  }
  a.addEventListener("loadedmetadata", () => {
    events += "m";
  });
  a.addEventListener("error", () => {
    events += "e";
  });
  await load(a);
  if (name === "stale" || name === "reload") {
    await pause(220);
    assert(a.currentSrc.endsWith("/b.wav"), "currentSrc");
  }
  assert(
    a.duration === 0.5 &&
      a.error === null &&
      a.readyState === 1 &&
      a.networkState === 1,
    "bad metadata " + [a.duration, a.error, a.readyState, a.networkState],
  );
  if (name === "child") assert(sourceErrors === 1, "missing source error");
  assert(events === (name === "reload" ? "ddm" : "dm"), "events " + events);
}
const rows = [];
for (const name of [
  "good",
  "invalid",
  "child",
  "reset",
  "stale",
  "reload",
  "frame",
]) {
  const t = performance.now();
  const result = await probe(name);
  rows.push({ name, ...result, ms: Math.round(performance.now() - t) });
}
console.log(JSON.stringify({ rows, hits }));
server.close();
if (rows.some((r) => !r.ok)) process.exitCode = 1;
