(function() {
  let a = [], s = 0;
  for (let i=0; i<4096; i++) a.push(i);
  for (let i=0; i<200000; i++) {
    let k = i & 4095;
    a[k] = a[k] + 1;
    s += a[k];
  }
  return s;
})()
