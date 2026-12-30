function run() {
  let last;
  for (let i=0; i<20000; i++) last=document.createElement('span');
  return last.tagName + ':' + last.nodeType;
}
