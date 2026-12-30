root.innerHTML = '<div><span>row</span></div>'.repeat(2000) + '<button id=save></button>';
function run() {
  let matches = 0;
  for (let i = 0; i < 1000; i++) {
    matches += root.querySelectorAll('#save').length;
    matches += root.querySelectorAll('#missing').length;
  }
  return matches;
}
