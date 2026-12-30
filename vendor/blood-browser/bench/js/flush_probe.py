"""Install a counting-only overlay into a disposable git worktree. Not a shipping build."""
from pathlib import Path
import re
import sys

here = Path(__file__).resolve().parent
tree = Path(sys.argv[1]).resolve()
if tree == here.parents[1] or not (tree/'.git').is_file():
    raise SystemExit('Pass a separate git worktree')
web = tree/'pkg/engine/web'
if (web/'flush_probe.blood').exists():
    raise SystemExit('Already instrumented')


def edit(name, old, new):
    p = web/(name+'.blood')
    s = p.read_text()
    if s.count(old) != 1:
        raise ValueError((p, old, s.count(old)))
    p.write_text(s.replace(old, new))


edit('host','    pub clock: Stages','    pub probe: FlushProbe = FlushProbe {}\n    pub clock: Stages')
edit('page_tasks','    p.host.task = move task', '''    let old_phase = p.host.probe.phase
    let old_read = p.host.probe.current
    p.host.probe.current = ReadSite {}
    p.host.probe.turn += 1
    p.host.probe.phase = match task {
        .Script(_) => 1, .Frame { .. } => 2, .Callback { .. } => 3
        .Evaluate(_) | .Predicate(_) | .Awaited => 4, .Network(_) => 5
        _ => 6
    }
    p.host.task = move task''')
edit('page_tasks','    p.host.scheduler.turn = prior','''    p.host.probe.phase = old_phase
    p.host.probe.current = old_read
    p.host.scheduler.turn = prior''')
edit('../js/interpreter','                    if b < pc {','''                    if b < pc {
                        rt.host.probe.loops += 1''')
edit('../js/interpreter','            LOOP_LT => {','''            LOOP_LT => {
                rt.host.probe.loops += 1''')
edit('page_render','    if whole || h.view.styles.version != h.doc.version {','''    if whole || h.view.styles.version != h.doc.version {
        mark_flush(mut h,whole)
        let probe_start = now()''')
edit('page_render','        h.clock.mark("style")','''        h.clock.mark("style")
        count_flush(mut h,20,(now()-probe_start)/1000)''')
edit('page_render','    if absent && !h.o.check_layout { return false }','''    if absent && !h.o.check_layout { return false }
    count_flush(mut h,3)
    let probe_start = now()''')
edit('page_render','    if h.view.tree.cut && !h.view.cut_noted {','''    count_flush(mut h,21,(now()-probe_start)/1000)
    if h.view.tree.cut && !h.view.cut_noted {''')
edit('../../app/render','        for i in 0..page.host.clock.names.len() {','''        for key in page.host.probe.counts.keys_view() {
            out.timings.push(Timing { stage:"probe$key", us:page.host.probe.counts.lookup(key) ?? 0 })
        }
        for i in 0..page.host.clock.names.len() {''')
edit('css_style','pub struct CSSStyleDeclaration {','''pub struct CSSStyleDeclaration {
    reads:u32 = 0
    forced:bool = false
    first_key:u64 = 0''')
edit('css_style','        let t = style_get(mut rt.host, ix, p)','''        let prior = computed_read(mut rt,ix,p.to_u64())
        let t = style_get(mut rt.host, ix, p)
        rt.host.probe.current = prior''')
edit('css_style','    if property.starts_with("--") {\n        match rt.host.slots.css_style_declaration.at[this.ix].of {','''    let prop = if property.starts_with("--") { 9999u64 } else { css.prop_find(property).to_u64() }
    let prior = computed_read(mut rt,this.ix,prop)
    defer { rt.host.probe.current = prior }
    if property.starts_with("--") {
        match rt.host.slots.css_style_declaration.at[this.ix].of {''')
ops = {0:'internal'}
for filename,pattern in [
    ('geom_boxes',r'HTMLElement_|Element_|HTMLImageElement_'),
    ('geom_scroll',r'Element_|Window_'), ('geom_hit',r'Range_|Document_|ShadowRoot_'),
    ('css_media','Window_match_media'), ('dom_text','inner_text$'),
    ('css_style','Window_get_computed_style|CSSStyleDeclaration_length'),
    ('css_typed','StylePropertyMapReadOnly_'),
    ('observe_resize','resize_step'), ('observe_intersect','intersection_step'),
    ('anim_api','Element_get_animations|Document_get_animations|Element_animate'),
    ('html_resource','HTMLImageElement_'), ('dom_node','Node_append_child|ParentNode_append'),
    ('canvas_text','CanvasRenderingContext2D_')]:
    p=web/(filename+'.blood')
    def insert(m):
        method=m[1]
        if not re.match(pattern,method): return m[0]
        code=len(ops)
        ops[code]=method
        arg=next(iter(re.findall(r'(\w+):\s*base.NodeId',m[0])), 'base.NO_NODE')
        start=f'\n    let fpSaved = begin_read(mut rt,{code},{arg})\n'
        if filename=='dom_node':
            start+='''    let fpBefore = rt.host.doc.version
    defer {
        if rt.host.doc.version != fpBefore {
            rt.host.probe.appended = rt.host.doc.version
            rt.host.probe.appended_turn = rt.host.probe.turn
            rt.host.probe.doc = rt.host.at
        }
    }
'''
        return m[0]+start+'    defer { rt.host.probe.current = fpSaved }\n    '
    s=re.sub(r'fn (\w+)\(mut rt:\s*js.Runtime[^\n]*?\)(?: -> [^{\n]+?)?(?: fails \{[^}]*\})? \{',insert,p.read_text())
    p.write_text(s)

# Browser-owned flushes at frame / export boundaries, not script queries.
for name,fn,at in [
    ('observe_frame','motion_waits','        rt.host.ensure_style()'),
    ('observe_frame','resize_frames','    h.ensure_layout()'),
    ('export_motion','finish_for_export','        p.host.ensure_style()')]:
    h=at.strip().split('.ensure_')[0]
    code=len(ops)
    ops[code]=fn
    p=web/(name+'.blood')
    assert at in p.read_text()
    p.write_text(p.read_text().replace(at,f'''        if true {{
            let fp = {h}.probe.current
            {h}.probe.current = ReadSite {{op:{code}}}
            {at.strip()}
            {h}.probe.current = fp
        }}'''))
(web/'flush_probe.blood').write_text((here/'flush.blood.in').read_text())
for k,v in ops.items(): print(k,v)
