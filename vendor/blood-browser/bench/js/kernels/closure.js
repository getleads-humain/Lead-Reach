(function() {
  function counter(n) { return x => n += x }
  let add = counter(0), s = 0;
  for (let i=0; i<50000; i++) s += add(i&1);
  return s;
})()
