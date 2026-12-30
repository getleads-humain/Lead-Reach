(function() {
  let m = new Map(), s = 0;
  for (let i=0; i<10000; i++) m.set(i,i+7);
  for (let i=0; i<50000; i++) s += m.get(i%10000);
  return s;
})()
