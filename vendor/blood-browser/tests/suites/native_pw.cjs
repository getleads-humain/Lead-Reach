// Playwright's own BiDi mode for Chromium runs a Chrome-specific CDP mapper in
// the client. For our browser the page-bidi and library-bidi suites replace just
// that launch: the standalone WebDriver endpoint, with no CDP to fall back on.
// Chrome's flags go into the session's capabilities, as every WebDriver client sends them.
exports.args = (type, options) => {
  type._innerDefaultArgs(options);  // refuses what Playwright refuses
  return ['serve', '--webdriver', '--port', '0'];
};

exports.ready = logs => new Promise(resolve => logs.onMessage(line => {
  const match = /WebDriver listening on .*:(\d+)/.exec(line);
  if (match) resolve({wsEndpoint: `ws://127.0.0.1:${match[1]}/session`});
}));

exports.connect = (Browser, type, transport, options, extra) => {
  const args = type._innerDefaultArgs(options.originalLaunchOptions).filter(x => !x.startsWith('--proxy-'));
  if (options.userDataDir) args.push('--user-data-dir=' + options.userDataDir);
  const send = transport.send;
  transport.send = message => {
    if (message.method === 'session.new' && message.params.capabilities.alwaysMatch)
      message.params.capabilities.alwaysMatch['goog:chromeOptions'] = {args};
    if (message.method === 'browser.close') {
      // A driver outlives its sessions; Playwright waits for the process it started to end.
      const hear = transport.onmessage;
      transport.onmessage = answer => {
        if (hear) hear.call(transport, answer);
        if (answer.id === message.id) options.browserProcess.process.kill();
      };
    }
    return send.call(transport, message);
  };
  return Browser.connect(type.attribution.playwright, transport, options, extra);
};
