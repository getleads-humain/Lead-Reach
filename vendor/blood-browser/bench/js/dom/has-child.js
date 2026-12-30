root.appendChild(document.createElement('span'));
function run() {
  let count = 0;
  for (let i=0; i<500000; i++) if (root.hasChildNodes()) count++;
  return count;
}
