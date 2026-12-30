(function() {
  let a = [], hash = 0;
  for (let i=0; i<4096; i++) a.push((i*1753)%4096);
  a.sort((a,b) => a-b);
  for (let i=0; i<a.length; i++) hash = (hash*31 + a[i])|0;
  return hash;
})()
