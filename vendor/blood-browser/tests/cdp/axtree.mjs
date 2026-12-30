// Compares the accessibility tree of small pages with the one Chrome gives, node for node: roles, names,
// descriptions, values, every property, and what is ignored.
//   node axtree.mjs PATH [--filter TEXT] [--show]     node axtree.mjs --record
// `axtree.json` was recorded from Chrome 151. The insides of media and date controls are left out of the
// pages on purpose: this browser has none, and docs/CDP.md says so.
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const FILE = new URL('./axtree.json', import.meta.url);
const record = process.argv.includes('--record');
const arg = n => { const i = process.argv.indexOf('--' + n); return i < 0 ? '' : process.argv[i + 1]; };
const PAGES = {

 basic:'<title>T</title><div>Hello World</div><input placeholder="Empty input"><input placeholder="readonly" readonly><input placeholder="d" disabled><input aria-label="In" value=" "><input value="and a value"><input aria-describedby=p value="and a value and a description"><p id=p>This is a description!</p><select><option>First</option><option>Second</option></select>',
 roledesc:'<div tabindex="-1" aria-roledescription="foo">Hi</div>',orient:'<a href="" role="slider" aria-orientation="vertical">11</a>',auto:'<div role="textbox" aria-autocomplete="list">hi</div>',multi:'<div role="grid" tabindex="-1" aria-multiselectable=true>hey</div>',keys:'<div role="grid" tabindex="-1" aria-keyshortcuts="foo">hey</div>',
 props:'<div role="alert" aria-busy="true">This is an alert</div><div aria-live="polite" aria-atomic="true" aria-relevant="additions text">live</div><div aria-modal="true" role="dialog">m</div><div role="button" aria-errormessage="e" aria-details="e">b</div><div id="e">err</div><div role=treeitem aria-expanded=true aria-level=3 aria-selected=true>t</div>',
 tablist:'<div role="tablist"><div role="tab" aria-selected="true"><b>Tab1</b></div><div role="tab">Tab2</div></div>',
 rich:'<div contenteditable="true">Edit this image: <img src="x.png" alt="my fake image"></div>',richrole:'<div contenteditable="true" role="textbox">Edit this image: <img src="x.png" alt="my fake image"></div>',plain:'<div contenteditable="plaintext-only" role="textbox">Edit this image:<img src="x.png" alt="i"></div>',
 tb:'<div role="textbox" tabindex=0 aria-checked="true" aria-label="my favorite textbox">this is the inner content <img alt="yo" src="x.png"></div>',menu:'<div role="menu" title="My Menu"><div role="menuitem">First Item</div><div role="menuitem">Second Item</div></div>',
 frame:'<iframe srcdoc="<button>in</button>"></iframe><iframe role=presentation srcdoc="<button>b</button>"></iframe>',list:'<ul><li>a</li><li>b<a href="#">c</a></li></ul><h2>t</h2><table><tr><th>h</th></tr><tr><td>d</td></tr></table>',
 aria:'<div id=node1 role=button aria-label=bar></div><img id=n2 alt=bar><h3 id=h>q</h3><div role=heading id=n13>w</div><label id=l>lab<input type=checkbox checked></label><details><summary>s</summary>d</details><progress value=3 max=10></progress><input type=range min=1 max=5 value=2><textarea>multi</textarea><input type=password value=x><input type=search value=q><button aria-pressed=mixed>p</button><div role=button hidden>h</div><span aria-hidden=true>nope</span>',

 divs:'<div><div>x</div></div><div></div><div><span>s</span></div><span>in</span><div><span><b>deep</b></span><i></i></div>',
 br:'<p>one<br>two</p><hr><wbr>',form:'<form><fieldset><legend>L</legend><input type=radio name=a checked>x<input type=radio name=a></fieldset></form><form aria-label=F><input type=submit><input type=button value=B><input type=file><input type=number value=3><input type=email><input type=tel><input type=url></form>',
 sect:'<header>h</header><nav>n</nav><main>m<article>a<header>ah</header></article></main><aside>as</aside><footer>f</footer><section>s</section><section aria-label=x>s</section><address>ad</address><blockquote>q</blockquote><figure>f<figcaption>c</figcaption></figure><dl><dt>t</dt><dd>d</dd></dl><pre>pre</pre><search>s</search><hgroup>h</hgroup><menu><li>m</menu>',
 inline:'<em>e</em><strong>s</strong><code>c</code><mark>m</mark><sub>s</sub><sup>p</sup><del>d</del><ins>i</ins><time>t</time><abbr title=long>a</abbr><kbd>k</kbd><samp>sa</samp><var>v</var><cite>ci</cite><dfn>df</dfn><small>sm</small><u>u</u><s>s</s>',
 media:'<img src=x.png><img src=x.png alt=""><img src=x.png alt="A"><img src=x.png title=T><svg width=10 height=10><title>st</title><rect width=5 height=5 /></svg><svg width=10 height=10></svg><canvas width=5 height=5></canvas>',
 sel:'<select><optgroup label=G><option>1<option selected>2</optgroup></select><select size=3><option>x</select><datalist id=dl><option value=1></datalist><input list=dl><output>o</output><progress></progress>',
 hid:'<div style="display:none">no</div><div style="visibility:hidden">v</div><div aria-hidden=true>ah</div><div hidden id=lab>Name</div><button aria-labelledby=lab>b</button><div inert>in</div><div role=none>none</div><ul role=presentation><li>x</ul><div role=presentation><button>p</button></div>',
 pos:'<div style="position:absolute;left:0;top:0"></div><div style="overflow:auto;height:20px"><div style="height:99px"></div></div><div onclick="1"></div><div onclick="1">t</div><div tabindex=0></div><div style="position:relative"><div>r</div></div><div id=x></div><div title=tt></div><div title=tt>x</div><div lang=fr>x</div>',
 tbl:'<table><caption>Cap</caption><thead><tr><th scope=col>h<th scope=row>r</thead><tbody><tr><td>1<td colspan=2>2</tbody><tfoot><tr><td>f</tfoot></table><table role=presentation><tr><td>l</table><div role=grid><div role=row><div role=gridcell aria-selected=true aria-colindex=2>g</div><div role=rowheader>rh</div></div></div>',
 roles:'<div role=tree><div role=treeitem aria-expanded=true aria-level=3 aria-selected=true>t<div role=group><div role=treeitem>k</div></div></div></div><div role=listbox><div role=option aria-selected=true>o</div><div role=option>o2</div></div><div role=radiogroup><div role=radio aria-checked=true>r</div></div><div role=switch aria-checked=false>s</div><div role=checkbox>c</div><div role=progressbar aria-valuenow=5 aria-valuemin=1 aria-valuemax=9 aria-valuetext=five></div><div role=spinbutton aria-valuenow=2></div><div role=scrollbar aria-valuenow=2></div><div role=meter aria-valuenow=2></div><div role=combobox aria-expanded=false aria-haspopup=listbox>c</div><div role=menubar></div><div role=toolbar></div><div role=tooltip>tt</div><div role=status>s</div><div role=log>l</div><div role=timer>ti</div><div role=marquee>mq</div><div role=separator></div><div role=separator tabindex=0 aria-valuenow=3></div><div role=img aria-label=i></div><div role=math></div><div role=note></div><div role=feed></div><div role=application>a</div><div role=document>d</div><div role=region>r</div><div role=region aria-label=z>r</div><div role=searchbox></div><div role=alertdialog></div><div role=directory></div><div role="foo button">fb</div><div role=heading aria-level=4>h4</div>',
 attrs:'<button disabled>d</button><button aria-disabled=true>d</button><button aria-expanded=false aria-controls=q aria-haspopup=true>x</button><p id=q>q</p><input required aria-invalid=true><input type=checkbox required><input aria-invalid=spelling value=x><a href="#" aria-current=page>c</a><div role=button aria-describedby=q aria-flowto=q aria-owns=q>o</div><button title=t></button><button title=t>n</button><button aria-description=ad>n</button><a>plain</a><textarea readonly placeholder=ph title=ti></textarea><label for=z>Z</label><input id=z><input placeholder=pp aria-label=al><button accesskey=k>ak</button><fieldset disabled><button>fd</button></fieldset><div role=button tabindex=-1 aria-roledescription=rd>x</div>',
 shadow:'<div id=host>light<p slot=a>slotted</p></div><script>document.getElementById("host").attachShadow({mode:"open"}).innerHTML="<b>sh</b><slot name=a></slot><slot></slot><button><slot name=zz>fallback</slot></button>"</script>',
 css:'<style>.a::before{content:"B"}.b::after{content:"A"}.c{text-transform:uppercase}</style><div class=a>x</div><button class=b>y</button><p class=c>low</p><p style="white-space:pre">a  b\nc</p><p>  sp   ace  <b> z </b> </p><p style="display:contents">dc</p><button><img alt=ic src=x><span style="display:block">bl</span>il</button><h1>H <a href=#>L</a></h1>'
};

const short = o => o === undefined ? undefined : `${o.type}:${JSON.stringify(o.value)}`;
async function tree(cdp) {
  const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  const by = new Map(nodes.map(n => [n.nodeId, n]));
  const out = [];
  const go = (n, depth) => {
    if (!n) return;
    const props = (n.properties ?? []).map(p => `${p.name}=${short(p.value)}${p.value.relatedNodes ? '~' + p.value.relatedNodes.map(r => r.idref ?? '').join() : ''}`).join(' ');
    out.push('  '.repeat(depth) + [n.ignored ? `ignored(${(n.ignoredReasons ?? []).map(r => r.name).join()})` : '', short(n.role), short(n.name), n.description && 'description=' + short(n.description), n.value && 'value=' + short(n.value), props].filter(Boolean).join(' '));
    for (const k of n.childIds) go(by.get(k), depth + 1);
  };
  go(nodes[0], 0);
  return out;
}

const exe = record ? '/usr/bin/google-chrome' : process.argv[2];
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage();
const cdp = await page.context().newCDPSession(page);
await cdp.send('Accessibility.enable');
const want = record ? {} : JSON.parse(fs.readFileSync(FILE, 'utf8'));
let good = 0, all = 0;
for (const [name, html] of Object.entries(PAGES)) {
  if (!name.includes(arg('filter'))) continue;
  await page.setContent(html);
  // Pictures that can't be had have failed by then.
  await page.waitForTimeout(40);
  const got = await tree(cdp);
  if (record) { want[name] = got; continue; }
  all++;
  const bad = [];
  for (let i = 0; i < Math.max(got.length, want[name].length); i++) if (got[i] !== want[name][i]) { bad.push(`    Chrome: ${want[name][i]}\n    here:   ${got[i]}`); break; }
  if (bad.length) console.log(`FAIL ${name}\n${bad.join('\n')}`); else good++;
}
await browser.close();
if (record) fs.writeFileSync(FILE, JSON.stringify(want, null, 1) + '\n'); else console.log(`axtree: ${good}/${all}`);
process.exit(!record && good < all ? 1 : 0);
