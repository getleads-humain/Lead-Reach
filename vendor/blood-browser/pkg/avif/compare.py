"""Run after blood build pkg/avif/probe -o /tmp/av. No reference code in browser."""
from pathlib import Path
import subprocess, sys, tempfile, re, array
from collections import Counter

def compare(src, ref):
    ref.unlink(missing_ok=True)  # dav1d and avifdec have different overwrite policies
    if src.suffix==".ivf":
        packet=src.read_bytes()
        obu=ref.with_suffix(".obu")
        obu.write_bytes(packet[44:44+int.from_bytes(packet[32:36],"little")])
        cmd=["dav1d","--threads","1","--limit","1","--muxer","yuv","-i",src,"-o",ref]
        if subprocess.run(cmd, capture_output=True,timeout=15).returncode:
            return "ref-reject",""
        r=subprocess.run([sys.argv[1],obu,"av1"],capture_output=True,timeout=15)
        if r.returncode:
            return ("unsupported" if r.returncode==3 else "error"),r.stderr.decode()[:200]
        want=ref.read_bytes()
        if want==r.stdout:
            return "exact",r.stderr.decode().strip()
        bad=[i for i,(x,y) in enumerate(zip(want,r.stdout)) if x!=y]
        return "diff",f"{len(bad)}/{len(want)}, got {len(r.stdout)}, first {bad[:3]}"
    cmd = ['avifdec', '-c','dav1d','-j','1','--size-limit','16777216',src,ref]
    dec = subprocess.run(cmd, capture_output=True, timeout=15)
    if dec.returncode:
        return 'ref-reject', ''
    h, _, want = ref.read_bytes().split(b'\n',2)
    r = subprocess.run([sys.argv[1],src], capture_output=True,timeout=10)
    if r.returncode:
        return ('unsupported' if r.returncode==3 else 'error'),r.stderr.decode()[:200]
    got = r.stdout
    # Y4M can only store 8-bit 444 alpha. For everything else read the
    # lossless 16-bit alpha exported by avifdec and undo PNG orientation.
    meta = dec.stdout.decode()
    if not re.search(r'Alpha +: Absent',meta) and b'alpha' not in h:
        depth=int(re.search(r'Bit Depth +: (\d+)',meta)[1])
        png=ref.with_suffix('.png')
        subprocess.run(cmd[:-2]+['-d','16',src,png],check=True,capture_output=True,timeout=15)
        orient=[]
        if 'imir (Mirror)' in meta:
            orient.append('-flip' if 'top-to-bottom' in meta else '-flop')
        if turn:=re.search(r'irot .*?: (\d+)',meta):
            orient+=['-rotate',str(90*int(turn[1]))]
        alpha=subprocess.check_output(['convert',png,'-alpha','extract',*orient,'-depth','16',
                                       '-endian','LSB','gray:-'],timeout=15)
        values=memoryview(alpha).cast('H')
        want+=array.array('B' if depth==8 else 'H',
                          ((v*((1<<depth)-1)+32767)//65535 for v in values)).tobytes()
    if got==want:
        return 'exact',r.stderr.decode().strip()
    bad = [i for i,(x,y) in enumerate(zip(want,got)) if x!=y]
    return 'diff',f'{len(bad)}/{len(want)} bytes, got {len(got)}, first {bad[:3]}'

with tempfile.TemporaryDirectory() as d:
    counts=Counter()
    for name in sys.argv[2:]:
        try:
            result,msg=compare(Path(name),Path(d)/'ref.y4m')
        except subprocess.TimeoutExpired:
            result,msg='timeout',''
        print(result,Path(name).name,msg,flush=True)
        counts[result]+=1
    print(dict(counts))
