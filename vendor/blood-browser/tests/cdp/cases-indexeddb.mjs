// Run with run.mjs --lib indexeddb. Each test has a new browser context.
export const cases = [];

const open = async (page, base) => {
  await page.goto(base + '/');
  await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('shared', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('items');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => { window.db = request.result; resolve(); };
  }));
};

const put = (page, key) => page.evaluate(key => new Promise((resolve, reject) => {
  const tx = db.transaction('items', 'readwrite');
  tx.objectStore('items').put(key, key);
  tx.oncomplete = () => resolve();
  tx.onabort = () => reject(tx.error);
}), key);

for (const kind of ['empty', 'read', 'failed write']) {
  cases.push({
    name: `IndexedDB ${kind} readwrite transaction preserves another tab's commit`,
    fn: async ({ context, page, base, eq }) => {
      await open(page, base);
      await put(page, 'first');
      const stale = await context.newPage();
      await open(stale, base);
      await put(page, 'second');
      await stale.evaluate(kind => new Promise((resolve, reject) => {
        const tx = db.transaction('items', 'readwrite');
        const store = tx.objectStore('items');
        if (kind === 'read') store.count();
        if (kind === 'failed write') {
          store.add('duplicate', 'first').onerror = event => event.preventDefault();
        }
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
      }), kind);
      // The fresh tab reads the context image, rather than either existing
      // connection's replica. No write from the stale tab should replace it.
      const fresh = await context.newPage();
      await open(fresh, base);
      eq(await fresh.evaluate(() => new Promise((resolve, reject) => {
        const request = db.transaction('items').objectStore('items').getAllKeys();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      })), ['first', 'second']);
    },
  });
}
