// Device-level check on real PNG samples, without assuming host fontconfig.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {decode} from '../lab/png.mjs';

const bin=process.argv[2];
if(!bin) throw Error('usage: node tests/paint/text-aa.mjs BINARY');
const html='<!doctype html><body style="color:black;font:19px Arial">Black lettering 1234</body>';
function pixels(extra){
  const png=execFileSync(bin,['screenshot','--viewport','320x70','--html',html,...extra],{timeout:10000});
  return decode(png).data;
}
function count(data) {
  let partial=0, chromatic=0;
  for(let i=0;i<data.length;i+=4) {
    const [r,g,b,a]=data.subarray(i,i+4);
    if(a>0 && (r!==g || g!==b)) chromatic++;
    if((a>0 && a<255) || (r>0 && r<255)) partial++;
  }
  assert.ok(partial>0,'expected antialiased glyph coverage');
  return chromatic;
}
const defaultPixels=pixels([]);
assert.deepEqual(defaultPixels,pixels(['--text-aa','grayscale']));
assert.equal(count(defaultPixels),0);
const subpixels=count(pixels(['--text-aa','lcd']));
assert.ok(subpixels>0,'explicit LCD must draw colored subpixels');
assert.equal(count(pixels(['--transparent','--text-aa','lcd'])),0);
console.log('grayscale: 0 colored edge pixels; LCD:',subpixels,'; transparent: 0');
