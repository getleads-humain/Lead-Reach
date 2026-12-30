// Drives headless Chrome over the DevTools protocol with nothing but Node's own WebSocket.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export async function launch(args = []) {
  const dir = mkdtempSync(join(tmpdir(), "chrome-"));
  const bin = process.env.CHROME || "google-chrome";
  const p = spawn(bin, ["--headless=new", "--no-sandbox", "--disable-gpu", "--disable-lcd-text", "--font-render-hinting=slight", "--no-first-run",
    "--remote-debugging-port=0", `--user-data-dir=${dir}`, ...args, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const url = await new Promise((ok, bad) => {
    let s = "";
    p.stderr.on("data", (d) => { s += d; const m = s.match(/ws:\/\/\S+/); if (m) ok(m[0]); });
    p.on("exit", () => bad(new Error("chrome ended: " + s)));
  });
  const ws = new WebSocket(url);
  await new Promise((ok) => ws.addEventListener("open", ok));
  let id = 0;
  const wait = new Map();
  ws.addEventListener("message", (m) => {
    const r = JSON.parse(m.data);
    if (r.id && wait.has(r.id)) {
      const [ok, bad] = wait.get(r.id);
      wait.delete(r.id);
      r.error ? bad(new Error(JSON.stringify(r.error))) : ok(r.result);
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((ok, bad) => {
    wait.set(++id, [ok, bad]);
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const page = (m, q) => send(m, q, sessionId);
  await page("Page.enable");
  await page("DOM.enable");
  await page("CSS.enable");
  const evaluate = async (expression) => {
    const r = await page("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return r.result.value;
  };
  const close = async () => {
    try { await send("Browser.close"); } catch {}
    ws.close();
    p.kill("SIGKILL");
    await new Promise((r) => setTimeout(r, 200));
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  };
  /// Fonts Chrome really drew an element's text with: [{ familyName, postScriptName, glyphCount }].
  const fontsOf = async (selector) => {
    const { root } = await page("DOM.getDocument", { depth: 0 });
    const { nodeId } = await page("DOM.querySelector", { nodeId: root.nodeId, selector });
    return (await page("CSS.getPlatformFontsForNode", { nodeId })).fonts;
  };
  return { page, evaluate, fontsOf, close };
}
