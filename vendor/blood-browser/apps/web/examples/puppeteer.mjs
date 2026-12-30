// First: blood-browser serve --cdp
import puppeteer from 'puppeteer-core';

const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222' });
const page = await browser.newPage();

await page.goto('https://example.com');
console.log(await page.title());
await page.screenshot({ path: 'page.png' });

await browser.close();
