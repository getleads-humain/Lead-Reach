"""Generate with the sample API in a throwaway copy: no test-only globals in the browser."""
from pathlib import Path
import os, re, shutil, subprocess, sys, tempfile
from model import scan_hand

root = Path(__file__).resolve().parents[2]


def prepare(dst):
    for name in ('workspace.blood', 'package.lock'):
        shutil.copy(root / name, dst)
    for name in ('pkg', 'tests', 'tools/idl', '.blood/pkgs'):
        if name == '.blood/pkgs' and (dst / name).exists(): continue
        if (root / name).is_dir():
            shutil.copytree(root / name, dst / name, dirs_exist_ok=True, ignore=shutil.ignore_patterns('.blood', '__pycache__'))
    for src in (root / 'tools/idl/test').glob('*'):
        folder = 'tools/idl' if src.suffix == '.idl' else 'pkg/engine/web'
        shutil.copy(src, dst / folder)
    # Exercise genuine hooks when present, and provide just the missing functions otherwise.
    web = dst / 'pkg/engine/web'
    hand = [p for p in web.glob('*.blood') if not p.name.startswith('gen_') and p.name != 'fallback.blood']
    fns, _, _ = scan_hand(hand)
    pieces = re.split(r'(?m)(?=^pub fn )', (root / 'tools/idl/fallback.blood').read_text())
    (web / 'fallback.blood').write_text(pieces[0] + ''.join(
        fn for fn in pieces[1:] if ('web', fn.split('(')[0].split()[-1]) not in fns))
    if (dst / 'pkg/engine/js/class.blood').exists():
        shutil.copy(root / 'tools/idl/classes_tests.blood', web)
        if ('web', 'Event_new') in fns and ('web', 'Event_type') in fns:
            shutil.copy(root / 'tools/idl/event_subclass_tests.blood', web)
        if ('web', 'html_construct') not in fns:
            shutil.copy(root / 'tools/idl/custom_tests.blood', web)
    bench = dst / 'pkg/idlbench'
    bench.mkdir(exist_ok=True)
    (bench / 'package.blood').write_text('Package { name: "idlbench", entry: "idlbench.main", caps: [.Stdio], deps: [Dep { name: "engine" }] }')
    shutil.copy(root / 'tools/idl/bench.blood', bench)
    subprocess.run([sys.executable, 'tools/idl/gen.py'], cwd=dst, check=True, timeout=30)


def check_isolation(dst):
    """Inserting a module before all others changes ids but not unrelated dispatchers."""
    web = dst / 'pkg/engine/web'
    before = {p: p.read_bytes() for p in web.glob('gen_*.blood')}
    extra = dst / 'tools/idl/aaa.idl'
    hand = web / 'isolated.blood'
    extra.write_text('[Exposed=Window] interface AA { constructor(); }; partial interface Window { long probe(); };')
    hand.write_text('namespace web\npub fn Window_probe() -> i32 { 42 }\n')
    cmd = [sys.executable, 'tools/idl/gen.py']
    subprocess.run(cmd, cwd=dst, check=True, timeout=30)
    assert 'web.Window_probe()' in (web / 'gen_aaa.blood').read_text()
    for path, data in before.items():
        if path.name not in ('gen_table.blood', 'gen_convert.blood'):
            assert data == path.read_bytes(), path
    extra.unlink()
    hand.unlink()
    subprocess.run(cmd, cwd=dst, check=True, timeout=30)
    assert not (web / 'gen_aaa.blood').exists()
    assert before == {p: p.read_bytes() for p in web.glob('gen_*.blood')}
    subprocess.run(cmd + ['--check'], cwd=dst, env=dict(os.environ, PYTHONHASHSEED='17'), check=True, timeout=30)


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as d:
        prepare(Path(d))
        check_isolation(Path(d))
        for cmd in (['check', 'pkg/engine'], ['test', 'pkg/engine/web', '--release', '--show-output'], ['run', '--release', 'idlbench.main']):
            subprocess.run(['blood'] + cmd, cwd=d, check=True, timeout=240)
