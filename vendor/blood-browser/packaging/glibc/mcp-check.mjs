// An MCP session over stdio, one request at a time: initialize, goto example.com, tree.
//   node packaging/glibc/mcp-check.mjs COMMAND [ARG ...]      e.g. docker exec -i NAME blood-browser mcp
// Every line on stdout must be JSON-RPC. Exits 0 when the tree has the page text and the server ends at EOF.
import { spawn } from 'node:child_process';
const [command, ...args] = process.argv.slice(2);
const child = spawn(command, args, { stdio: ['pipe', 'pipe', 'inherit'] });
const steps = [
  { method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'mcp-check', version: '1' } } },
  { method: 'tools/call', params: { name: 'goto', arguments: { url: 'https://example.com/' } } },
  { method: 'tools/call', params: { name: 'tree', arguments: {} } },
];
let step = 0, buffer = '', heading = false, bad = '';
const send = () => {
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: step + 1, ...steps[step] }) + '\n');
};
child.stdout.on('data', (data) => {
  buffer += data;
  let i;
  while ((i = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, i);
    buffer = buffer.slice(i + 1);
    let msg;
    try { msg = JSON.parse(line); } catch { bad ||= line; continue; }
    if (msg.jsonrpc !== '2.0') bad ||= line;
    if (msg.id !== step + 1) continue;
    if (msg.error || msg.result?.isError) { console.error('mcp: ' + line.slice(0, 300)); child.stdin.end(); return; }
    if (step === 0) child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
    if (step === 2) { heading = JSON.stringify(msg.result).includes("documentation examples"); if (!heading) console.error(line.slice(0, 600)); }
    if (++step < steps.length) send(); else child.stdin.end();
  }
});
const timer = setTimeout(() => { console.error('mcp: timed out at step ' + step); child.kill('SIGKILL'); }, 90000);
child.on('exit', (code) => {
  clearTimeout(timer);
  if (bad) console.error('mcp: not JSON-RPC on stdout: ' + bad.slice(0, 200));
  console.log(`mcp: ${step}/${steps.length} replies, text ${heading ? 'found' : 'missing'}, exit ${code}`);
  process.exit(step === steps.length && heading && !bad && code === 0 ? 0 : 1);
});
send();
