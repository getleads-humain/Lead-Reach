// Regression: without this event chromedp never requests a document root
// after navigation, so selectors keep polling an empty tree.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

async function test(executablePath) {
  const browser = await chromium.launch({executablePath});
  try {
    const page = await browser.newPage();
    const [a, b] = await Promise.all([0, 1].map(() => page.context().newCDPSession(page)));
    const events = [[], []];
    for (const [i, session] of [a, b].entries()) {
      await session.send('Page.enable');
      session.on('Page.frameNavigated', ({frame}) => {
        if (!frame.parentId) events[i].push('commit');
      });
      session.on('DOM.documentUpdated', () => events[i].push('invalidate'));
    }
    await a.send('DOM.enable');
    await page.goto('data:text/html,<p>one</p>');
    // Chrome can issue more than one invalidation during parsing. Flush
    // both sessions and assert ordering and isolation, not multiplicity.
    await a.send('DOM.disable');
    assert.equal(events[0][0], 'commit');
    assert(events[0].includes('invalidate'));
    const {root} = await b.send('DOM.getDocument');
    assert(root.nodeId);
    assert.deepEqual(events[1], ['commit']);
    events.forEach(list => list.length = 0);
    await page.goto('data:text/html,<main><p>two</p><p>three</p></main>');
    await a.send('Page.getFrameTree');
    const next = await b.send('DOM.getDocument');
    assert.deepEqual(events[0], ['commit']);
    assert.equal(events[1][0], 'commit');
    assert(events[1].includes('invalidate'));
    const known = new Set();
    function visit(node) {
      known.add(node.nodeId);
      for (const child of node.children ?? []) visit(child);
    }
    visit(next.root);
    const parents = [];
    b.on('DOM.setChildNodes', ({parentId, nodes}) => {
      parents.push({parentId, alreadyKnown: known.has(parentId)});
      nodes.forEach(visit);
    });
    const query = {nodeId:next.root.nodeId, selector:'p'};
    const {nodeIds} = await b.send('DOM.querySelectorAll', query);
    assert.equal(nodeIds.length, 2);
    assert(nodeIds.every(id => known.has(id)), 'query returned an unknown child');
    assert(parents.every(p => p.alreadyKnown), 'child before parent');
    const before = parents.length;
    const {nodeId} = await b.send('DOM.querySelector', query);
    assert.equal(nodeId, nodeIds[0]);
    assert.equal(parents.length, before, 'sent the same children twice');
    const fresh = await b.send('DOM.getDocument', {depth:0});
    const updates = [];
    b.on('DOM.setChildNodes', e => updates.push(e));
    await b.send('DOM.requestChildNodes', {nodeId:fresh.root.nodeId, depth:1});
    assert(updates.some(e => e.parentId === fresh.root.nodeId && e.nodes.some(n => n.localName === 'html')));
    for (const [query, expected] of [['main > p', 2], ['/html/body/main/p[2]', 1], ['three', 1]]) {
      const {searchId, resultCount} = await b.send('DOM.performSearch', {query});
      assert.equal(resultCount, expected);
      const slice = {searchId, fromIndex:0, toIndex:resultCount};
      const {nodeIds} = await b.send('DOM.getSearchResults', slice);
      assert.equal(nodeIds.length, resultCount);
      assert(nodeIds.every(id => id > 0));
      await assert.rejects(b.send('DOM.getSearchResults', {...slice,toIndex:resultCount+1}));
      await b.send('DOM.discardSearchResults', {searchId});
      await assert.rejects(b.send('DOM.getSearchResults', slice));
    }
    const changes = [];
    b.on('DOM.attributeModified', e => changes.push([e.name, e.value]));
    b.on('DOM.attributeRemoved', e => changes.push([e.name, null]));
    const edited = await b.send('DOM.querySelector', {nodeId:fresh.root.nodeId, selector:'main'});
    await b.send('DOM.setAttributeValue', {...edited, name:'title', value:'old'});
    await b.send('DOM.setAttributesAsText', {...edited, name:'title', text:'id="new" data-test="x &amp; y"'});
    const attrs = await b.send('DOM.getAttributes', edited);
    assert.deepEqual(attrs.attributes, ['id','new','data-test','x & y']);
    await b.send('DOM.removeAttribute', {...edited, name:'data-test'});
    assert.equal(await page.locator('#new').count(), 1);
    assert(changes.some(([k,v]) => k === 'title' && v === 'old'));
    assert(changes.some(([k,v]) => k === 'title' && v === null));
    assert(changes.some(([k,v]) => k === 'data-test' && v === 'x & y'));
    assert(changes.some(([k,v]) => k === 'data-test' && v === null));
    const nodes = [];
    b.on('DOM.setChildNodes', ({nodes: children}) => nodes.push(...children));
    const tree = await b.send('DOM.getDocument', {depth: 1});
    await b.send('DOM.querySelector', {nodeId: tree.root.nodeId, selector:'p'});
    const leaf = nodes.find(n => n.localName === 'p').children[0];
    assert.equal(leaf.nodeName, '#text');
    const changed = [];
    b.on('DOM.characterDataModified', event => changed.push(event));
    await b.send('DOM.setNodeValue', {nodeId:leaf.nodeId, value:'changed'});
    assert.equal(await page.locator('p').first().textContent(), 'changed');
    assert(changed.some(e => e.nodeId === leaf.nodeId && e.characterData === 'changed'));

    const tab = page.waitForEvent('popup', {timeout: 10000});
    await page.evaluate(() => { window.open('about:blank'); });
    const popup = await tab;
    await popup.setContent('<button id="popup-button">Claim</button>');
    const session = await popup.context().newCDPSession(popup);
    await session.send('DOM.enable');
    await session.send('DOM.getDocument');
    const {searchId, resultCount} = await session.send('DOM.performSearch', {query:'//button'});
    assert.equal(resultCount, 1);
    const ids = await session.send('DOM.getSearchResults', {searchId,fromIndex:0,toIndex:1});
    const {node} = await session.send('DOM.describeNode', {nodeId:ids.nodeIds[0]});
    assert.equal(node.localName, 'button');
    assert(node.attributes.includes('popup-button'));
    await popup.close();
    await page.goto('data:text/html,' + encodeURIComponent('<iframe srcdoc="<button>Inside</button>"></iframe>'));
    const top = await b.send('DOM.getDocument', {depth:2});
    nodes.length = 0;
    await b.send('DOM.querySelector', {nodeId:top.root.nodeId, selector:'iframe'});
    const frame = nodes.find(n => n.localName === 'iframe');
    assert(frame?.contentDocument?.nodeId, 'frame should expose a document root');
    const child = await b.send('DOM.querySelector', {nodeId:frame.contentDocument.nodeId, selector:'button'});
    assert(child.nodeId && nodes.some(n => n.nodeId === child.nodeId));
    console.log('PASS', executablePath);
  } finally { await browser.close(); }
}

test(process.argv[2]).catch(e => { console.error(e); process.exitCode = 1; });
