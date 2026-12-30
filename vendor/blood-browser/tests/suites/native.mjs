// Chrome's "BiDi" in Puppeteer is a mapper that runs over CDP. In the native suite the candidate is started
// and closed by Puppeteer's own launcher, unchanged, but then spoken to directly: over the WebDriver BiDi
// endpoint it announces on stderr, the way Puppeteer connects to Firefox. No CDP connection is ever made, so
// Puppeteer itself refuses what it only does over CDP.
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const {BrowserLauncher: {prototype: launcher}} =
  await import(pathToFileURL(resolve('packages/puppeteer-core/lib/puppeteer/node/BrowserLauncher.js')));
const settings = new WeakMap();
launcher.createCdpSocketConnection = async (child, options) => { settings.set(child, options); };
launcher.createCdpPipeConnection = async () => { throw Error('WebDriver BiDi has no pipe transport'); };
launcher.createBiDiOverCdpBrowser = function(child, _connection, close, options) {
  return this.createBiDiBrowser(child, close, {...settings.get(child), ...options});
};
