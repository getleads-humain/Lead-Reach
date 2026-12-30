// Content audit only, outside measured intervals. Never use an engine's
// Markdown as the sole oracle, including when both converters agree.
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {cache,names} from './browsers.mjs';
import {sha} from '../tests/lab/util.mjs';
import {textSimilarity} from '../tests/lab/score.mjs';

let reader;
const digest='4d124568b8d4490df72fea8aa0f9a144c5b581b0de0eb63d3a996104b2797edc';
export function parser() {
  if(!reader) {
    const file=cache+'/node_modules/commonmark/dist/commonmark.js';
    if(sha(fs.readFileSync(file))!==digest) throw Error('Run bench/setup.sh: expected CommonMark 0.31.2');
    reader=new (createRequire(import.meta.url)(file).Parser)();
  }
  return reader;
}

export const normalize=s=>s.normalize('NFC').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();

// Keep visible labels and code, not URLs, image alt metadata, list numbers,
// Markdown delimiters or fenced-code language annotations. The input oracle
// is already plain rendered text and must not itself be parsed as Markdown.
export function words(buf) {
  const walker=parser().parse(buf.toString('utf8')).walker(), pieces=[];
  let e, image=0;
  while((e=walker.next())) {
    const {type,literal}=e.node;
    if(type==='image') {image+=e.entering?1:-1; continue;}
    if(image || !e.entering) continue;
    if(type==='text' || type==='code') pieces.push(literal);
    else if(type==='code_block') pieces.push(' ',literal,' ');
    else if(type==='html_block') pieces.push(' ',literal.replace(/<[^>]*>/g,' '),' ');
    else if(['paragraph','heading','linebreak','softbreak','item'].includes(type)) pieces.push(' ');
  }
  return normalize(pieces.join(''));
}

export function audit(reference,outputs) {
  const gold=normalize(reference);
  const docs=Object.fromEntries(names.map(n=>[n,words(outputs[n].markdown)]));
  const result={referenceChars:gold.length,referenceHash:sha(gold),checks:{},pairs:{}};
  const failures=[];
  if(!gold) failures.push('no visible words in lab text');
  for(const [i,n] of names.entries()){
    const s=docs[n], score=textSimilarity(s,gold);
    result.checks[n]={chars:s.length,hash:sha(s),visible:score};
    if(!s) failures.push('no words: '+n);
    else if(score<.95) failures.push('visible text: '+n);
    for(const other of names.slice(i+1)){
      const key=n+'/'+other, pair=textSimilarity(s,docs[other]);
      result.pairs[key]=pair;
      if(pair<.95) failures.push('pair: '+key);
    }
  }
  if(failures.length) result.reason=failures.join('; ');
  return result;
}
