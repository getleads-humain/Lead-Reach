import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';

import {collect, filterRegex, jsLiteral, pairedSelection, pool, run} from './util.mjs';
import {inertMarkup} from './markup.mjs';
import {shell} from './sh.mjs';
for (const [pattern, value, expected] of [['.*','x',true],['foo.*bar','fooZZbar',false],['foo|bar','bar',true],['^foo','foobar',true],['bar$','foobar',true]]) assert.equal(filterRegex(pattern).test(value), expected);
assert.deepEqual(Function(`return ${jsLiteral({quote:'\"', tag:'<x>'})}`)(), {quote:'\"', tag:'<x>'});
console.log('lab util filters and literals: ok');

const paired=pairedSelection('@paired');
for (const id of ['gen/site-shop/0-en-1280','gen/text/font-liberation-sans-13','gen/huge/log-page']) assert(paired.test(id),id);
for (const id of ['gen/site-shop/1-en-1280','gen/site-shopper/1-en-1280','gen/other']) assert.equal(paired.test(id), false, id);
assert(pairedSelection('^calendar-|^tabs-').test('calendar-one'));
assert(pairedSelection('^calendar-|^tabs-').test('tabs-two'));
assert(!pairedSelection('^calendar-|^tabs-').test('other'));

// Callers can safely release shared resources once the pool rejects.
{
  const failure = new Error('worker failed'), started = [];
  let finished = false;
  await assert.rejects(pool([0, 1, 2], 2, async item => {
    started.push(item);
    if (item === 0) throw failure;
    await new Promise(resolve => setImmediate(resolve));
    finished = true;
  }), error => error === failure);
  assert.equal(finished, true);
  assert.deepEqual(started, [0, 1]);
}

const children = new Set();
const spaced = await run('node',['-e','console.log(process.argv[1])','two words'],{children});
assert.equal(spaced.stdout.toString().trim(),'two words');
assert.equal(children.size,0);
// Each pipe has its own byte budget, even if one write is larger than the limit.
const capped = await run(process.execPath, ['-e', 'process.stdout.write("abcdef");process.stderr.write("123456")'], {cap:3});
assert.equal(capped.code,0);
assert.deepEqual(capped.stdout,Buffer.from('abc'));
assert.equal(capped.stderr,'123');
// Deterministic split chunks retain only each stream's remaining budget, then keep draining.
const fakeChild = () => {
  const child = new EventEmitter();
  child.pid = undefined;
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  return child;
};
const split = fakeChild();
const splitResult = collect(split, {cap:5, timeout:1000});
split.stdout.emit('data', Buffer.from('abc'));
split.stderr.emit('data', Buffer.from('12'));
split.stdout.emit('data', Buffer.from('defg'));
split.stderr.emit('data', Buffer.from('34567'));
split.stdout.emit('data', Buffer.from('after-cap'));
split.stderr.emit('data', Buffer.from('after-cap'));
split.emit('close', 0, null);
const splitCapped = await splitResult;
assert.equal(splitCapped.code, 0);
assert.deepEqual(splitCapped.stdout, Buffer.from('abcde'));
assert.equal(splitCapped.stderr, '12345');
const zero = fakeChild();
const zeroResult = collect(zero, {cap:0, timeout:1000});
zero.stdout.emit('data', Buffer.from('output'));
zero.stderr.emit('data', Buffer.from('errors'));
zero.emit('close', 0, null);
const zeroCapped = await zeroResult;
assert.equal(zeroCapped.code, 0);
assert.deepEqual(zeroCapped.stdout, Buffer.alloc(0));
assert.equal(zeroCapped.stderr, '');
const timed = await run('node',['-e','setTimeout(()=>{},10000)'],{timeout:20,children});
assert(timed.timedOut); assert.equal(children.size,0);
const failed = await shell('false; echo never',{env:{PATH:process.env.PATH}});
assert.notEqual(failed.code,0); assert.equal(failed.stdout.toString(),'');
const clean = await shell('printf "$HOME|$INHERITED"',{env:{HOME:'/clean',PATH:process.env.PATH}});
assert.equal(clean.stdout.toString(),'/clean|');
const shellTimed = await shell('sleep 10',{timeout:20,children,env:{PATH:process.env.PATH}});
assert(shellTimed.timedOut); assert.equal(children.size,0);

// Fixture markup keeps visible text while ignoring scripts and comments.
assert.equal(inertMarkup('<script>const marker = "<!--";</script><main>Visible</main><!-- end -->'), ' <main>Visible</main> ');
assert.equal(inertMarkup('<!-- <script>bad()</script> --><main>Visible</main>'), ' <main>Visible</main>');
assert.equal(inertMarkup('<script-custom>keep</script-custom><main>Visible</main>'), '<script-custom>keep</script-custom><main>Visible</main>');
assert.equal(inertMarkup('<SCRIPT data-note=">">const text = "😀";</SCRIPT attr="x"><main>Visible</main>'), ' <main>Visible</main>');
assert.equal(inertMarkup('<div data-note="<!--">Visible</div><!-- hidden -->'), '<div data-note="<!--">Visible</div> ');
assert.equal(inertMarkup('<script>ignored</script data-x=">"><main>Visible</main>'), ' <main>Visible</main>');
// A literal less-than sign in text must not consume the following tag.
assert.equal(inertMarkup('1 < 2<script>hidden()</script>3'), '1 < 2 3');
assert.equal(inertMarkup('a <3<!-- hidden -->b'), 'a <3 b');
assert.equal(inertMarkup('<<script>hidden()</script>'), '< ');
