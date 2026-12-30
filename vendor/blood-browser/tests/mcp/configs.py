#!/usr/bin/env python3
"""Real CLI config parsers, clean homes, no credentials or model calls."""
import json, os, shutil, subprocess, sys, tempfile
from pathlib import Path
bin=str(Path(sys.argv[1]).resolve())
cursor=shutil.which("cursor-agent") or str(Path("out/mcp-cursor/cursor-agent").resolve())
with tempfile.TemporaryDirectory(dir="out") as tmp:
    home=Path(tmp).resolve()
    for name in ('.codex','.cursor','.claude'):(home/name).mkdir()
    env=dict(PATH=os.environ['PATH'],HOME=str(home),CODEX_HOME=str(home/'.codex'),
             CLAUDE_CONFIG_DIR=str(home/'.claude'),CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC='1',
             CURSOR_CONFIG_DIR=str(home/'.cursor'))
    def command(*args):
        return subprocess.check_output(args,cwd=home,env=env,text=True,timeout=18)
    args=['mcp','--tools','tabs,tree']
    cfg=json.dumps(dict(mcpServers={'blood-browser':dict(command=bin,args=args)}))
    (home/'.mcp.json').write_text(cfg)
    (home/'.cursor/mcp.json').write_text(cfg)
    (home/'.codex/config.toml').write_text(f'[mcp_servers.blood-browser]\ncommand = {json.dumps(bin)}\nargs = {json.dumps(args)}\n')
    assert json.loads(command('codex','mcp','get','blood-browser','--json'))['transport']['args']==args
    assert bin in command('claude','mcp','get','blood-browser')
    assert 'blood-browser' in command(cursor,'mcp','list')
    command(cursor,'mcp','enable','blood-browser')
    listing=command(cursor,'mcp','list-tools','blood-browser')
    assert 'tabs' in listing and 'tree' in listing and 'evaluate' not in listing,listing
    print('Codex, Claude Code and Cursor accepted the configs. Cursor discovered two tools.')
