(function() {
  function difference(a,b) { return a-b }
  let sum = 0;
  for (let i=0; i<100000; i++) sum += difference(i&63,i&31);
  return sum;
})()
