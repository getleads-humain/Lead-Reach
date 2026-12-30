"""Compare the same first frame, in isolation. Use a release probe.
The Blood interval includes copying to tightly packed planar samples; dav1d
uses a null muxer. Both exclude process start and writing the output.
"""
from pathlib import Path
import statistics, subprocess, sys, tempfile

def median_ms(samples):
    return statistics.median(samples)/1000000

with tempfile.TemporaryDirectory() as temp:
    for name in sys.argv[2:]:
        f = Path(name)
        src = f.read_bytes()
        packet = src[44:44+int.from_bytes(src[32:36],'little')]
        path = Path(temp)/'frame.obu'
        path.write_bytes(packet)
        def sample():
            p = subprocess.run([sys.argv[1],path,'av1'],stdout=subprocess.DEVNULL,
                               stderr=subprocess.PIPE,timeout=20,check=True)
            return int(p.stderr)
        sample()
        mine = median_ms([sample() for _ in range(9)])
        ivf = Path(temp)/'repeat.ivf'
        ivf.write_bytes(src[:24]+(41).to_bytes(4,'little')+src[28:32]+b''.join(
            src[32:36]+i.to_bytes(8,'little')+packet for i in range(41)))
        times = Path(temp)/'times'
        subprocess.run(['dav1d','--threads','1','--muxer','null','--frametimes',times,'-q','-i',ivf],
                       timeout=30,check=True)
        ns = list(map(int,times.read_text().split()))
        if len(ns)!=41:
            raise ValueError('Expected one displayed frame per packet')
        reference = median_ms(ns[1:])
        print(f'{f.name}: {mine:.3f} ms vs {reference:.3f} ms, {mine/reference:.1f}x')
