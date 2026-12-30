const item = document.createElement('div');
function run() {
  let n = 0;
  for (let i=0; i<20000; i++) {
    item.setAttribute('data-state', (i&1) ? 'visible' : 'off');
    n += item.getAttribute('data-state').length;
  }
  return n;
}
