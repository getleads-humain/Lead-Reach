// Additional diagnostics ONLY: do not change the normal reporter or outcomes.
const fs = require('node:fs');
const path = require('node:path');
const Reporter = require('../suites/reporter.cjs');

module.exports = class GuardReporter extends Reporter {
  constructor(runner) {
    super(runner);
    runner.on('fail', (test, err) => {
      if (test.type !== 'test' || String(err) !== 'UnsupportedOperation') return;
      const id = path.relative('test/build',test.file) + '::' + test.fullTitle();
      const first = err.stack?.split('\n')[1] ?? '';
      const location = first.match(/puppeteer-core\/(src|lib)\/([a-zA-Z/]+)\/(\w+)\.(js|ts):(\d+):\d+/);
      if (!location) return;
      const [,dir,mod,base,ext,line] = location;
      const file = dir + '/' + mod + '/' + base + '.' + ext;
      const lines = fs.readFileSync('packages/puppeteer-core/' + file, 'utf8').split('\n');
      // Record the exact throwing site and guard only, never raw stack
      // traces, function arguments, paths outside the package, or payloads.
      const guard = lines[Number(line)-2]?.trim();
      const statement = lines[Number(line)-1]?.trim();
      const gated = /^if \(!this\..*cdpSupported\) \{$/.test(guard)
         && statement === 'throw new UnsupportedOperation();';
      fs.appendFileSync(process.env.GUARD_LOG,JSON.stringify({id,file,line,gated})+'\n');
    });
  }
};
