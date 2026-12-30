(function(o) {
  let s = 0;
  for (let i=0; i<250000; i++) { o.x = i; s += o.x & 31 }
  return s;
})({x:0})
