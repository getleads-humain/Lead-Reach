(function() {
  let s = 0;
  for (let i=0; i<500; i++)
    for (let j=0; j<1000; j++) s += (j ^ i) & 255;
  return s;
})()
