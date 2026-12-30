(function() {
  let ring = [], s = 0;
  for (let i=0; i<150000; i++) {
    let o = {x:i, y:2};
    ring[i&1023] = o;
    s += o.y;
  }
  return s + ring[0].x;
})()
