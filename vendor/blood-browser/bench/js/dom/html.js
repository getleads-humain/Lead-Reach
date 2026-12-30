const markup = '<li class="entry" data-index="2"><a>item &amp; text</a></li>'.repeat(5000);
function run() {
  root.innerHTML = markup;
  return root.children.length + ':' + root.lastChild.textContent;
}
