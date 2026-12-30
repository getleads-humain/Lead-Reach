"""Dithered turkey generator, matching the Context.dev Paper dither style.

Grid pitch 14px. Cell kinds:
  F = filled white dot r=5.2
  R = white ring r=4.6 stroke 1.2
  G = ghost ring r=4.6 stroke 1 opacity .28 (background texture)
  . = empty
"""
import math, random, sys, zlib, struct

P = 14                 # grid pitch
COLS, ROWS = 57, 44    # 798 x 616
W, H = COLS * P, ROWS * P
CX = W / 2
random.seed(11)

# ---------- shape primitives (continuous coords, px) ----------
def ellipse(x, y, cx, cy, rx, ry, rot=0.0):
    c, s = math.cos(rot), math.sin(rot)
    dx, dy = x - cx, y - cy
    u = (dx * c + dy * s) / rx
    v = (-dx * s + dy * c) / ry
    return u * u + v * v <= 1.0

def seg_dist(x, y, ax, ay, bx, by):
    vx, vy = bx - ax, by - ay
    t = max(0, min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)))
    px, py = ax + t * vx, ay + t * vy
    return math.hypot(x - px, y - py)

def capsule(x, y, ax, ay, bx, by, r):
    return seg_dist(x, y, ax, ay, bx, by) <= r

# ---------- turkey parts (front view, symmetric) ----------
BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]

FAN_C = (CX, 372)
FAN_R = 330
N_FEATHERS = 9
FAN_LO, FAN_HI = math.radians(-14), math.radians(194)
GAPW = 14.0

BODY = (CX, 404, 128, 150, 0.0)
HEAD = (CX, 196, 60)
NECK = [((CX, 240), (CX, 300), 44)]

def fan_info(x, y):
    dx, dy = x - FAN_C[0], FAN_C[1] - y
    r = math.hypot(dx, dy)
    a = math.atan2(dy, dx)
    if a < -math.pi / 2:
        a += 2 * math.pi
    if not (FAN_LO <= a <= FAN_HI):
        return None
    span = (FAN_HI - FAN_LO) / N_FEATHERS
    t = (a - FAN_LO) / span
    i = min(N_FEATHERS - 1, int(t))
    d = (t - i) * 2 - 1
    da = min(t - i, i + 1 - t) * span
    inner_edge = (i == 0 and t - i < 0.5) or (i == N_FEATHERS - 1 and t - i > 0.5)
    if not inner_edge and r * math.sin(da) < GAPW / 2:
        return None
    mid = (N_FEATHERS - 1) / 2
    length = FAN_R * (1.0 - 0.12 * ((i - mid) / mid) ** 2)
    tip = length * (0.88 + 0.12 * math.sqrt(max(0, 1 - d * d)))
    if r > tip or r < 40:
        return None
    return (i, r / tip, d, r)

def body(x, y):
    return ellipse(x, y, *BODY)

def wing_seam(x, y):
    # curved seams on both flanks suggesting folded wings
    for sgn in (-1, 1):
        cx = CX + sgn * 150
        dd = math.hypot((x - cx) / 1.0, (y - 420) / 1.25)
        if 96 <= dd <= 109:
            return True
    return False

def head(x, y):
    return math.hypot(x - HEAD[0], y - HEAD[1]) <= HEAD[2]

def neck(x, y):
    return any(capsule(x, y, a[0], a[1], b[0], b[1], r) for a, b, r in NECK)

def beak(x, y):
    top, bot = 204, 228
    if not (top <= y <= bot):
        return False
    half = 14 * (1 - (y - top) / (bot - top)) + 1
    return abs(x - CX) <= half

def snood(x, y):
    return (capsule(x, y, CX + 10, 232, CX + 22, 262, 8) or
            capsule(x, y, CX + 22, 262, CX + 18, 280, 7))

def beak_outline(x, y):
    # empty rim around the beak so it reads against the solid face
    top, bot = 196, 236
    if not (top <= y <= bot):
        return False
    half = 23 * (1 - (y - top) / (bot - top)) + 6
    return abs(x - CX) <= half and not beak(x, y)

def snood_halo(x, y):
    return (capsule(x, y, CX + 4, 230, CX + 14, 268, 8 + 11) or
            capsule(x, y, CX + 14, 268, CX + 10, 290, 7 + 11))

def eye(x, y):
    return (math.hypot(x - (CX - 22), y - 178) <= 7 or
            math.hypot(x - (CX + 22), y - 178) <= 7)

def legs(x, y):
    out = False
    for sgn in (-1, 1):
        lx = CX + sgn * 46
        out |= capsule(x, y, lx, 540, lx, 572, 7)
        out |= capsule(x, y, lx, 572, lx - 26, 592, 5)
        out |= capsule(x, y, lx, 572, lx, 598, 5)
        out |= capsule(x, y, lx, 572, lx + 26, 592, 5)
    return out

def halo(x, y, pad):
    return (ellipse(x, y, BODY[0], BODY[1], BODY[2] + pad, BODY[3] + pad, BODY[4]) or
            any(capsule(x, y, a[0], a[1], b[0], b[1], r + pad) for a, b, r in NECK) or
            math.hypot(x - HEAD[0], y - HEAD[1]) <= HEAD[2] + pad)

def sample(x, y, gx=0, gy=0):
    if head(x, y) or neck(x, y):
        return 'F'
    if body(x, y):
        if wing_seam(x, y):
            return None
        return 'F'
    if legs(x, y):
        return 'F'
    if halo(x, y, 24):
        return None
    f = fan_info(x, y)
    if f:
        i, frac, d, r = f
        if 0.80 < frac <= 0.89:
            return 'R'
        return 'F'
    return None

# ---------- rasterize to grid with supersampling ----------
SS = 3
grid = [['.'] * COLS for _ in range(ROWS)]
cov = [[0.0] * COLS for _ in range(ROWS)]
for gy in range(ROWS):
    for gx in range(COLS):
        cx, cy = gx * P + P / 2, gy * P + P / 2
        tones = []
        for sy in range(SS):
            for sx in range(SS):
                x = gx * P + (sx + 0.5) * P / SS
                y = gy * P + (sy + 0.5) * P / SS
                tones.append(sample(x, y, gx, gy))
        n = len(tones)
        nf = tones.count('F')
        nr = tones.count('R')
        c = (nf + nr) / n
        cov[gy][gx] = c
        center = sample(cx, cy, gx, gy)
        if c >= 0.55:
            grid[gy][gx] = 'F' if (center == 'F' and nf / n >= 0.5) else 'R'
        elif c >= 0.2:
            grid[gy][gx] = 'R'

# face, placed directly on grid cells so it stays crisp
HC = COLS // 2                      # centre column (axis of symmetry)
HR = int(HEAD[1] // P)              # head centre row
FACE = {
    (HC - 2, HR - 1): '.', (HC + 2, HR - 1): '.',          # eyes
    (HC - 2, HR - 2): 'F', (HC + 2, HR - 2): 'F',
    (HC - 1, HR + 1): '.', (HC + 1, HR + 1): '.',          # beak: empty rim
    (HC, HR + 1): 'F',
    (HC - 1, HR + 2): '.', (HC, HR + 2): 'F', (HC + 1, HR + 2): '.',
    (HC, HR + 3): '.',
    (HC + 1, HR + 3): 'R', (HC + 1, HR + 4): 'R', (HC + 1, HR + 5): 'R',  # wattle
    (HC + 2, HR + 6): 'R',
}
for (fx, fy), k in FACE.items():
    grid[fy][fx] = k

# edge pass: solid cells touching empty become rings (like the reference)
def is_empty(gx, gy):
    if not (0 <= gx < COLS and 0 <= gy < ROWS):
        return True
    return grid[gy][gx] == '.'

edge = [[False] * COLS for _ in range(ROWS)]
for gy in range(ROWS):
    for gx in range(COLS):
        if grid[gy][gx] == 'F':
            if any(is_empty(gx + dx, gy + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                edge[gy][gx] = random.random() < 0.0
for gy in range(ROWS):
    for gx in range(COLS):
        if edge[gy][gx]:
            grid[gy][gx] = 'R'

# ghost rings: sparse texture on the 2x sub-grid, kept 1 cell away from the art
for gy in range(0, ROWS, 2):
    for gx in range(0, COLS, 2):
        if grid[gy][gx] != '.':
            continue
        near = any(not is_empty(gx + dx, gy + dy)
                   for dx in (-1, 0, 1) for dy in (-1, 0, 1))
        if near:
            continue
        if random.random() < 0.45:
            grid[gy][gx] = 'G'

# ---------- emit SVG ----------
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

# ---------- quick PNG preview (pure python) ----------
def png(path, scale=1):
    w, h = W * scale, H * scale
    bg = (0x25, 0x63, 0xEB)
    buf = [bytearray(bytes(bg) * w) for _ in range(h)]
    def blend(px, py, a):
        if 0 <= px < w and 0 <= py < h and a > 0:
            row = buf[py]
            i = px * 3
            for k in range(3):
                row[i + k] = int(row[i + k] * (1 - a) + 255 * a)
    for gy in range(ROWS):
        for gx in range(COLS):
            k = grid[gy][gx]
            if k == '.':
                continue
            cx, cy = (gx * P + 7) * scale, (gy * P + 7) * scale
            for py in range(int(cy - 7 * scale), int(cy + 7 * scale) + 1):
                for px in range(int(cx - 7 * scale), int(cx + 7 * scale) + 1):
                    d = math.hypot(px + 0.5 - cx, py + 0.5 - cy) / scale
                    if k == 'F':
                        a = max(0, min(1, 5.2 - d + 0.5))
                    else:
                        sw = 1.2 if k == 'R' else 1.0
                        a = max(0, min(1, sw / 2 - abs(d - 4.6) + 0.5))
                        if k == 'G':
                            a *= 0.28
                    blend(px, py, a)
    raw = b''.join(b'\x00' + bytes(r) for r in buf)
    def chunk(t, d):
        c = struct.pack('>I', len(d)) + t + d
        return c + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n')
        f.write(chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)))
        f.write(chunk(b'IDAT', zlib.compress(raw, 6)))
        f.write(chunk(b'IEND', b''))

if __name__ == '__main__':
    out = sys.argv[1]
    open(out + '.svg', 'w').write(svg())
    png(out + '.png', 1)
    counts = {k: sum(r.count(k) for r in grid) for k in 'FRG'}
    print(W, H, counts)


def cropped_svg(margin=1):
    """SVG cropped to the art's bounding box; ghost rings kept only inside it."""
    cells = [(gx, gy) for gy in range(ROWS) for gx in range(COLS) if grid[gy][gx] in 'FR']
    x0 = max(0, min(c[0] for c in cells) - margin)
    x1 = min(COLS - 1, max(c[0] for c in cells) + margin)
    y0 = max(0, min(c[1] for c in cells) - margin)
    y1 = min(ROWS - 1, max(c[1] for c in cells) + margin)
    w, h = (x1 - x0 + 1) * P, (y1 - y0 + 1) * P
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">']
    for gy in range(y0, y1 + 1):
        for gx in range(x0, x1 + 1):
            k = grid[gy][gx]
            x, y = (gx - x0) * P + 7, (gy - y0) * P + 7
            if k == 'F':
                parts.append(f'<circle cx="{x}" cy="{y}" r="5.2" fill="#fff"/>')
            elif k == 'R':
                parts.append(f'<circle cx="{x}" cy="{y}" r="4.6" fill="none" stroke="#fff" stroke-width="1.2"/>')
            elif k == 'G':
                parts.append(f'<circle cx="{x}" cy="{y}" r="4.6" fill="none" stroke="#fff" stroke-opacity="0.28" stroke-width="1"/>')
    parts.append('</svg>')
    return ''.join(parts), w, h


if __name__ == '__main__' and len(sys.argv) > 2:
    s, w, h = cropped_svg()
    open(sys.argv[2], 'w').write(s)
    print('cropped', w, h)
