// The same tiny, synthetic sfnts as the fonts unit tests, through real
// @font-face, layout and paint. No network, installed font or Python needed.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { decode } from "../../tests/lab/png.mjs";

const source = readFileSync(new URL("../../pkg/fonts/fixtures_tests.blood", import.meta.url), "utf8");
let html = "<!doctype html><style>body{margin:0}div{padding:10px;font-size:80px;line-height:100px}";
function font(name) {
  const definition = source.split("\n").find(s => s.startsWith("priv const FIX_" + name + ":"));
  const bytes = Buffer.from([...definition.matchAll(/\\x([0-9a-f]{2})/gi)].map(m => parseInt(m[1], 16)));
  assert.equal(bytes.length, Number(definition.match(/u8; (\d+)/)[1]));
  return `url(data:font/ttf;base64,${bytes.toString("base64")})`;
}
for (const name of ["COLOR", "SBIX", "CBDT"]) {
  html += `@font-face{font-family:${name};src:${font(name)}}`;
}
html += `</style>
<div style="font-family:COLOR;color:blue">AB</div>
<div style="font-family:SBIX;background:lime;background-clip:text;color:transparent">AA</div>
<div style="font-family:SBIX">AA</div>
<div style="font-family:CBDT">AA</div>`;
const png = execFileSync(process.argv[2] || "blood-browser",
  ["screenshot", "--width", "240", "--height", "480", "--no-js", "--html", html], {timeout: 15000});
const {w, data} = decode(png);
function check(x, y, rgba, what) {
  const i = (y * w + x) * 4;
  assert.equal(data.toString("hex", i, i + 4), rgba, what);
}
check(28, 40, "0000ffff", "COLR v0 foreground");
check(76, 40, "ff7f7fff", "COLR v1 palette alpha");
for (const [y, color, label] of [[190, "00ff00ff", "sbix clip"], [310, "ff0000ff", "sbix after clip"], [430, "ff0000ff", "CBDT"]]) {
  check(8, y, color, label);
  check(56, y, color, label + " repeated");
  check(30, y, "ffffffff", label + " no fallback outline");
}
// Taller fallback glyphs enlarge just their own line under normal leading.
// Chrome: 40 + 23 pixels of green, followed by 24 of red.
const face = font("SIMPLE");
const lines = `<!doctype html><style>
body{margin:0;font:20px Primary,Secondary}div{background:lime}
@font-face{font-family:Primary;src:${face};unicode-range:U+0020-0041}
@font-face{font-family:Secondary;src:${face};ascent-override:150%;descent-override:50%;line-gap-override:0%}
</style><div>AB<br>A</div><div style="background:red;line-height:24px">AB</div>`;
const test = decode(execFileSync(process.argv[2] || "blood-browser",
  ["screenshot", "--width", "150", "--height", "110", "--no-js", "--html", lines], {timeout: 15000}));
for (let y = 0; y < 110; y++) {
  const i = (test.w * y + 100) * 4;
  assert.equal(test.data.toString("hex", i, i+4), y < 63 ? "00ff00ff" : y < 87 ? "ff0000ff" : "ffffffff",
    "line height at row " + y);
}
console.log("Color glyph pixels and fallback leading OK");
