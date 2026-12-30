"""Generate the size ranking. Accept only the named generated corpus, never replay data."""
import csv
import json
from pathlib import Path
import os
import sys
from compare import read, side, same_pages

def main():
    before, after, shell, warm_base, warm_after, warm_shell, probe = [
        side(read(p), 'base') for p in sys.argv[1:]]
    corpus = Path(os.environ.get('BB_LAB', Path.home()/'.cache/bb-lab'))/'corpus/gen/index.json'
    known = {(p['id'],0):p for p in json.loads(corpus.read_text())['pages']}
    for data in [before, after, shell, warm_base, warm_after, warm_shell, probe]:
        same_pages(before, data)
    if set(known)!=set(before) or not all(known[k]['hash']==v['input'] for k,v in before.items()):
        raise ValueError('not the generated corpus')
    phases = ['start','parse','style','layout','paint','encode','hwm']
    stores = ['dom','style_arrays','boxes','fragments','runs','bitmap','images','fonts',
              'heap','shape_tables','syntax','source','code','net','png']
    def peak(data, key, mode='screenshot'):
        m=data[key][mode]
        return m['peak']//1024 if m['exit']==0 else ''
    writer = csv.writer(sys.stdout,lineterminator='\n')
    writer.writerow(['generated ID','cold before','cold after','cold shell','warm before','warm after',
                     'warm shell']+['RSS '+k for k in phases]+stores)
    for k in sorted(known,key=lambda k:-after[k]['screenshot']['peak']):
        s=probe[k]['probe'].get('sample',{})
        writer.writerow([k[0],peak(before,k),peak(after,k),peak(shell,k,'shell'),
                         peak(warm_base,k),peak(warm_after,k),peak(warm_shell,k,'shell')]
                        +[s.get(x,'') for x in phases]+[s[x]//1024 if x in s else '' for x in stores])

if __name__=='__main__':
    main()
