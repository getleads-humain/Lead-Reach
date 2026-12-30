(function() {
  let xs = [], sum = 0;
  for (let i=0; i<1000; i++) xs.push(i);
  for (let j=0; j<100; j++) for (const x of xs) sum += x;
  return sum;
})()
