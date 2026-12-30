(function() {
  let a = [];
  for (let i=0; i<20000; i++) a.push(i);
  return a.filter(x => x%3).map(x => 2*x).reduce((a,b) => a+b, 0);
})()
