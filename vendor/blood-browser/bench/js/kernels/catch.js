(function() {
  function checked(i) { if (!(i&7)) throw i; return 2 }
  let s = 0;
  for (let i=0; i<40000; i++) {
    try { s += checked(i) } catch (x) { s += x }
  }
  return s;
})()
