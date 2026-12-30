#!/usr/bin/env node
/**
 * Benchmark detached DOM preparation while repeatedly reading connected
 * geometry. Uses a data URL and CDP only; no package install or network fetch.
 *
 * Usage: node bench/detached_layout.mjs /path/to/blood-browser [rounds]
 */
import { spawn } from "node:child_process";

const binary = process.argv[2];
const rounds = Number(process.argv[3] || 100);
if (!binary || !Number.isInteger(rounds) || rounds < 1 || rounds > 10000) {
  throw Error("usage: detached_layout.mjs BINARY [1..10000 rounds]");
}
const timeoutMs = 15000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const browser = spawn(binary, ["serve", "--cdp", "--port", "0"], {
  detached: true,
  stdio: ["ignore", "ignore", "pipe"],
});

async function withTimeout(promise, label) {
  return Promise.race([
    promise,
    sleep(timeoutMs).then(() => {
      throw Error(`${label} timed out`);
    }),
  ]);
}

async function endpoint() {
  let stderr = "";
  return withTimeout(
    new Promise((resolve, reject) => {
      browser.stderr.on("data", (chunk) => {
        stderr += chunk;
        const match = stderr.match(/DevTools listening on (ws:\/\/\S+)/);
        if (match) resolve(match[1]);
      });
      browser.on("exit", (code) =>
        reject(Error(`browser exited with ${code}: ${stderr.slice(-500)}`)),
      );
      browser.on("error", reject);
    }),
    "CDP startup",
  );
}

async function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const pending = new Map();
    let nextId = 0;
    const fail = (error) => {
      for (const [, rejectCall] of pending.values()) rejectCall(error);
      pending.clear();
      reject(error);
    };
    ws.onerror = () => fail(Error("CDP websocket error"));
    ws.onclose = () => {
      for (const [, rejectCall] of pending.values())
        rejectCall(Error("CDP websocket closed"));
      pending.clear();
    };
    ws.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (!message.id || !pending.has(message.id)) return;
      const [resolveCall, rejectCall] = pending.get(message.id);
      pending.delete(message.id);
      message.error
        ? rejectCall(Error(message.error.message))
        : resolveCall(message.result);
    };
    ws.onopen = () =>
      resolve((method, params = {}, sessionId) =>
        withTimeout(
          new Promise((resolveCall, rejectCall) => {
            const id = ++nextId;
            pending.set(id, [resolveCall, rejectCall]);
            ws.send(
              JSON.stringify({
                id,
                method,
                params,
                ...(sessionId ? { sessionId } : {}),
              }),
            );
          }),
          method,
        ),
      );
  });
}

function metric(metrics, name) {
  const value = metrics.metrics.find((entry) => entry.name === name)?.value;
  if (!Number.isFinite(value))
    throw Error(`missing Performance metric ${name}`);
  return value;
}

try {
  const send = await connect(await endpoint());
  const target = await send("Target.createTarget", { url: "about:blank" });
  const attached = await send("Target.attachToTarget", {
    targetId: target.targetId,
    flatten: true,
  });
  const call = (method, params = {}) =>
    send(method, params, attached.sessionId);
  await call("Runtime.enable");
  await call("Performance.enable");
  const html = `<!doctype html><style>#live{width:600px}#live p{margin:0;padding:2px}</style><main id=live></main><script>
    for(let i=0;i<160;i++) live.insertAdjacentHTML('beforeend','<p>stable '+i+'</p>');
    window.runDetached = rounds => {
      const before = performance.now(), widths = [];
      for(let i=0;i<rounds;i++) {
        const d = document.createElement('div');
        d.innerHTML = '<p>detached '+i+'</p>';
        d.firstChild.style.width = (20 + i % 80) + 'px';
        d.firstChild.style.paddingLeft = '2px';
        widths.push(live.getBoundingClientRect().width);
      }
      return [performance.now() - before, widths.every(w => w === 600), live.children.length, live.textContent.includes('stable 159')];
    };
  </script>`;
  const nav = await call("Page.navigate", {
    url: `data:text/html,${encodeURIComponent(html)}`,
  });
  if (nav.errorText) throw Error(nav.errorText);
  await sleep(50);
  // Force exactly one initial layout before taking the counter baseline.
  const primed = await call("Runtime.evaluate", {
    expression: "live.getBoundingClientRect().width",
    returnByValue: true,
  });
  if (primed.result.value !== 600)
    throw Error("initial geometry verification failed");
  const before = await call("Performance.getMetrics");
  const result = await call("Runtime.evaluate", {
    expression: `runDetached(${rounds})`,
    returnByValue: true,
  });
  if (result.exceptionDetails || !Array.isArray(result.result.value))
    throw Error("benchmark JavaScript failed");
  const after = await call("Performance.getMetrics");
  const [scriptMs, widthsStable, childCount, textStable] = result.result.value;
  if (!widthsStable || childCount !== 160 || !textStable)
    throw Error("visible-tree verification failed");
  console.log(
    JSON.stringify({
      rounds,
      script_ms: scriptMs,
      layout_delta:
        metric(after, "LayoutCount") - metric(before, "LayoutCount"),
      style_delta:
        metric(after, "RecalcStyleCount") - metric(before, "RecalcStyleCount"),
      width: 600,
      children: childCount,
      text_stable: textStable,
    }),
  );
} finally {
  try {
    process.kill(-browser.pid, "SIGKILL");
  } catch {}
}
