#!/usr/bin/env python3
"""Run a program and write down which of its functions it calls, in the order of their first calls.

    ORDER_BIN=/path/to/blood-browser ORDER_OUT=DIR first_calls.py [arguments of the program]

It stands in for the program, so a client that launches a browser can be given this file instead. Every
function gets a breakpoint that is taken away at its first call; each process of the program writes one
file to DIR, a mangled name per line. Linux on x86-64, and a build with symbols (BLOOD_KEEP_SYMS=1).
"""
import ctypes
import os
import signal
import struct
import sys

libc = ctypes.CDLL(None, use_errno=True)
libc.ptrace.argtypes = [ctypes.c_long, ctypes.c_long, ctypes.c_void_p, ctypes.c_void_p]
libc.ptrace.restype = ctypes.c_long
TRACEME, PEEKUSER, POKEUSER, CONT, SETOPTIONS = 0, 3, 6, 7, 0x4200
FORK, VFORK, CLONE, EXEC, EXITKILL = 2, 4, 8, 16, 0x100000
RIP = 16 * 8


def functions(path):
    """(file offset and size of .text, address of .text, {address: name})"""
    data = open(path, 'rb').read()
    shoff, = struct.unpack_from('<Q', data, 40)
    size, count, names = struct.unpack_from('<HHH', data, 58)
    heads = [struct.unpack_from('<IIQQQQIIQQ', data, shoff + i * size) for i in range(count)]
    label = lambda table, at: data[heads[table][4] + at:data.index(b'\0', heads[table][4] + at)].decode()
    text = next(i for i, h in enumerate(heads) if label(names, h[0]) == '.text')
    found = {}
    for h in heads:
        if h[1] != 2:
            continue
        for at in range(h[4], h[4] + h[5], 24):
            name, info, _, section, value, length = struct.unpack_from('<IBBHQQ', data, at)
            if section == text and info & 15 == 2 and length:
                found.setdefault(value, label(h[6], name))
    return heads[text][4], heads[text][5], heads[text][3], found


def main():
    path, out = os.path.realpath(os.environ['ORDER_BIN']), os.environ['ORDER_OUT']
    offset, length, address, found = functions(path)
    with open(path, 'rb') as f:
        f.seek(offset)
        clean = f.read(length)
    armed = bytearray(clean)
    for a in found:
        armed[a - address] = 0xCC
    child = os.fork()
    if child == 0:
        libc.ptrace(TRACEME, 0, None, None)
        os.execv(path, [path] + sys.argv[1:])
    # Whose memory a thread runs in, and per memory: where .text is, its file and the calls seen.
    space, spaces, alive = {}, {}, {child}
    for s in (signal.SIGINT, signal.SIGTERM):
        signal.signal(s, lambda number, _: os.kill(child, number))
    code = 0
    fresh = True

    def loaded(pid):
        for line in open(f'/proc/{pid}/maps'):
            part = line.split()
            if len(part) > 5 and part[5] == path and 'x' in part[1]:
                low = int(part[0].split('-')[0], 16) - int(part[2], 16) + offset
                memory = os.open(f'/proc/{pid}/mem', os.O_RDWR)
                os.pwrite(memory, bytes(armed), low)
                return dict(low=low, memory=memory, calls=[], left=set(found), pid=pid)
        return None

    def save(s):
        if s and s['calls']:
            with open(f"{out}/{os.getpid()}-{s['pid']}.calls", 'w') as f:
                f.write('\n'.join(s['calls']) + '\n')

    while alive:
        try:
            pid, status = os.waitpid(-1, 0x40000000)
        except InterruptedError:
            continue
        except ChildProcessError:
            break
        if not os.WIFSTOPPED(status):
            alive.discard(pid)
            s = space.pop(pid, None)
            if s and s['pid'] == pid:
                save(s)
            if pid == child:
                code = os.waitstatus_to_exitcode(status)
            continue
        alive.add(pid)
        stop, event, pass_on = os.WSTOPSIG(status), status >> 16, 0
        if fresh:
            libc.ptrace(SETOPTIONS, pid, None, FORK | VFORK | CLONE | EXEC | EXITKILL)
            fresh = False
            space[pid] = loaded(pid)
        elif event == 4:
            old = space.get(pid)
            if old and old['pid'] == pid:
                save(old)
            space[pid] = loaded(pid)
        elif event in (1, 2, 3):
            new = ctypes.c_ulong()
            libc.ptrace(0x4201, pid, None, ctypes.byref(new))
            space.setdefault(new.value, space.get(pid))
        elif stop == signal.SIGTRAP:
            s = space.get(pid) or next((space[int(t)] for t in os.listdir(f'/proc/{pid}/task') if int(t) in space), None)
            space[pid] = s
            at = libc.ptrace(PEEKUSER, pid, RIP, None) - 1
            where = at - s['low'] + address if s else None
            if where in found:
                if where in s['left']:
                    s['left'].discard(where)
                    s['calls'].append(found[where])
                    os.pwrite(s['memory'], clean[where - address:where - address + 1], at)
                libc.ptrace(POKEUSER, pid, RIP, ctypes.c_void_p(at))
            else:
                pass_on = stop
        elif stop != signal.SIGSTOP:
            pass_on = stop
        libc.ptrace(CONT, pid, None, ctypes.c_void_p(pass_on))
    for s in {id(s): s for s in space.values() if s}.values():
        save(s)
    os._exit(code if code >= 0 else 128 - code)


main()
