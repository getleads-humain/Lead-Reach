// Journal the inventory before running. A failed beforeAll or a dead worker
// must not make all its descendants disappear from the comparison.
const fs = require('node:fs');
const path = require('node:path');
function record(id, status, error = '', ms = 0) {
  const clean = String(error).replace(/\x1b\[[0-9;]*m/g, '').slice(0, 10000);
  fs.appendFileSync(process.env.JOURNAL, JSON.stringify({id, status, error: clean, ms}) + '\n');
}
function pw(test) {
  return path.relative('tests', test.location.file) + '::' + test.titlePath().slice(3).join(' › ');
}
function pp(test) {
  return path.relative('test/build', test.file) + '::' + test.fullTitle();
}

module.exports = class Reporter {
  onBegin(config, suite) {
    for (const test of suite.allTests()) record(pw(test), 'missing');
  }
  onTestBegin(test) { record(pw(test), 'running'); }
  onTestEnd(test, result) {
    record(pw(test), result.status, result.errors.map(e => e.message || e.value).join('\n'), result.duration);
  }
  onError(e) { console.error(e); }

  constructor(runner) {
    if (!runner?.suite) return; // Playwright constructs us without a runner.
    const queued = new Set();
    runner.on('start', () => runner.suite.eachTest(test => {
      if (runner._grep.test(test.fullTitle())) {
        queued.add(test);
        record(pp(test), 'missing');
      }
    }));
    runner.on('test', t => {
      queued.delete(t);
      record(pp(t), 'running');
    });
    runner.on('pass', t => record(pp(t), 'passed', '', t.duration));
    runner.on('pending', t => {
      queued.delete(t);
      record(pp(t), 'skipped');
    });
    runner.on('fail', (t, err) => {
      const status = err.code === 'ERR_MOCHA_TIMEOUT' ? 'timedOut' : 'failed';
      if (t.type === 'hook') {
        console.error(t.fullTitle(), err);
        // A broken fixture can prevent a whole describe block running.
        // Keep the reason on each affected ID; if Mocha continues, the
        // subsequent actual test result takes precedence.
        t.parent.eachTest(test => {
          if (queued.has(test)) record(pp(test), 'blocked', err);
        });
        if (t.ctx?.currentTest) record(pp(t.ctx.currentTest), status, err);
      } else record(pp(t), status, err, t.duration);
    });
  }
};
