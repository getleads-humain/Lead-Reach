// Dump Acorn's tree in preorder. Compare the position, operator and direct
// operator children of every binary, logical, assignment and conditional node.
// Ignore representation details such as Paren and declaration-only names.
const fs = require('node:fs');
const path = require('node:path');
const [file, target, sourceType] = process.argv.slice(2);
const acorn = require(require.resolve('acorn', {paths: [path.dirname(file)]}));
const source = fs.readFileSync(file, 'utf8');
const ast = acorn.parse(source, {ecmaVersion: 'latest', sourceType});
const bytes = new Uint32Array(source.length + 1);
for (let i = 0, pos = 0; i < source.length; ++i) {
  bytes[i] = pos;
  const cp = source.codePointAt(i);
  pos += cp < 128 ? 1 : cp < 2048 ? 2 : cp < 65536 ? 3 : 4;
  if (cp >= 65536) ++i;
}
bytes[source.length] = Buffer.byteLength(source);
const operators = '+ - * / % ** << >> >>> & | ^ == != === !== < <= > >= in instanceof'.split(' ');
const special = {Or:'||', And:'&&', Coalesce:'??', Assign:'=', AssignOr:'||=',
  AssignAnd:'&&=', AssignCoalesce:'??=', Cond:'?'};
const byNode = new Map(), actual = new Map();
for (const line of fs.readFileSync(target, 'utf8').split('\n')) {
  if (!line.startsWith('node ')) continue;
  const [, id, kind, pos, flags, a, b, c] = line.split(' ');
  const name = kind.slice(3);
  const op = name === 'Binary' ? operators[flags & 255] :
    name === 'AssignOp' ? operators[flags & 255] + '=' : special[name];
  if (!op) continue;
  byNode.set(id, pos);
  actual.set(+pos, [op, ...(name === 'Cond' ? [a,b,c] : [a,b]).map(x => byNode.get(x) ?? '-')].join(' '));
}
function operator(n) {
  if (!n) return;
  const cond = n.type === 'ConditionalExpression';
  if (!cond && !['AssignmentExpression','LogicalExpression','BinaryExpression'].includes(n.type)) return;
  if (n.left?.type === 'PrivateIdentifier') return;
  const op = cond ? '?' : n.operator;
  // Skip parentheses and comments before the operator.
  const at = (cond ? n.test : n.left).end;
  const skip = /(?:\s|\)|\/\*[\s\S]*?\*\/|\/\/[^\r\n]*)*/y;
  skip.lastIndex = at;
  skip.exec(source);
  return [bytes[skip.lastIndex], op, cond ? [n.test,n.consequent,n.alternate] : [n.left,n.right]];
}
const stack = [[ast,0]];
const fd = fs.openSync(target + '.acorn','w');
let out = '', checked = 0, mismatches = 0;
while (stack.length) {
  const [n, depth] = stack.pop();
  out += depth + ' ' + n.type + ' ' + bytes[n.start] + ' ' + bytes[n.end] + ' ' + (n.operator || '') + '\n';
  if (out.length > 65536) { fs.writeSync(fd, out); out = ''; }
  const op = operator(n);
  if (op) {
    const [pos, sym, children] = op;
    const expect = [sym, ...children.map(x => operator(x)?.[0] ?? '-')].join(' ');
    ++checked;
    if (actual.get(pos) !== expect && ++mismatches <= 4)
      console.error('at', pos, 'Acorn:',expect,'Blood:',actual.get(pos));
    actual.delete(pos);
  }
  const children = [];
  for (const value of Object.values(n)) {
    if (Array.isArray(value)) {
      for (const item of value) if (item?.type) children.push(item);
    } else if (value?.type) children.push(value);
  }
  for (let i = children.length; i--;) stack.push([children[i], depth+1]);
}
fs.writeSync(fd, out);
fs.closeSync(fd);
console.log('  Acorn:', checked, 'operator trees;', mismatches, 'different,', actual.size, 'extra');
if (mismatches || actual.size) process.exitCode = 1;
