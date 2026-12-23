#!/usr/bin/env python3
"""Render the three structural manuscript figures (Playwright + CSS).
fig1 architecture, fig2 workforce tree, fig3 steward pipeline -> docs/research/figures/."""
import asyncio
import os
from playwright.async_api import async_playwright

R = "/home/z/my-project"
OUT = os.path.join(R, "docs", "research", "figures")
os.makedirs(OUT, exist_ok=True)

FIGS = [
    ("fig1-architecture.html", "fig1-architecture.png", "#root", 1200),
    ("fig2-workforce.html", "fig2-workforce.png", "#mindmap", 1600),
    ("fig3-steward.html", "fig3-steward.png", "#root", 1100),
]


async def render(page, html_path, out_path, selector, width):
    await page.set_viewport_size({"width": width, "height": 900})
    await page.goto(f"file://{html_path}", wait_until="networkidle")
    await page.wait_for_timeout(600)
    el = page.locator(selector)
    bbox = await el.bounding_box()
    if bbox:
        fit_w = max(width, int(bbox["width"] + 100))
        fit_h = int(bbox["height"] + 100)
        await page.set_viewport_size({"width": fit_w, "height": fit_h})
        await page.wait_for_timeout(250)
        await page.evaluate('if(typeof drawAllLines==="function") drawAllLines()')
        await page.wait_for_timeout(250)
    await el.screenshot(path=out_path)
    print(f"OK {out_path} ({os.path.getsize(out_path)/1024:.0f} KB)")


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(viewport={"width": 1200, "height": 900},
                                      device_scale_factor=2)
        for html, png, sel, width in FIGS:
            await render(page, os.path.join(R, "scripts", "research", html),
                         os.path.join(OUT, png), sel, width)
        await browser.close()

asyncio.run(main())
