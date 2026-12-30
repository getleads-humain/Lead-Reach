// The assets ffmpeg can't make: interlaced PNG, EXIF rotation, SVG, scripts, fonts.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { decode } from '../lab/png.mjs';
const crc = (b) => { const o = Buffer.alloc(4); o.writeUInt32BE(zlib.crc32(b) >>> 0); return o; };
const chunk = (k, d) => { const b = Buffer.concat([Buffer.from(k, 'latin1'), d]); const l = Buffer.alloc(4); l.writeUInt32BE(d.length); return Buffer.concat([l, b, crc(b)]); };
const t = decode(fs.readFileSync('tile.png')), rows = [];
for (const [x0, y0, dx, dy] of [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]])
  for (let y = y0; y < t.h; y += dy) { const row = [0]; for (let x = x0; x < t.w; x += dx) row.push(...t.data.subarray((y * t.w + x) * 4, (y * t.w + x) * 4 + 3)); if (row.length > 1) rows.push(Buffer.from(row)); }
const ih = Buffer.alloc(13); ih.writeUInt32BE(t.w, 0); ih.writeUInt32BE(t.h, 4); ih[8] = 8; ih[9] = 2; ih[12] = 1;
fs.writeFileSync('interlaced.png', Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]));
// EXIF orientation 6: shown turned a quarter clockwise.
const j = fs.readFileSync('photo1.jpg'), tiff = Buffer.from('4d4d002a00000008000101120003000000010006000000000000', 'hex'), body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]), len = Buffer.alloc(2); len.writeUInt16BE(body.length + 2);
fs.writeFileSync('exif.jpg', Buffer.concat([j.subarray(0, 2), Buffer.from([0xff, 0xe1]), len, body, j.subarray(2)]));
fs.writeFileSync('star.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 24 24"><path fill="#f5a623" stroke="#7a4b00" d="M12 2l3.1 6.3 6.9 1-5 4.8 1.2 6.9-6.2-3.3L5.8 21 7 14.1 2 9.3l6.9-1z"/></svg>\n');
fs.writeFileSync('extra.css', 'p{text-decoration:underline;color:green}\n');
fs.writeFileSync('mod.mjs', 'let n=0;export const greet=(x)=>`hello ${x}`;export const count=()=>++n;export default "default export";\n');
fs.writeFileSync('defer.js', 'document.getElementById("o").textContent+="deferred "+document.readyState+"\\n";\n');
