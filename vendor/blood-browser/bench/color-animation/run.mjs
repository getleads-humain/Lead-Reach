#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import http from "node:http";
import { PNG } from "pngjs";
import { Browser, Connection, Page } from "../../tests/lab/cdp.mjs";
const dir = path.resolve(import.meta.dirname),
  blood = process.env.BLOOD_BIN || path.resolve("out/blood-browser"),
  engines = (process.env.ENGINES || "chrome,blood").split(","),
  count = +process.env.COUNT || 2000,
  duration = +process.env.DURATION || 5000,
  warmup = +process.env.WARMUP || 500,
  rounds = +process.env.ROUNDS || 1,
  captures = +process.env.CAPTURES || 0;
let fixturePort = 0,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  stop = (p) => {
    try {
      process.kill(-p.pid, "SIGKILL");
    } catch {}
  };
async function server() {
  const files = {
    "/react-color-animation.html": [
      "react-color-animation.html",
      "text/html; charset=utf-8",
    ],
    "/react-bundle.js": ["react-bundle.js", "text/javascript; charset=utf-8"],
  };
  for (const file of Object.values(files))
    file[0] = fs.readFileSync(path.join(dir, file[0]));
  const server = http.createServer((request, response) => {
    const file = files[new URL(request.url, "http://127.0.0.1").pathname];
    if (!file) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "content-type": file[1] });
    response.end(file[0]);
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
  return server;
}

async function bloodBrowser() {
  const p = spawn(blood, ["--remote-debugging-port=0", "about:blank"], {
    stdio: ["ignore", "ignore", "pipe"],
    detached: true,
  });
  let s = "";
  let timer;
  try {
    const ws = await new Promise((ok, no) => {
      timer = setTimeout(
        () => no(Error("Blood startup timed out " + s)),
        10000,
      );
      p.once("error", no);
      p.stderr.on("data", (d) => {
        s = (s + d).slice(-4096);
        const m = /DevTools listening on (ws:\S+)/.exec(s);
        if (m) {
          clearTimeout(timer);
          ok(m[1]);
        }
      });
      p.on("exit", (c) => no(Error(`Blood exited ${c}: ${s}`)));
    });
    const c = await Connection.open(ws);
    return {
      async page() {
        const { browserContextId } = await c.send(
          "Target.createBrowserContext",
          {
            disposeOnDetach: true,
          },
        );
        const { targetId } = await c.send("Target.createTarget", {
          url: "about:blank",
          browserContextId,
          width: 900,
          height: 800,
        });
        const { sessionId } = await c.send("Target.attachToTarget", {
          targetId,
          flatten: true,
        });
        return new Page(c, sessionId, targetId, browserContextId);
      },
      close() {
        stop(p);
      },
    };
  } catch (error) {
    stop(p);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
function expected(i, f, unique) {
  let x = unique
    ? (i * 0x9e3779b1 + f * 0x85ebca6b) >>> 0
    : (f * 0x85ebca6b) >>> 0;
  return [(x >>> 16) & 255, (x >>> 8) & 255, x & 255];
}
function pixel(png, i) {
  const x = 8 + (i % 50) * 17 + 8,
    y = 8 + Math.floor(i / 50) * 17 + 8;
  if (x < 0 || y < 0 || x >= png.width || y >= png.height)
    throw Error(`pixel outside PNG: ${x},${y} in ${png.width}x${png.height}`);
  const o = (y * png.width + x) * 4;
  return [png.data[o], png.data[o + 1], png.data[o + 2]];
}
function verify(image, mode, unique, frame) {
  const ids = [0, Math.floor(count / 2), count - 1];
  const actual = ids.map((i) => pixel(image, i));
  const expectedPixels = ids.map((i) =>
    mode === "react-one" && i !== 0 ? [1, 2, 3] : expected(i, frame, unique),
  );
  if (
    actual.some((v, i) =>
      v.some((x, j) => Math.abs(x - expectedPixels[i][j]) > 1),
    )
  )
    throw Error(
      `screenshot mismatch ${JSON.stringify({ frame, actual, expectedPixels })}`,
    );
  return actual;
}
async function trial(browser, engine, mode, unique) {
  const p = await browser.page({ width: 900, height: 800 });
  try {
    await Promise.all([
      p.send("Page.enable"),
      p.send("Runtime.enable"),
      p.send("Emulation.setDeviceMetricsOverride", {
        width: 900,
        height: 800,
        deviceScaleFactor: 1,
        mobile: false,
      }),
    ]);
    const navigation = await p.send("Page.navigate", {
      url: `http://127.0.0.1:${fixturePort}/react-color-animation.html?mode=${mode}&unique=${+unique}&count=${count}&duration=${duration}&warmup=${warmup}`,
    });
    if (navigation.errorText) throw Error(`${engine} navigation failed: ${navigation.errorText}`);
    let raw = "";
    const began = performance.now();
    while (!(raw = await p.eval('document.body?.dataset.result ?? ""'))) {
      if (performance.now() - began > warmup + duration + 20000)
        throw Error(`${engine} timeout`);
      await sleep(25);
    }
    const wallMs = performance.now() - began;
    const result = JSON.parse(raw);
    const { data: finalData } = await p.send("Page.captureScreenshot", {
      format: "png",
    });
    const pixels = verify(
      PNG.sync.read(Buffer.from(finalData, "base64")),
      mode,
      unique,
      result.lastFrame,
    );
    const captureMs = [];
    for (
      let frame = result.lastFrame + 1;
      frame <= result.lastFrame + captures;
      frame++
    ) {
      const started = performance.now();
      await p.eval(`window.renderFrame(${frame})`);
      const { data } = await p.send("Page.captureScreenshot", {
        format: "png",
      });
      captureMs.push(performance.now() - started);
      verify(PNG.sync.read(Buffer.from(data, "base64")), mode, unique, frame);
    }
    return {
      engine,
      mode,
      unique,
      result,
      wallMs,
      pixels,
      captureMs: captures
        ? captureMs.reduce((a, b) => a + b, 0) / captures
        : undefined,
    };
  } finally {
    await p.close();
  }
}

if (!Number.isInteger(count) || count < 1 || count > 2300)
  throw Error("COUNT must be between 1 and 2300");
if (engines.some((e) => !["blood", "chrome"].includes(e)))
  throw Error("Unknown engine");
const s = await server();
fixturePort = s.address().port;
try {
  for (const engine of engines) {
    const b =
      engine === "blood"
        ? await bloodBrowser()
        : await Browser.launch({ offline: false, args: ["--disable-gpu"] });
    try {
      for (const [mode, unique] of [
        ["dom", false],
        ["dom", true],
        ["react", false],
        ["react", true],
        ["react-one", true],
      ])
        for (let n = 0; n < rounds; n++)
          console.log(JSON.stringify(await trial(b, engine, mode, unique)));
    } finally {
      await b.close();
    }
  }
} finally {
  await new Promise((resolve) => s.close(resolve));
}
