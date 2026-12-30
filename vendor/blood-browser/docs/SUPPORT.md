# What works and what doesn't yet

The website's landing page is built from the two lists below, so keep each item to one short sentence with a bold name first. Move an item up only once a test proves it. Pass rates are in [CONFORMANCE.md](CONFORMANCE.md), every DevTools gap is in [CDP.md](CDP.md).

## Works

- **JavaScript.** Modern syntax with modules, promises, async functions and generators.
- **Pages.** HTML, CSS with flexbox, grid, tables, 3D transforms and vertical text, web fonts, images and SVG.
- **Output.** PNG and JPEG screenshots, Markdown, HTML, text, links, metadata, tables, PDF and structured extraction.
- **Actions.** Click, type, press, hover, select, scroll, wait and run scripts before reading a page.
- **Network.** HTTP and HTTPS, cookies, compression, and HTTP, HTTPS and SOCKS5 proxies.
- **Playwright and Puppeteer.** Common scripts run unmodified over the Chrome DevTools Protocol, with isolated script worlds, workers, popups and downloads.
- **Selenium.** Scripts run over WebDriver.
- **WebDriver BiDi.** Navigation, scripts, console messages, downloads, workers and network interception, from Selenium and Puppeteer.
- **Agent.** Use explicit commands or ask a local model to read a page through llama.cpp or Ollama.
- **Saved scripts.** Run JavaScript files with the page API without a model.
- **MCP server.** Connect Claude Code, Codex or Cursor over standard I/O, or use Streamable HTTP.
- **HTTP service.** Return several outputs from a single page load, with optional bearer authentication.

## Not yet

- **Tagged PDF.** Use `pdf --tagged-pdf`, `tagged_pdf: true` on `/v1/pdf`, or `generateTaggedPDF: true` in CDP to include a basic text structure for headings, paragraphs and table cells. It follows paint order, skips repeated headers and opacity layers, and does not describe images or provide complete reading order. By default PDFs carry the document language but no structure tree.
- **Looking exactly like Chrome.** Many pages still differ from Chrome in layout or detail.
- **All of WebDriver.** Some of the standard's own tests that Chrome passes still fail here.
- **Live service tests.** Hosted model providers and paid search APIs were tested with local responses only.
- **All of DevTools.** Traces contain fewer events than Chrome’s, and JavaScript coverage works by function, not by block.
- **Audio and video.** Media is neither fetched nor decoded; pages show their player and its cover.
- **Stealth.** Pages that block automated browsers will block this one.
- **An audit.** Blood is pre-alpha and its TLS code hasn't been audited, so don't rely on it for secrets.
- **Long WebGL draws.** The software renderer limits each draw to **1.2 seconds** while a context has used less than **2.4 seconds** drawing time, then to **350 ms**, plus an instruction budget, to prevent a page from monopolizing the process. A time-truncated draw reports `OUT_OF_MEMORY` and emits one console warning per context because its framebuffer may contain partial geometry; instruction-budget exhaustion also reports `OUT_OF_MEMORY` but does not claim that a time limit caused it.

## Details

- **Audio and video.** `canPlayType` answers as Chrome does, so that pages show their player and its cover instead of an "unsupported" message. The element then stays without data, and `play()` is rejected.
