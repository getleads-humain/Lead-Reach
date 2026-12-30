// Context.dev's dotted drawings: a grid of 14 px cells, each empty, solid, a ring or a faint ring. The
// recipe (radii, strokes, opacity) is the one in design/dither.
export const PITCH = 14;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
/** An ordered threshold between 0 and 1, for turning a tone into dots and rings. */
export const threshold = (c, r) => BAYER[(((r % 4) + 4) % 4) * 4 + (((c % 4) + 4) % 4)];

/** A small random source, so drawings are the same every time. */
export function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Dots {
  /** @param {number} cols @param {number} rows */
  constructor(cols, rows) {
    this.cols = cols;
    this.rows = rows;
    this.cells = new Array(cols * rows).fill('.');
  }
  get(c, r) { return c >= 0 && r >= 0 && c < this.cols && r < this.rows ? this.cells[r * this.cols + c] : '.'; }
  /** `#` solid, `o` ring, `,` faint ring, `.` nothing. */
  set(c, r, k) { if (c >= 0 && r >= 0 && c < this.cols && r < this.rows) this.cells[r * this.cols + c] = k; }
  /** @param {(c: number, r: number, k: string) => void} f */
  each(f) { for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) f(c, r, this.get(c, r)); }
  fill(c0, r0, w, h, k) {
    for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) {
      const v = typeof k === 'function' ? k(c, r) : k;
      if (v) this.set(c, r, v);
    }
  }
  frame(c, r, w, h, k = '#') {
    this.fill(c, r, w, 1, k); this.fill(c, r + h - 1, w, 1, k);
    this.fill(c, r, 1, h, k); this.fill(c + w - 1, r, 1, h, k);
  }
  stamp(c, r, lines) {
    lines.forEach((line, y) => [...line].forEach((k, x) => { if (k !== ' ') this.set(c + x, r + y, k); }));
  }
  /** Faint rings on alternate cells, one clear cell away from the drawing. */
  ghosts(share = 0.5, seed = 7, where = () => true) {
    const next = random(seed), add = [];
    this.each((c, r, k) => {
      if ((c + r) % 2 || k !== '.' || !where(c, r)) return;
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if ('#o'.includes(this.get(c + x, r + y))) return;
      if (next() < share) add.push([c, r]);
    });
    for (const [c, r] of add) this.set(c, r, ',');
  }
  /**
   * `rows` gives each row its own group with its number in --i, for drawings that fill in.
   * @param {{ color?: string, rows?: boolean, attrs?: string }} [options]
   */
  svg({ color = 'currentColor', rows = false, attrs = '' } = {}) {
    const w = this.cols * PITCH, h = this.rows * PITCH;
    const at = (v) => v * PITCH + PITCH / 2;
    const ring = (c, r) => `M${at(c) - 4.6} ${at(r)}a4.6 4.6 0 1 0 9.2 0a4.6 4.6 0 1 0-9.2 0`;
    const draw = (from, to) => {
      const d = { '#': '', o: '', ',': '' };
      for (let r = from; r < to; r++) for (let c = 0; c < this.cols; c++) {
        const k = this.get(c, r);
        if (k === '#') d[k] += `M${at(c)} ${at(r)}h0`;
        else if (k !== '.') d[k] += ring(c, r);
      }
      return (d[','] && `<path stroke-opacity=".28" d="${d[',']}"/>`) +
        (d.o && `<path stroke-width="1.2" d="${d.o}"/>`) +
        (d['#'] && `<path stroke-width="10.4" stroke-linecap="round" d="${d['#']}"/>`);
    };
    let body = '';
    if (rows) for (let r = 0; r < this.rows; r++) { const g = draw(r, r + 1); if (g) body += `<g style="--i:${r}">${g}</g>`; }
    else body = draw(0, this.rows);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" stroke="${color}"${attrs}>${body}</svg>`;
  }
  toString() {
    return Array.from({ length: this.rows }, (_, r) => this.cells.slice(r * this.cols, (r + 1) * this.cols).join('')).join('\n');
  }
}
