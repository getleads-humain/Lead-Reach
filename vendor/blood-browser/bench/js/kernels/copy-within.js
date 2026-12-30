(function() {
  const rows = [];
  for (let i = 0; i < 8192; i++) rows.push(i);
  let sum = 0;
  for (let i = 0; i < 128; i++) {
    rows.copyWithin(0, 32);
    sum += rows[0];
  }
  return sum;
})()
