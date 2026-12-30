"""Summarize flush_probe results. Only emit aggregate, fixed-vocabulary labels."""
from collections import Counter, defaultdict
from pathlib import Path
import argparse
import json
import re
from statistics import median

repo = Path(__file__).resolve().parents[2]
names = (repo/'pkg/css/tables_props.blood').read_text().split('const PROP_NAMES:',1)[1]
props = re.findall(r'"([^"]*)"', names.split('= [',1)[1].split(']',1)[0])
phases = ['host','script','frame','callback','caller','network','event']
fields = dict(calls=1, flush=2, layout=3, repeat=4, loop=5, same=6, append=7, appendLoop=8,
              style=9, cls=10, child=11, whole=12, first=13, second=14, firstFlush=15,
              multiFlush=16, empty=17, singleEdit=18, us=20, layoutUs=21, attr=22,
              attrSelf=23, appendParent=24, appendChild=25, text=26)


def aggregate(path, ops):
    counts=defaultdict(Counter)
    for line in path.open():
        row=json.loads(line)
        if row.get('outcome')!='done':
            counts['ALL']['failed']+=1
            continue
        seen=set()
        counts['ALL']['pages']+=1
        for key,v in row['timings'].items():
            if not re.fullmatch('probe[0-9]+',key):
                continue
            k,what=divmod(int(key[5:]),100)
            phase,num=divmod(k,100000)
            op=ops.get(num)
            if num>=10000:
                p=num-10000
                op='css.'+(props[p] if 0<p<len(props) else 'custom' if p==9999 else 'unknown')
            tags=['ALL','phase.'+phases[phase]]
            if phase not in (0,4):
                tags+=['tasks',op]
                if num>=10000:
                    tags.append('computed')
                if num==0:
                    tags.append('internal.'+phases[phase])
            for tag in tags:
                counts[tag][what]+=v
                if what==2:seen.add(tag)
        for tag in seen:
            counts[tag]['affected']+=1
    if not counts['ALL'][2]:
        raise ValueError('no style passes recorded')
    for c in counts.values():
        c['one']=c[13]-c[14]
        c['oneFlush']=c[15]-c[16]
        c['ms']=c[20]/1000
        c['layoutMs']=c[21]/1000
    return counts


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('ops',type=Path)
    parser.add_argument('runs',type=Path,nargs='+')
    parser.add_argument('--fields',default='calls,flush,affected,ms,layout,layoutMs,loop,same,append,appendLoop,style,cls,one,oneFlush')
    parser.add_argument('--limit',type=int,default=45)
    args=parser.parse_args()
    ops={int(k):v for k,v in (line.split() for line in args.ops.read_text().splitlines())}
    runs=[aggregate(p,ops) for p in args.runs]
    def series(tag,k):
        return [r[tag][fields.get(k,k)] for r in runs]
    def display(a):
        return f'{median(a):g}' + (f'/{max(a)-min(a):g}' if len(a)>1 else '')
    labels=set().union(*runs)
    cols=args.fields.split(',')
    print('median/spread' if len(runs)>1 else 'total',*cols,sep='\t')
    for tag in sorted(labels,key=lambda x:(-median(series(x,'ms')),x))[:args.limit]:
        print(tag,*(display(series(tag,k)) for k in cols),sep='\t')


if __name__=='__main__':
    main()
