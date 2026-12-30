root.className = 'item card active visible flex gap-2 p-4 rounded border shadow hover selected';
function run() {
  const classes = root.classList;
  let sum = 0;
  for (let pass = 0; pass < 2000; pass++) {
    for (let i = 0; i < classes.length; i++) sum += classes[i].length;
  }
  return sum;
}
