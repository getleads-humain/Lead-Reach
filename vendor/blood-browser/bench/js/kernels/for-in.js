(function() {
  let sum = 0;
  const o = {price:1, color:2, category:3, weight:4};
  for (let j=0; j<20000; j++) for (const k in o) sum += o[k];
  return sum;
})()
