"""Dither the Context.dev mark onto a 14px grid for a 512x512 blue square.
Mark geometry (viewBox 74x50): white rounded rect (26,0,46,46,rx2.5),
white circle (15.5,34,r13.75), blue knockout circle (40.5,32,r13.75+1.5 stroke)."""
import math, random, sys
S = 512; G = 14; DOT_R = 5.2; RING_R = 4.6
N = S // G; ORIGIN = (S - N * G) / 2          # center the grid
RECT_CELLS = int(sys.argv[2]) if len(sys.argv) > 2 else 16   # rect side in cells
SCALE = RECT_CELLS * G / 46                                   # viewBox units -> px
LW, LH = 74 * SCALE, 50 * SCALE
OX, OY = (S - LW) / 2, (S - LH) / 2
# snap the square's top-left corner onto a grid line so its edges fill whole cells
OX = ORIGIN + round((OX + 26 * SCALE - ORIGIN) / G) * G - 26 * SCALE
OY = ORIGIN + round((OY - ORIGIN) / G) * G

def part(px, py):
    """0 = empty, 1 = white circle, 2 = rounded rect."""
    x, y = (px - OX) / SCALE, (py - OY) / SCALE
    if (x - 40.5) ** 2 + (y - 32) ** 2 <= 15.25 ** 2: return 0
    if (x - 15.5) ** 2 + (y - 34) ** 2 <= 13.75 ** 2: return 1
    if 26 <= x <= 72 and 0 <= y <= 46:
        r = 2.5; cx = min(max(x, 26 + r), 72 - r); cy = min(max(y, r), 46 - r)
        return 2 if (x - cx) ** 2 + (y - cy) ** 2 <= r * r else 0
    return 0

SS = 8
cov = [[0.0] * N for _ in range(N)]
lab = [[0] * N for _ in range(N)]
for r in range(N):
    for c in range(N):
        x0, y0 = ORIGIN + c * G, ORIGIN + r * G
        h = [0, 0, 0]
        for i in range(SS):
            for j in range(SS):
                h[part(x0 + (i + .5) * G / SS, y0 + (j + .5) * G / SS)] += 1
        lab[r][c] = 1 if h[1] >= h[2] else 2
        cov[r][c] = max(h[1], h[2]) / SS ** 2

dot = [[cov[r][c] >= 0.60 for c in range(N)] for r in range(N)]
# 1-cell seam: a circle cell touching a rect cell (8-neighbour) is cleared
for r in range(N):
    for c in range(N):
        if lab[r][c] == 1 and cov[r][c] > 0:
            for dr in (-1, 0, 1):
                for dc in (-1, 0, 1):
                    rr, cc = r + dr, c + dc
                    if 0 <= rr < N and 0 <= cc < N and lab[rr][cc] == 2 and cov[rr][cc] >= 0.22:
                        dot[r][c] = False; cov[r][c] = 0.0001
def near_dot(r, c):
    return any(0 <= r + dr < N and 0 <= c + dc < N and dot[r + dr][c + dc]
               for dr in (-1, 0, 1) for dc in (-1, 0, 1))
rng = random.Random(7)
out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="0 0 {S} {S}">']
for r in range(N):
    for c in range(N):
        cx, cy = ORIGIN + c * G + G / 2, ORIGIN + r * G + G / 2
        if dot[r][c]:
            out.append(f'<circle cx="{cx}" cy="{cy}" r="{DOT_R}" fill="#FFFFFF"/>')
        elif cov[r][c] >= 0.22 and near_dot(r, c):
            out.append(f'<circle cx="{cx}" cy="{cy}" r="{RING_R}" fill="none" stroke="#FFFFFF" stroke-width="1.2"/>')
        elif cov[r][c] == 0 and (r + c) % 2 == 0 and not near_dot(r, c) and rng.random() < 0.75:
            out.append(f'<circle cx="{cx}" cy="{cy}" r="{RING_R}" fill="none" stroke="#FFFFFF" stroke-width="1" stroke-opacity="0.28"/>')
out.append('</svg>')
open(sys.argv[1], 'w').write('\n'.join(out))
print(sum(map(sum, dot)), 'dots')
