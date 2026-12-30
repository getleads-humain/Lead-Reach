"""Tiny pure-python PNG reader/writer (8-bit, non-interlaced)."""
import struct, zlib

def read_png(path):
    """Returns (w, h, rows) where rows is a list of bytearrays of RGBA bytes."""
    data = open(path, 'rb').read()
    assert data[:8] == b'\x89PNG\r\n\x1a\n', 'not a png'
    pos = 8
    idat = []
    plte = None
    trns = None
    w = h = depth = ctype = interlace = None
    while pos < len(data):
        ln, typ = struct.unpack('>I4s', data[pos:pos + 8])
        body = data[pos + 8:pos + 8 + ln]
        pos += 12 + ln
        if typ == b'IHDR':
            w, h, depth, ctype, _, _, interlace = struct.unpack('>IIBBBBB', body)
        elif typ == b'PLTE':
            plte = body
        elif typ == b'tRNS':
            trns = body
        elif typ == b'IDAT':
            idat.append(body)
        elif typ == b'IEND':
            break
    assert depth == 8 and interlace == 0, (depth, interlace)
    ch = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}[ctype]
    raw = zlib.decompress(b''.join(idat))
    stride = w * ch
    rows = []
    prev = bytearray(stride)
    p = 0
    for _ in range(h):
        ft = raw[p]
        line = bytearray(raw[p + 1:p + 1 + stride])
        p += 1 + stride
        if ft == 1:
            for i in range(ch, stride):
                line[i] = (line[i] + line[i - ch]) & 255
        elif ft == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 255
        elif ft == 3:
            for i in range(stride):
                a = line[i - ch] if i >= ch else 0
                line[i] = (line[i] + ((a + prev[i]) >> 1)) & 255
        elif ft == 4:
            for i in range(stride):
                a = line[i - ch] if i >= ch else 0
                b = prev[i]
                c = prev[i - ch] if i >= ch else 0
                pp = a + b - c
                pa, pb, pc = abs(pp - a), abs(pp - b), abs(pp - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[i] = (line[i] + pr) & 255
        prev = line
        # expand to RGBA
        out = bytearray(w * 4)
        if ctype == 6:
            out[:] = line
        elif ctype == 2:
            out[0::4] = line[0::3]; out[1::4] = line[1::3]; out[2::4] = line[2::3]
            out[3::4] = b'\xff' * w
        elif ctype == 0:
            out[0::4] = line; out[1::4] = line; out[2::4] = line
            out[3::4] = b'\xff' * w
        elif ctype == 4:
            out[0::4] = line[0::2]; out[1::4] = line[0::2]; out[2::4] = line[0::2]
            out[3::4] = line[1::2]
        elif ctype == 3:
            for x in range(w):
                idx = line[x]
                out[x * 4:x * 4 + 3] = plte[idx * 3:idx * 3 + 3]
                out[x * 4 + 3] = trns[idx] if (trns and idx < len(trns)) else 255
        rows.append(out)
    return w, h, rows

def _chunk(t, d):
    c = struct.pack('>I', len(d)) + t + d
    return c + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)

def write_rgb(path, w, h, rows_rgb, extra_chunks=()):
    """rows_rgb: iterable of bytes-like, each w*3 long."""
    raw = b''.join(b'\x00' + bytes(r) for r in rows_rgb)
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n')
        f.write(_chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)))
        for t, d in extra_chunks:
            f.write(_chunk(t, d))
        f.write(_chunk(b'IDAT', zlib.compress(raw, 9)))
        f.write(_chunk(b'IEND', b''))

def write_indexed(path, w, h, rows_idx, palette, extra_chunks=()):
    """rows_idx: iterable of bytes-like (w long, palette indices); palette: list of (r,g,b)."""
    raw = b''.join(b'\x00' + bytes(r) for r in rows_idx)
    plte = b''.join(bytes(c) for c in palette)
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n')
        f.write(_chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 3, 0, 0, 0)))
        for t, d in extra_chunks:
            f.write(_chunk(t, d))
        f.write(_chunk(b'PLTE', plte))
        f.write(_chunk(b'IDAT', zlib.compress(raw, 9)))
        f.write(_chunk(b'IEND', b''))
