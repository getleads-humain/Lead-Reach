function run() {
  let total = 0;
  for (let i=0; i<500000; i++) total += root.nodeType;
  return total;
}
