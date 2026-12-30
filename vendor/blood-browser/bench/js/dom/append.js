const nodes = [];
for (let i=0; i<10000; i++) nodes.push(document.createElement('li'));
function run() {
  for (let i=0; i<nodes.length; i++) root.appendChild(nodes[i]);
  return root.childNodes.length + ':' + (root.lastChild === nodes[9999]);
}
