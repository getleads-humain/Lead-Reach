// Synthetic pagination and schema edge cases, not a browser support claim.
import assert from 'node:assert/strict';
import {collect,render} from '../../tools/docs/mcp.mjs';

const schema={type:'object',properties:{p:{type:'string',enum:['a|b','`']}},required:['p'],additionalProperties:false};
const a={name:'a',inputSchema:schema,description:'<tag>\n{1+1}',annotations:{readOnlyHint:false}};
const b={name:'b',inputSchema:{type:'object'},outputSchema:{type:'object'}};
let n=0;
const tools=await collect({listTools({cursor}) {
  if(++n===1) {assert.equal(cursor,undefined);return {tools:[b],nextCursor:'two'};}
  assert.equal(cursor,'two');
  return {tools:[a]};
}});
assert.equal(n,2);
assert.deepEqual(tools,[a,b]);
const source=render(tools);
assert(!source.includes('<tag>') && !source.includes('{1+1}'));
assert.match(source,/\| `a` \| .* \| `p` \| None \|/);
assert(source.includes('a\\u007cb') && source.includes('\\u0060'));
assert(source.includes('"additionalProperties":false'));
assert(source.includes('| Tool | `readOnlyHint` |') && source.includes('| `a` | `false` |'));
assert(source.includes('output: `{"type":"object"}`'));
const different={...b,inputSchema:{type:'object',properties:{p:{type:'integer',maximum:5}}}};
const split=render([a,different]);
assert(split.includes('`p` for `a`') && split.includes('`p` for `b`') && split.includes('maximum 5'));
assert(!split.includes('Optional on every call'));
assert(render([b,{...b,name:'c',inputSchema:{type:'object',properties:{one:{anyOf:[{type:'number'}]}}}}]).includes('anyOf'));
await assert.rejects(collect({listTools:()=>({tools:[a,a]})}),/duplicate/);
await assert.rejects(collect({listTools:()=>({tools:[],nextCursor:'repeat'})}),/cursor loop/);
await assert.rejects(collect({listTools:()=>({tools:[]})}),/no tools/);
assert.throws(()=>render([{...a,inputSchema:{...schema,required:['missing']}}]),/undeclared/);
console.log('MCP reference: pagination, schema, annotations and escaping passed');
