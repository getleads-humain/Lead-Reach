root.innerHTML = '<header><span>heading</span></header>';
const span = root.querySelector('span');
function run() {
  let seen = 0;
  for (let i=0; i<50000; i++) {
    if (root.firstChild.firstChild === span && span.parentNode.parentNode === root) seen++;
  }
  return seen;
}
