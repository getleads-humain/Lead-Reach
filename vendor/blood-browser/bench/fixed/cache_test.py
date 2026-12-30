"""One real page worker: exercise revalidation, including mtime-preserving changes."""
import base64
import json
import os
from pathlib import Path
import shutil
import sys
import tempfile
from run import worker,envs

exe=str(Path(sys.argv[1]).resolve())
src=Path('/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf')
doc='<style>p{font:18px "Liberation Sans"}</style><p>Room 205</p>'

def get(c):
    c.request('POST','/v1/screenshot',json.dumps(dict(html=doc,width=200,height=100,json=True,timings=True)),
              {'Content-Type':'application/json'})
    r=c.getresponse()
    assert r.status==200,r.status
    j=json.loads(r.read())
    assert not j['notes'],j['notes']
    return base64.b64decode(j['base64']), j['timings']

with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp)
    fonts=root/'fonts'
    fonts.mkdir()
    target=fonts/src.name
    shutil.copyfile(src,target)
    config=root/'fonts.conf'
    config.write_text('<fontconfig><dir>'+str(fonts)+'</dir></fontconfig>')
    envs[exe]=dict(os.environ,FONTCONFIG_FILE=str(config),XDG_CACHE_HOME=str(root))
    with worker(exe) as c:
        a,t=get(c)
        assert 'font decode' in t and 'font files' in t,t
        b,t=get(c)
        assert a==b and 'font decode' not in t and 'font files' not in t,t
        # Pure text leaves the snapshot alone. Geometry in nonvisual
        # jobs uses it without accumulating another snapshot each time.
        for op,extra_fields in [('markdown',{}),('evaluate',{'script':'document.querySelector("p").offsetWidth'})]:
            for _ in range(2):
                c.request('POST','/v1/'+op,json.dumps(dict(html=doc,timings=True,json=True,**extra_fields)),
                          {'Content-Type':'application/json'})
                r=c.getresponse()
                assert r.status==200,r.status
                timings=json.loads(r.read())['timings']
                assert ('font index' in timings)==(op=='evaluate'),timings
                assert 'font decode' not in timings and 'font files' not in timings,timings
        b,t=get(c)
        assert a==b and 'font decode' not in t and 'font files' not in t,t
        # Same size and mtime, but not the same inode.
        replacement=fonts/'copy.ttf'
        shutil.copy2(target,replacement)
        replacement.replace(target)
        b,t=get(c)
        assert a==b and 'font decode' in t and 'font files' in t,t
        # Watch the discovery inputs too, including a new font in an
        # already known directory and an edit to the config itself.
        extra=fonts/'second.ttf'
        shutil.copyfile(src,extra)
        _,t=get(c)
        assert 'font decode' in t,t
        extra.unlink()
        _,t=get(c)
        assert 'font decode' in t,t
        config.write_text(config.read_text()+'\n')
        _,t=get(c)
        assert 'font decode' in t,t
        target.unlink()
        _,t=get(c)
        assert 'font decode' in t,t
        shutil.copyfile(src,target)
        b,t=get(c)
        assert a==b and 'font decode' in t and 'font files' in t,t
print('validated worker system font reuse, replacement, deletion and restoration')
