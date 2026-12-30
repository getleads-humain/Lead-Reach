(function(a) {
  let s = 0;
  for (let i=0; i<250000; i++) s += a[i&3].x;
  return s;
})([{x:1},{a:1,x:2},{b:1,c:1,x:3},{a:2,x:4,z:5}])
