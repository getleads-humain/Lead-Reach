#!/usr/bin/env node
/** Real local Tabulator 6.3.1 readiness/filter/sort benchmark.
 * Usage: TABULATOR_DIST=/path/to/tabulator/dist node bench/tabulator_grid.mjs BINARY [runs]
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";

const binary = process.argv[2];
const runs = Number(process.argv[3] || 5);
const dist = process.env.TABULATOR_DIST;
if (!binary || !dist || !Number.isInteger(runs) || runs < 1)
  throw Error("usage: TABULATOR_DIST=... tabulator_grid.mjs BINARY [runs]");
const js = fs.readFileSync(path.join(dist, "js/tabulator.min.js"));
const css = fs.readFileSync(path.join(dist, "css/tabulator.min.css"));
const rows = Array.from({ length: 1000 }, (_, i) => ({
  id: i + 1,
  name: `User ${String(i + 1).padStart(4, "0")}`,
  score: 1000 - i,
  group: i % 10 ? "keep" : "needle",
}));
const html = `<!doctype html><link rel=stylesheet href=/tab.css><style>#grid{width:740px}</style><div id=grid></div><script src=/tab.js></script><script>window.table=new Tabulator('#grid',{data:${JSON.stringify(rows)},layout:'fitColumns',columns:[{title:'Name',field:'name',headerFilter:'input'},{title:'Score',field:'score',sorter:'number'},{title:'Group',field:'group'}]});</script>`;
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const median = (values) => {
  const a = [...values].sort((x, y) => x - y),
    n = a.length;
  return (a[Math.floor(n / 2)] + a[Math.floor((n - 1) / 2)]) / 2;
};
const server = http.createServer((q, r) => {
  const body = q.url === "/tab.js" ? js : q.url === "/tab.css" ? css : html;
  r.writeHead(200, {
    "Content-Type": q.url.endsWith(".js")
      ? "application/javascript"
      : q.url.endsWith(".css")
        ? "text/css"
        : "text/html",
  });
  r.end(body);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const origin = `http://127.0.0.1:${server.address().port}`;
async function browser() {
  const p = spawn(binary, ["serve", "--cdp", "--port", "0"], {
    detached: true,
    stdio: ["ignore", "ignore", "pipe"],
  });
  let err = "";
  try {
    const endpoint = await new Promise((ok, no) => {
      const timer = setTimeout(() => no(Error("CDP startup timeout")), 15000);
      p.stderr.on("data", (b) => {
        err += b;
        const m = err.match(/DevTools listening on (ws:\/\/\S+)/);
        if (m) {
          clearTimeout(timer);
          ok(m[1]);
        }
      });
      p.once("error", (e) => {
        clearTimeout(timer);
        no(e);
      });
      p.once("exit", (c) => {
        clearTimeout(timer);
        no(Error("browser exited " + c + " " + err.slice(-500)));
      });
    });
    return { p, endpoint };
  } catch (e) {
    if (p.pid)
      try {
        process.kill(-p.pid, "SIGKILL");
      } catch {}
    throw e;
  }
}

function connect(endpoint) {
  return new Promise((ok, no) => {
    const ws = new WebSocket(endpoint),
      pending = new Map();
    let id = 0;
    const timer = setTimeout(() => no(Error("socket timeout")), 15000);
    ws.onopen = () => {
      clearTimeout(timer);
      ok(
        (method, params = {}, sessionId) =>
          new Promise((resolve, reject) => {
            const n = ++id;
            const timeout = setTimeout(() => {
              pending.delete(n);
              reject(Error(method + " timeout"));
            }, 15000);
            pending.set(n, { resolve, reject, timeout });
            ws.send(JSON.stringify({ id: n, method, params, sessionId }));
          }),
      );
    };
    ws.onmessage = ({ data }) => {
      const x = JSON.parse(data),
        wait = pending.get(x.id);
      if (!wait) return;
      pending.delete(x.id);
      clearTimeout(wait.timeout);
      if (x.error || x.result.exceptionDetails)
        wait.reject(Error(x.error?.message || x.result.exceptionDetails.text));
      else wait.resolve(x.result);
    };
    ws.onerror = () => {
      clearTimeout(timer);
      no(Error("CDP socket error"));
    };
    ws.onclose = () => {
      clearTimeout(timer);
      no(Error("CDP closed before connect"));
      for (const wait of pending.values()) {
        clearTimeout(wait.timeout);
        wait.reject(Error("CDP closed"));
      }
      pending.clear();
    };
  });
}
const results = [];
try {
  for (let run = 0; run < runs; run++) {
    const { p, endpoint } = await browser();
    try {
      const send = await connect(endpoint),
        target = await send("Target.createTarget", { url: "about:blank" }),
        attached = await send("Target.attachToTarget", {
          targetId: target.targetId,
          flatten: true,
        }),
        call = (m, x = {}) => send(m, x, attached.sessionId);
      await call("Runtime.enable");
      const start = performance.now();
      await call("Page.navigate", { url: origin });
      let ready = false;
      const deadline = performance.now() + 15000;
      while (performance.now() < deadline) {
        const r = await call("Runtime.evaluate", {
          expression:
            "window.table&&table.getData().length===1000&&table.getData('active').length===1000&&document.querySelectorAll('.tabulator-row').length===1000&&document.querySelector('#grid').getBoundingClientRect().width===742&&document.querySelector('#grid').getBoundingClientRect().height===24056&&document.querySelector('.tabulator-row .tabulator-cell').textContent==='User 0001'&&document.querySelector('.tabulator-row:last-child .tabulator-cell').textContent==='User 1000'",
          returnByValue: true,
        });
        if (r.result.value) {
          ready = true;
          break;
        }
        await sleep(25);
      }
      if (!ready) throw Error("grid readiness timeout");
      const readiness_ms = performance.now() - start,
        updates = [];
      for (let i = 0; i < 5; i++) {
        const t = performance.now(),
          asc = i % 2 === 0 ? "asc" : "desc";
        const r = await call("Runtime.evaluate", {
          expression: `(()=>{table.setFilter('group','=','needle');table.setSort('score','${asc}');const a=table.getData('active'),c=document.querySelector('.tabulator-row .tabulator-cell'),g=document.querySelector('#grid').getBoundingClientRect();return [a.length,a[0].name,c&&c.textContent,g.width,document.querySelectorAll('.tabulator-row').length,c&&c.offsetHeight,g.height]})()`,
          returnByValue: true,
        });
        const v = r.result.value,
          expected = asc === "asc" ? "User 0991" : "User 0001";
        if (
          !v ||
          v[0] !== 100 ||
          v[1] !== expected ||
          v[2] !== expected ||
          v[3] !== 742 ||
          v[4] !== 100 ||
          v[5] !== 24 ||
          v[6] !== 2456
        )
          throw Error("filter/sort/geometry verification failed");
        updates.push(performance.now() - t);
      }
      results.push({
        readiness_ms,
        first_update_ms: updates[0],
        warm_updates_ms: updates.slice(1),
      });
    } finally {
      try {
        process.kill(-p.pid, "SIGKILL");
      } catch {}
    }
  }
  console.log(
    JSON.stringify(
      {
        runs,
        rows: 1000,
        readiness_median_ms: median(results.map((x) => x.readiness_ms)),
        first_update_median_ms: median(results.map((x) => x.first_update_ms)),
        warm_update_median_ms: median(
          results.flatMap((x) => x.warm_updates_ms),
        ),
        trials: results,
      },
      null,
      2,
    ),
  );
} finally {
  server.close();
}
