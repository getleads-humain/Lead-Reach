// Probe the mapper input directly, without depending on Puppeteer's fallback.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

async function test(executablePath) {
  const b = await chromium.launch({executablePath});
  try {
    const p = await b.newPage();
    await p.goto('data:text/html,<button id="x">Tea</button>');
    const s = await p.context().newCDPSession(p);
    const evaluate = async (expression, options = {}) => {
      const {result} = await s.send('Runtime.evaluate', {
        expression, serializationOptions: {serialization:'deep', ...options},
      });
      return result.deepSerializedValue;
    };
    assert.deepEqual(await evaluate('21*2'), {type:'number', value:42});
    assert.deepEqual(await evaluate('[-0,NaN,42n,undefined,null]'), {type:'array', value:[
      {type:'number',value:'-0'}, {type:'number',value:'NaN'}, {type:'bigint',value:'42'},
      {type:'undefined'}, {type:'null'}
    ]});
    assert.deepEqual(await evaluate('({k:[1]})', {maxDepth:1}),
      {type:'object',value:[['k',{type:'array'}]]});
    assert.deepEqual(await evaluate('new Date(0)'), {type:'date',value:'1970-01-01T00:00:00.000Z'});
    assert.deepEqual(await evaluate('/hello/gi'), {type:'regexp',value:{pattern:'hello',flags:'gi'}});
    const {value:[a, b2]} = await evaluate('(()=>{const o={};o.self=o;return [o,o]})()');
    assert(Number.isInteger(a.weakLocalObjectReference));
    assert.equal(a.value[0][1].weakLocalObjectReference, a.weakLocalObjectReference);
    assert.deepEqual(b2, a.value[0][1]);
    const node = await evaluate('document.querySelector("button")', {additionalParameters:{maxNodeDepth:1}});
    assert.equal(node.type, 'node');
    assert.equal(node.value.attributes.id, 'x');
    assert.equal(node.value.children[0].value.nodeValue, 'Tea');
    const {frameTree} = await s.send('Page.getFrameTree');
    assert.equal(node.value.loaderId, frameTree.frame.loaderId);
    assert.deepEqual(await evaluate('window'), {type:'window',value:{context:frameTree.frame.id}});
    const {result} = await s.send('Runtime.evaluate', {expression:'({a:5})'});
    const response = await s.send('Runtime.callFunctionOn', {objectId:result.objectId,
      functionDeclaration:'function(){return this.a}',serializationOptions:{serialization:'deep'}});
    assert.deepEqual(response.result.deepSerializedValue, {type:'number',value:5});
    console.log('PASS', executablePath);
  } finally { await b.close(); }
}

test(process.argv[2]).catch(e => { console.error(e); process.exitCode = 1; });
