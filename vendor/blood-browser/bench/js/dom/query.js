root.innerHTML = '<div><a class="label" data-row="1">row</a></div>'.repeat(100);
function run() {
  let result = 0;
  for (let i=0; i<5000; i++) {
    let a = root.querySelector('div .label');
    if (a === root.firstChild.firstChild) result++;
  }
  return result;
}
