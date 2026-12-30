// Exercise discovery, both cold and cached, through the real CLI and I/O thread.
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {decode} from '../tests/lab/png.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'font-check-'));
const env = {...process.env, XDG_CACHE_HOME: tmp};
const mac = process.platform === 'darwin';

// Use the repository's tiny red sbix fixture on Linux, inside a data-fork
// suitcase. No platform font is downloaded or copied between machines.
function suitcase() {
  const fixtures = fs.readFileSync(new URL('../pkg/fonts/fixtures_tests.blood', import.meta.url), 'utf8');
  const bytes = /const FIX_SBIX: .*?= b"([^"]+)"/.exec(fixtures)[1];
  const face = Buffer.from(bytes.replaceAll('\\x', ''), 'hex');
  const map = 260 + face.length;
  const file = Buffer.alloc(map + 50);
  file.writeUInt32BE(256, 0);
  file.writeUInt32BE(map, 4);
  file.writeUInt32BE(map - 256, 8);
  file.writeUInt32BE(50, 12);
  file.writeUInt32BE(face.length, 256);
  face.copy(file, 260);
  file.writeUInt16BE(28, map + 24);
  file.write('sfnt', map + 30);
  file.writeUInt16BE(10, map + 36);
  fs.writeFileSync(path.join(tmp, 'Fixture.dfont'), file);
  env.FONTCONFIG_FILE = path.join(tmp, 'fonts.conf');
  fs.writeFileSync(env.FONTCONFIG_FILE, '<fontconfig><dir>' + tmp + '</dir></fontconfig>');
}

try {
  if (!mac) suitcase();
  const text = mac ? '😀' : 'AA';
  const font = mac ? '28px sans-serif' : '16px Fix Bitmap';
  const html = `<!doctype html><body style="margin:0;background:white;color:black">
    <canvas id="cv" width=90 height=40 style="display:block"></canvas>
    <div style="font:${font}">${text}</div>
    <script>
      const c=document.getElementById("cv").getContext("2d");
      c.font="${font}";
      c.fillText("${text}", 5, 30);
    </script>`;
  for (const phase of ['cold', 'warm']) {
    const png = execFileSync(process.argv[2], ['screenshot', '--viewport', '90x90', '--html', html],
                             {env, timeout: 30000});
    const {w, data} = decode(png);
    const counts = [0, 0];
    for (let i=0; i<data.length; i+=4) {
      if (data[i+3] && Math.abs(data[i] - data[i+1]) + Math.abs(data[i] - data[i+2]) > 50)
        counts[i < 40*w*4 ? 0 : 1]++;
    }
    console.log(phase, 'color pixels: canvas, DOM', counts);
    if (!counts[0] || !counts[1]) throw Error('missing color glyphs');
    if (!fs.statSync(path.join(tmp, 'blood-browser', 'fonts.idx')).size) throw Error('empty font index');
  }
} finally {
  fs.rmSync(tmp, {recursive:true, force:true});
}
