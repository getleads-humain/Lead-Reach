"""Small single-page controls for replay order and JS times. No requests."""
import argparse
from collections import Counter
import json
from statistics import median
import subprocess


def evaluate(exe, script, result='answer', wait=None):
    cmd = [exe, 'eval', '--html', '<!doctype html><script>'+script+'</script>',
           '--clock-ms', '1740000000000', '--seed', 'repeat', '--wait-until', 'load',
           '--script', result, '--json', '--timings']
    if wait:
        cmd.extend(['--wait-function', wait])
    out = json.loads(subprocess.check_output(cmd, timeout=15))
    if out.get('notes'):
        raise ValueError(out['notes'])
    return out['data'], out['timings']['script'] / 1000


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('baseline')
    parser.add_argument('candidate')
    parser.add_argument('-n', type=int, default=9)
    args = parser.parse_args()
    exes = [args.baseline, args.candidate]
    cases = {
        'shape-chain': """
            let p={a:1,b:2,c:3,d:4}, x=Object.create(p), answer=0;
            Object.defineProperty(x,'d',{value:0}); x.e=5; x.f=6;
            for(let i=0;i<20000;i++) for(let k in x) answer+=x[k];
        """,
        'presence': """
            let x={a:0,b:1,c:2,d:3,f:4}, answer=0;
            const names=['a','b','f','q'];
            for(let i=0;i<400000;i++) if(names[i&3] in x) answer++;
        """,
        'regexp-sets': r"""
            let answer=0;
            for(let i=0;i<500;i++){
                let p='^[\\s\\S][ΣςÀ-Ö]'+i+'$';
                let r=new RegExp(p, 'iu');
                if(r.test('aσ'+i))answer++;
                if(new RegExp(p, 'iu').test('aà'+i))answer++;
            }
        """,
        'window-misses': """
            let box=document.createElement('section'), answer=0;
            document.documentElement.appendChild(box);
            box.innerHTML='<span></span>'.repeat(2000)+'<form name="namedTail"></form>';
            for(let i=0;i<2000;i++){
                if(typeof optionalLibrary==='undefined')answer++;
                if(window.namedTail===box.lastChild)answer++;
            }
        """,
        'stack': ('/*'+'x'*50000+'🙂*/let answer=0;'
                  'function f(){return new Error("test").stack.length}'
                  'for(let i=0;i<1500;i++)answer+=f();'),
    }
    for name, script in cases.items():
        times = [[], []]
        values = set()
        for i in range(args.n):
            for j in [i % 2, 1-i % 2]:
                value, ms = evaluate(exes[j], script)
                times[j].append(ms)
                values.add(value)
        if len(values) != 1 or not next(iter(values)):
            raise ValueError((name, values))
        spread = max(times[0]) - min(times[0])
        print(name, *[round(median(t), 3) for t in times], values.pop(),
              'baseline spread', round(spread, 3))

    # Vary synchronous work between registrations. The callbacks cannot
    # run until the script completes, regardless of the machine's speed.
    for j, exe in enumerate(exes):
        order = Counter()
        for i in range(args.n):
            script = """
                const events=[], stamps=[];
                function work(ms){const end=performance.now()+ms;while(performance.now()<end){}}
                setTimeout(()=>events.push('long'),8);
                requestAnimationFrame(t=>stamps.push(t));
                work(WORK);
                setTimeout(()=>events.push('first'),0);
                setTimeout(()=>events.push('second'),0);
                requestAnimationFrame(t=>stamps.push(t));
                work(25)
            """.replace('WORK', str([0, 5, 14, 23][i % 4]))
            result, _ = evaluate(exe, script, "[events.join(','),stamps[0]===stamps[1]]",
                                 "events.length===3&&stamps.length===2")
            order[tuple(result)] += 1
        print('turns', j, dict(order))


if __name__ == '__main__':
    main()
