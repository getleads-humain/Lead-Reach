"""Dithered Ecomerate rocket, in the Context.dev Paper dither style.

Same recipe as the Supermemory "A - Dithered mark" asset:
  grid pitch 14px
  F = filled white dot  r=5.2
  R = white ring        r=4.6 stroke 1.2      (partially covered edge cells)
  G = ghost ring        r=4.6 stroke 1 @ 28%  (sparse checkerboard texture inside the art's box)

The rocket logo is mirror-symmetric about its 45 degree axis, so the mark is
placed with the porthole centred on a grid cell and the axis running through
cell centres; the coverage map is then mirrored so the dither is symmetric too.

usage: rocket_dither.py <logo.png> <out-basename> [--cells N] [--png] ...
"""
import math, random, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pngio import read_png, write_rgb

P = 14

def arg(name, default, cast=float):
    if name in sys.argv:
        return cast(sys.argv[sys.argv.index(name) + 1])
    return default

SRC, OUT = sys.argv[1], sys.argv[2]
CELLS = arg('--cells', 33.0)          # rocket's longest side, in grid cells
MARGIN = arg('--margin', 1, int)      # empty cells kept around the art
T_FILL = arg('--tfill', 0.60)
T_RING = arg('--tring', 0.22)
SEED = arg('--seed', 7, int)
GHOST_P = arg('--ghost', 0.5)
WINDOW = arg('--window', 'center', str)   # porthole on a cell 'center' or a cell 'corner'
QUIET = '--quiet' in sys.argv

w, h, rows = read_png(SRC)
alpha = [r[3::4] for r in rows]

# summed-area table of alpha, for exact box averages
sat = [[0] * (w + 1) for _ in range(h + 1)]
for y in range(h):
    run = 0
    a, up, cur = alpha[y], sat[y], sat[y + 1]
    for x in range(w):
        run += a[x]
        cur[x + 1] = up[x + 1] + run

def sat_at(x, y):
    """bilinear lookup into the summed-area table (sub-pixel box edges)."""
    x = max(0.0, min(float(w), x)); y = max(0.0, min(float(h), y))
    x0, y0 = min(w - 1, int(x)), min(h - 1, int(y))
    fx, fy = x - x0, y - y0
    return (sat[y0][x0] * (1 - fx) * (1 - fy) + sat[y0][x0 + 1] * fx * (1 - fy) +
            sat[y0 + 1][x0] * (1 - fx) * fy + sat[y0 + 1][x0 + 1] * fx * fy)

def box(x0, y0, x1, y1):
    s = sat_at(x1, y1) - sat_at(x0, y1) - sat_at(x1, y0) + sat_at(x0, y0)
    return max(0.0, min(1.0, s / (255.0 * (x1 - x0) * (y1 - y0))))

# --- measure the mark: bbox, symmetry axis (x + y = K), porthole centre ---
xs = [x for y in range(h) for x in range(w) if alpha[y][x] > 127]
ys = [y for y in range(h) for x in range(w) if alpha[y][x] > 127]
bx0, bx1, by0, by1 = min(xs), max(xs) + 1, min(ys), max(ys) + 1

seen = [bytearray(w) for _ in range(h)]
stack = [(x, y) for x in range(w) for y in (0, h - 1)] + [(x, y) for y in range(h) for x in (0, w - 1)]
while stack:
    x, y = stack.pop()
    if not (0 <= x < w and 0 <= y < h) or seen[y][x] or alpha[y][x] >= 128:
        continue
    seen[y][x] = 1
    stack += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
hole = [(x + .5, y + .5) for y in range(h) for x in range(w) if alpha[y][x] < 128 and not seen[y][x]]
wx = sum(p[0] for p in hole) / len(hole)
wy = sum(p[1] for p in hole) / len(hole)
K = wx + wy                            # axis through the porthole centre

scale = CELLS * P / max(bx1 - bx0, by1 - by0)     # art px per image px

# --- place: porthole centre on a cell centre (or corner), with MARGIN cells around the bbox ---
snap = 0.5 if WINDOW == 'center' else 0.0
left = (wx - bx0) * scale / P          # cells from bbox left edge to the porthole centre
top = (wy - by0) * scale / P
gcx = math.ceil(left + MARGIN - snap) + snap      # porthole centre, in cell units
gcy = math.ceil(top + MARGIN - snap) + snap
N = int(round(gcx + gcy))              # mirror: cell (gx, gy) <-> (N-1-gy, N-1-gx)

def img_x(X): return wx + (X - gcx * P) / scale   # art px -> image px
def img_y(Y): return wy + (Y - gcy * P) / scale

right = gcx + (bx1 - wx) * scale / P
bottom = gcy + (by1 - wy) * scale / P
COLS = int(math.ceil(right)) + MARGIN
ROWS = int(math.ceil(bottom)) + MARGIN
SIDE = max(COLS, ROWS, N)              # keep the field square so the mirror stays inside it
COLS = ROWS = SIDE

def cov(gx, gy):
    return box(img_x(gx * P), img_y(gy * P), img_x((gx + 1) * P), img_y((gy + 1) * P))

C = [[cov(gx, gy) for gx in range(COLS)] for gy in range(ROWS)]

def mirror(gx, gy):
    return N - 1 - gy, N - 1 - gx

Cs = [[0.0] * COLS for _ in range(ROWS)]
for gy in range(ROWS):
    for gx in range(COLS):
        mx, my = mirror(gx, gy)
        other = C[my][mx] if (0 <= mx < COLS and 0 <= my < ROWS) else 0.0
        Cs[gy][gx] = (C[gy][gx] + other) / 2

grid = [['F' if c >= T_FILL else ('R' if c >= T_RING else '.') for c in row] for row in Cs]

def cell(gx, gy):
    if 0 <= gx < COLS and 0 <= gy < ROWS:
        return grid[gy][gx]
    return '.'

# a ring only reads as an edge if it touches solid art; drop strays
drop = [(gx, gy) for gy in range(ROWS) for gx in range(COLS) if grid[gy][gx] == 'R' and
        not any(cell(gx + dx, gy + dy) == 'F' for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
for gx, gy in drop:
    grid[gy][gx] = '.'

# crop the field to the art's bounding box + MARGIN, so the mark sits dead centre in it
art = [(gx, gy) for gy in range(ROWS) for gx in range(COLS) if grid[gy][gx] in 'FR']
c0, c1 = min(a[0] for a in art), max(a[0] for a in art)
r0, r1 = min(a[1] for a in art), max(a[1] for a in art)
FIELD = arg('--field', 0, int)        # force a square field of this many cells (0 = bbox + margin)
side = max(c1 - c0 + 1, r1 - r0 + 1) + 2 * MARGIN
if FIELD:
    side = FIELD
padx = (side - (c1 - c0 + 1)) // 2
pady = (side - (r1 - r0 + 1)) // 2
full = grid
grid = [['.'] * side for _ in range(side)]
for gx, gy in art:
    grid[gy - r0 + pady][gx - c0 + padx] = full[gy][gx]
SHIFT = (c0 - padx, r0 - pady)        # cropped (gx, gy) = full (gx + SHIFT[0], gy + SHIFT[1])
COLS = ROWS = side

def mirror(gx, gy):
    fx, fy = gx + SHIFT[0], gy + SHIFT[1]
    return N - 1 - fy - SHIFT[0], N - 1 - fx - SHIFT[1]

# ghost rings: checkerboard cells, 1 cell clear of the art, never inside enclosed holes
outside = [[False] * COLS for _ in range(ROWS)]
stack = [(gx, gy) for gx in range(COLS) for gy in (0, ROWS - 1)] + [(gx, gy) for gy in range(ROWS) for gx in (0, COLS - 1)]
while stack:
    gx, gy = stack.pop()
    if not (0 <= gx < COLS and 0 <= gy < ROWS) or outside[gy][gx] or grid[gy][gx] != '.':
        continue
    outside[gy][gx] = True
    stack += [(gx + 1, gy), (gx - 1, gy), (gx, gy + 1), (gx, gy - 1)]
random.seed(SEED)
for gy in range(ROWS):
    for gx in range(COLS):
        if (gx + gy) % 2 or grid[gy][gx] != '.' or not outside[gy][gx]:
            continue
        if any(cell(gx + dx, gy + dy) in 'FR' for dx in (-1, 0, 1) for dy in (-1, 0, 1)):
            continue
        if random.random() < GHOST_P:
            grid[gy][gx] = 'G'

W, H = COLS * P, ROWS * P

def svg():
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">']
    for gy in range(ROWS):
        for gx in range(COLS):
            k = grid[gy][gx]
            x, y = gx * P + 7, gy * P + 7
            if k == 'F':
                parts.append(f'<circle cx="{x}" cy="{y}" r="5.2" fill="#fff"/>')
            elif k == 'R':
                parts.append(f'<circle cx="{x}" cy="{y}" r="4.6" fill="none" stroke="#fff" stroke-width="1.2"/>')
            elif k == 'G':
                parts.append(f'<circle cx="{x}" cy="{y}" r="4.6" fill="none" stroke="#fff" stroke-opacity="0.28" stroke-width="1"/>')
    parts.append('</svg>')
    return ''.join(parts)

def preview(path, scale_px=1):
    pw, ph = W * scale_px, H * scale_px
    bg = (0x25, 0x63, 0xEB)
    buf = [bytearray(bytes(bg) * pw) for _ in range(ph)]
    for gy in range(ROWS):
        for gx in range(COLS):
            k = grid[gy][gx]
            if k == '.':
                continue
            cx, cy = (gx * P + 7) * scale_px, (gy * P + 7) * scale_px
            for py in range(int(cy - 7 * scale_px), int(cy + 7 * scale_px) + 1):
                if not 0 <= py < ph:
                    continue
                row = buf[py]
                for px in range(int(cx - 7 * scale_px), int(cx + 7 * scale_px) + 1):
                    if not 0 <= px < pw:
                        continue
                    d = math.hypot(px + 0.5 - cx, py + 0.5 - cy) / scale_px
                    if k == 'F':
                        a = max(0.0, min(1.0, (5.2 - d) * scale_px + 0.5))
                    else:
                        sw = 1.2 if k == 'R' else 1.0
                        a = max(0.0, min(1.0, (sw / 2 - abs(d - 4.6)) * scale_px + 0.5))
                        if k == 'G':
                            a *= 0.28
                    if a > 0:
                        i = px * 3
                        for c in range(3):
                            row[i + c] = int(row[i + c] * (1 - a) + 255 * a)
    write_rgb(path, pw, ph, buf)

if __name__ == '__main__':
    if not QUIET:
        for gy in range(ROWS):
            print('%2d|%s|' % (gy, ''.join({'F': '#', 'R': 'o', 'G': '.', '.': ' '}[k] for k in grid[gy])))
    if '--dump' in sys.argv:
        # coverage per cell in tenths (cropped frame); '#' = full, ' ' = none
        for gy in range(ROWS):
            line = ''
            for gx in range(COLS):
                fx, fy = gx + SHIFT[0], gy + SHIFT[1]
                c = Cs[fy][fx] if (0 <= fx < len(Cs[0]) and 0 <= fy < len(Cs)) else 0.0
                line += '#' if c >= 0.995 else (' ' if c < 0.005 else str(min(9, int(c * 10))))
            print('%2d|%s|' % (gy, line))
        vals = sorted(round(Cs[gy + SHIFT[1]][gx + SHIFT[0]], 2) for gy in range(ROWS) for gx in range(COLS)
                      if 0 <= gx + SHIFT[0] < len(Cs[0]) and 0 <= gy + SHIFT[1] < len(Cs)
                      and 0.12 < Cs[gy + SHIFT[1]][gx + SHIFT[0]] < 0.88)
        print('partial coverages:', vals)
    counts = {k: sum(r.count(k) for r in grid) for k in 'FRG'}
    asym = sum(1 for gy in range(ROWS) for gx in range(COLS)
               if grid[gy][gx] in 'FR' and 0 <= mirror(gx, gy)[0] < COLS and 0 <= mirror(gx, gy)[1] < ROWS
               and grid[mirror(gx, gy)[1]][mirror(gx, gy)[0]] != grid[gy][gx])
    art = [(gx, gy) for gy in range(ROWS) for gx in range(COLS) if grid[gy][gx] in 'FR']
    print('cells %.2f grid %dx%d = %dx%d px %s porthole cell (%.1f, %.1f) N=%d asym=%d art cols %d..%d rows %d..%d'
          % (CELLS, COLS, ROWS, W, H, counts, gcx, gcy, N, asym,
             min(a[0] for a in art), max(a[0] for a in art), min(a[1] for a in art), max(a[1] for a in art)))
    open(OUT + '.svg', 'w').write(svg())
    if '--png' in sys.argv:
        preview(OUT + '.png', arg('--pscale', 2, int))
