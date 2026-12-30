// Test tooling only. Feed both converters the same saved HTML. Diff the files
// for review; a difference from Turndown isn't necessarily a failure.
const fs = require('node:fs');
const TurndownService = require('turndown');
const [page, output] = process.argv.slice(2);
const html = fs.readFileSync(page, 'utf8');
const service = new TurndownService({
  headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-', emDelimiter: '*'
});
service.remove(['script', 'style', 'template', 'noscript']);
const other = service.turndown(html);
fs.writeFileSync(output + '.turndown', other + '\n');
for (const [name, content] of [['extract', fs.readFileSync(output, 'utf8')], ['turndown', other]]) {
  const count = re => (content.match(re) || []).length;
  console.log(page, name, content.length, 'chars', count(/^#+ /gm), 'headings',
              count(/\]\(/g), 'links/images', count(/^```/gm), 'fence lines');
}
