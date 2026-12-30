"""Generate Markdown from a single or paired fixed-cost run, rejecting missing or mismatched samples."""
import collections
import json
from pathlib import Path
import statistics
import sys

def quantile(xs, q):
    a=sorted(xs)
    x=q*(len(a)-1)
    i=int(x)
    return a[i]+(x-i)*(a[min(i+1,len(a)-1)]-a[i])

def spread(xs):
    return ' / '.join(f'{quantile(xs,q)/1000:.3f}' for q in (.5,.1,.9))

def report(path):
    meta,versions,*data,end=map(json.loads,path.read_text().splitlines())
    n=len(meta['binary'])
    assert n in (1,2) and len(versions['versionUs'])==n
    assert all(len(xs)==meta['n'] for xs in versions['versionUs'])
    assert 'end' in end and meta['n']>=20
    counts=collections.Counter()
    cells=collections.defaultdict(list)
    gold={}
    for row in data:
        page,op,mode,k=(row[x] for x in ('page','op','mode','k'))
        cell=(page,op,mode,k)
        if 'output' in row:
            assert gold.setdefault((page,op),row['output'])==row['output']
            counts[cell]+=1
        else:
            assert row['requests']==(1 if page=='small' else 11 if op=='screenshot' else 4)
            cells[cell+('stages' in row,)].append(row)
    assert len(counts)==8*n and set(counts.values())=={1} and len(cells)==16*n
    print('# Provisional fixed-cost diagnostics')
    print(f"\n{meta['date']} · Linux {meta['kernel']} · {meta['cores']} allowed CPU(s) · {meta['compiler']}")
    print(f"\n{meta['n']} rounds after warm-up; CPU steal during measurement {end['steal']:.1%}.")
    if end['steal']>.01: print('**Contended VM. Diagnostic only; not a speed claim.**')
    label=' before → after' if n==2 else ''
    print('\nVersion subprocess control (wall ms'+label+'): '+ ' → '.join(spread(xs) for xs in versions['versionUs']))
    print('\nBlood CLI and service: default wait. Median / p10 / p90 wall ms. Separate stage runs below. Identical decoded RGBA / Markdown required.')
    print('\n|Page|Output|Mode|Before|After|Bytes before → after|' if n==2 else '\n|Page|Output|Mode|Wall|Bytes|')
    print('|---|---|---|'+n*'---:|'+'---:|')
    tasks=[(p,op,m) for p in ('small','medium') for op in ('screenshot','markdown') for m in ('cli','warm')]
    for key in tasks:
        for k in range(n):
            for diagnostic in (True,False):
                rs=cells[key+(k,diagnostic)]
                assert sorted(r['i'] for r in rs)==list(range(meta['n']))
        measured=[cells[key+(k,False)] for k in range(n)]
        times=[spread([x['us'] for x in rows]) for rows in measured]
        sizes=' → '.join(str(rows[0]['bytes']) for rows in measured)
        print('| '+' | '.join([*key,*times,sizes])+' |')
    print('\n## --timings medians'+label+' in µs (not additive)')
    print('\nCLI spin-up and exit include client overhead. Worker rows omit both. A dash means not recorded.')
    for page in ('small','medium'):
        keys=[key for key in tasks if key[0]==page]
        print('\n### '+page)
        print('\n| Stage | '+' | '.join(op+' '+m for _,op,m in keys)+' |')
        print('|---|---:|---:|---:|---:|')
        for s in ['spawn','cli setup','io start','ua prepare','page setup','ua sheet','first byte','event wait','parse','css parse','realm','bindings','script','style','font index','font scan span','font decode','font files','layout','surface','image map','paint','encode','markdown','page close','io join','total','exit']:
            values=[]
            for key in keys:
                pair=[]
                for k in range(n):
                    xs=[x['stages'][s] for x in cells[key+(k,True)] if s in x['stages']]
                    pair.append(str(round(statistics.median(xs))) if xs else '—')
                values.append(' → '.join(pair))
            print('| '+s+' | '+' | '.join(values)+' |')

if __name__=='__main__': report(Path(sys.argv[1]))
