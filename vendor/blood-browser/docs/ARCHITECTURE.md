# Architecture

`blood-browser` is one native program: a command line, an HTTP service and a browser engine, in Blood, with a small optional [native JS kernel backend](JS-JIT.md). This page says what the parts are, what each may touch, and the interfaces that let them be built at the same time.

## Ideas that shape everything

1. **Pages hold no authority.** Blood makes every function name the host services it uses. The engine (HTML, CSS, layout, paint, JavaScript, web APIs) names none, so the compiler guarantees that page code can't open a file or a socket. A page asks an I/O thread through `net.Handle`, and every policy lives there: proxies, private networks, size and time limits.
2. **Arenas and indexes, not pointers.** DOM nodes, boxes, styles, syntax nodes and JavaScript objects live in flat arrays and name each other with `u32`s. It's compact, quick to walk, cheap to drop, and a bad index is a trap rather than memory corruption.
3. **One page, one process,** except that a page and the popups it can reach share one ([below](#pages-popups-and-processes)). The service pools workers. Automation can reuse a worker sequentially, never for two live groups at once. A trap, a runaway script or a memory blow-up ends a worker, never the service. Starting one takes a few milliseconds.
4. **Do less.** Nothing is computed until something needs it: scripts are compiled function by function, styles and layout are recomputed only when read after a change, images are decoded only for output that shows them, and Markdown needs no paint.

## Processes and threads

```
blood-browser serve                 blood-browser screenshot URL
  service process                     one page process
    HTTP API, CDP, metrics
    worker 1 ─┐
    worker 2  ├─ page processes
    ...      ─┘

page process
  main thread   js + web + dom + css + layout + paint     no host services
      │  net.Cmd ▼      ▲ net.Event                       (channels in pkg/net/protocol.blood)
  I/O thread    sockets, TLS, proxies, cookies, cache, files
```

The page runs on the main thread because it has the big stack. It waits for events with `Handle.next(timeout)`, where the timeout is its next timer. A synchronous need (sync XHR, a font during forced layout, `document.cookie`) sends a command and waits for the answer, which costs about 20 µs.

Two packages share the `net` namespace. The engine depends only on `pkg/net`, whose capability list is empty. The app also depends on `pkg/netio`, which provides `net.run` and `net.with_io`. Only this second package needs authority to open sockets, read files, or get host randomness. The I/O thread sends a poller waker and the initial clock and seed through a boot channel. The page consumes its linear handle with `Handle.close` (which sends `Quit` and wakes the loop) before `with_io` joins the thread.

## Pages, popups and processes

`window.open` gives the script the new window at once, and `popup.document.body` must work on the next line when the origins match. Two processes can't do that without stopping both for every property. So:

- **Pages that can reach each other share a process.** A popup with an `opener` is another top-level document in its opener's page process: a *browsing context group*. It's to its opener what a same-origin or cross-origin frame is, with the same bridge between heaps and the same checks (`html_heap.blood`, `html_proxy.blood`).
- **Pages that can't, don't.** `noopener`, `noreferrer`, plain `target=_blank` links and pages opened by a client get a process of their own. A script in one can't slow, crash or read the other. They still share cookies and `localStorage` through the front process.
- **`Host.tops` lists the windows of a process.** Each has a browsing context number that never changes, the document it shows now, its opener's number, and its name for `window.open(url, name)`. A `WindowProxy` names the context, so it survives navigation. When a window navigates while others are open, its documents are replaced one by one (`Page.navigate_top`); a window alone starts from a clean `Host`, which is faster and frees everything.
- **To DevTools clients each window is a target.** The page process keeps one `Cdp` per window and says which one a message is about; the front process maps several targets to one process. Closing one target ends its window, and the process goes with the last.
- **Limits.** 20 windows to a process: past that `window.open` answers `null`, as a popup blocker makes it. A trap ends all windows of a group, and clients hear of each crash.

**Frames are not page processes.** Cross-origin frames use the same process boundary as
other frames. A distinct realm, the WindowProxy access checks and the response-time
framing policy enforce the script boundary. CDP addresses a child by frame id and
execution context; it doesn't advertise a second iframe target or support Chromium's
`--site-per-process`. A target facade alone wouldn't provide crash isolation, and
would deliver contexts and network events twice without separate session routing.
When a frame changes documents, keep its browsing context, destroy the old execution
contexts and retire its descendants. Removing its owner ends the context.

**Session history** belongs to the top-level browsing context, not a JS heap or a
DevTools session. `win_journal.blood` keeps a first entry per context and up to 49
additional joint steps. JS, CDP and WebDriver traverse the same cursor. Entry data
is a structured clone, never a JS pointer into a retired heap. The optional page
cache parks the actual page tree separately. A restored document rejoins the live
journal rather than rolling the entire history back to when it was frozen.

**Automation: one live group per process, sequential reuse.** The front may give a worker another independent page only after the previous group is gone. A browser context is a storage and policy boundary, not a worker: pages may land on different workers, and a clean worker may next serve another context. The front owns intentionally shared context state. Never fork the front with its tokens, client descriptors and other contexts' data.

- A pooled worker prepares one offline desktop HTML Window before reading the first open. It is not a spare live realm. Bootstrap code alone constructs the image; no page can update it. Copy the heap arenas and property tables, WebAssembly prototype/dispatch records, wrapper bindings and UA rules into independently owned storage. Leave clocks, host handles, heap identity, random state, history, tools and scripts to the actual page. Workers, XML, touch and insecure HTTP use ordinary binding installation instead. Isolated worlds are protocol metadata until code needs the realm.
- Between tasks the controller can write a reply to the front through a private, send-only service. The engine gets no such capability. As soon as a script sends anything (e.g. a dialog), that worker assignment switches permanently to the writer queue so no subsequent reply overtakes the script. The same FIFO carries the clean acknowledgement.
- Last-window close detaches the transport from its old target. The front sends a private retirement ticket and accepts nothing but the matching clean acknowledgement on that stream. No new assignment can reach an old page. Concurrent groups still have separate processes. A queued target holds its open frame and commands in the front, not the worker.
- Between tasks the main thread, which runs the page, waits on one poller for the client's commands and for the network (`Line` and `take_turn` in `pkg/app`). The I/O thread rings a `net.Bell` when it has sent something, which costs a system call only while the main thread waits. The engine still can't poll: `Page.pump_ready` says until when nothing is due, and the controller waits. As soon as a script sends something, the client's answer may be needed while that script still stands, so the reader thread takes over the wire for the rest of the assignment, starting with whatever command had only begun to arrive.
- The front process queues what it sends while it handles a batch of events and writes once to each client and each page before it sleeps. A page answers a row of `*.enable` commands in one write. Neither changes the order within a stream.
- Whoever reads the wire stops at the ticket. The main thread must reach it between turns, drop every Cdp and close the linear Page (all heaps, documents, worlds, bindings, workers, timers, storage, ports, blobs, fonts and other host state). The network thread must have destroyed its Io including sockets, cookies, DNS, HTTP cache and poller. Reader and I/O completion, empty handoff channels, descriptor baseline and memory limits are checked before the writer can acknowledge behind all prior output. A new job gets fresh channels, entropy, time, configuration and page state. Keep threads, not page objects.
- This saves exec, faults and thread startup, but the allocator may keep freed memory resident and the OS address space is no longer new per page. This is ownership isolation, not secure erasure or protection against a compromised native process. Use `--process-per-page` for fresh process isolation. Tool-policy workers are not pooled. See [CDP](CDP.md#page-process-lifetime) for bounds and failure handling.

**Experimental prepared launch (Linux, `BLOOD_BROWSER_PAGE_FORK=1`).** Only for a local shared browser or a standalone driver configured with `--max-sessions=1`. Private-client services, multi-session drivers and authenticated listeners do not fork; their workers remain direct children. Forked workers are single-use, and `--process-per-page` disables the launcher too. The extra process costs resident memory and its children inherit a common address layout, so this is not the default.

- The front starts a separate executable with the same filtered environment as a page. Before any thread starts it builds a pristine JS runtime, window and HTML document bindings against an offline handle, and parses the built-in stylesheet. It never runs a script. It verifies a single thread before forking. No warm spare has to be refilled on every new page.
- A private socket pair carries only start and stop tickets, not page data. Each page gets a separate Linux abstract Unix stream. Both sides check the kernel peer PID; only the front can request a fork. The launcher accepts in ticket order, forks and closes its copy of the page socket **without reading it**. The child replaces the control descriptor and closes the listener before reading configuration. On platforms without this support, or while the launcher is unavailable or backed up, the front starts a fresh executable instead.
- The child starts its own I/O threads, gets fresh entropy, clock and state, and uses the prepared heap at most once, on a matching HTML window. Preloads, isolated worlds and client-specific setup are still local. A close ticket names a target generation, never a PID supplied by a client. Only the launcher kills and reaps its children. Each child re-arms parent-death handling after fork; if the launcher dies its pages crash, and subsequent pages use fresh exec.

**Workers** run in the process of the page that made them, as hidden documents with a heap of their own that take turns with it on the page thread. Clients see each as a target under the page's session (shared ones under the browser's). While a client is connected a worker doesn't start until the front process has asked every session that wants to hold it.

## Packages

Arrows point at what a package may use. Lower ones never know about higher ones.

| Package | Job | Uses |
|---|---|---|
| `base` | Ids, geometry, colour, atoms (interned names) | |
| `dom` | Node arena, tree surgery, attributes, mutation log | `base` |
| `html` | Encodings, tokenizer, tree builder, serializer | `dom` |
| `css` | Tokenizer, parser, selectors, media, cascade, computed values | `dom` |
| `raster` | Paths, fills, strokes, gradients, images, clips, layers, blending | `base` |
| `fonts` | sfnt, CFF, WOFF, WOFF2, matching, shaping, bidi, line breaks, outlines | `raster` |
| `layout` | Boxes, lines and their geometry | `css`, `dom`, `fonts` |
| `paint` | Stacking, backgrounds, borders, text, images, inline SVG | `layout`, `raster`, `image` |
| `net` | Messages, the page handle, public suffixes and address policy | `base` |
| `netio` | The I/O thread | `net`, `base`, `http`, `tls`, `tls12`, `brotli` |
| `engine` | `js` (the language) and `web` (platform APIs, event loop, pages) | all of the above except `netio` |
| `extract` | Markdown, text, links, metadata, structured extraction | `dom`, `css`, `layout` |
| `app` | CLI, service, workers, DevTools protocol | all |

The interface files are written first and compile already. Read them before writing code against a package:
`pkg/base/base.blood`, `pkg/dom/dom.blood`, `pkg/html/api.blood`, `pkg/css/computed.blood`, `pkg/raster/types.blood`, `pkg/fonts/types.blood`, `pkg/layout/tree.blood`, `pkg/paint/images.blood`, `pkg/net/protocol.blood`, `pkg/engine/js/ast.blood`, `pkg/engine/js/value.blood`, `pkg/engine/web/host.blood`.

### Entry points each package provides

```blood
// html
html.Parser.new(options: html.Options) -> html.Parser
Parser.feed(mut p, mut doc: dom.Document, bytes: [u8])       // network bytes, decoded here
Parser.write(mut p, mut doc, text: str)                      // document.write, at the insertion point
Parser.finish(mut p)                                         // no more input
Parser.run(mut p, mut doc) -> html.Step                      // until input or a script is needed
html.parse(bytes: [u8], options: html.Options) -> dom.Document
html.parse_fragment(mut doc, context: base.NodeId, text: str) -> base.NodeId    // a Fragment node
html.serialize(doc, n: base.NodeId, outer: bool) -> str
html.decode(bytes: [u8], label: str) -> str                  // any WHATWG encoding

// css
css.parse_sheet(text: str, base_url: str) -> css.Sheet
css.Engine.new(media: css.Media) -> css.Engine               // holds the UA sheet and author sheets
Engine.set_sheets(mut e, move sheets: Vec<css.Sheet>)
Engine.style_all(mut e, mut doc: dom.Document) -> css.Styles // whole document
Engine.restyle(mut e, mut doc, mut styles)                   // only what changed since styles.version
css.parse_selector(text: str) -> css.SelectorList fails { css.BadSelector }
css.query(doc, root, list, first: bool) -> Vec<base.NodeId>
css.matches(doc, n, list) -> bool
css.computed_text(styles, n, pseudo, property: str) -> str   // getComputedStyle

// raster: device pixels, premultiplied; the canvas keeps a transform and clip stack
raster.Canvas.new(w: u32, h: u32) -> raster.Canvas           // transparent
Canvas.save(mut c)  Canvas.restore(mut c)                    // transform and clip
Canvas.concat(mut c, m: base.Affine)
Canvas.clip_rect(mut c, r: base.Rect)  Canvas.clip_path(mut c, p: raster.Path, rule: raster.FillRule)
Canvas.fill_rect(mut c, r: base.Rect, color: base.Color)     // the fast path
Canvas.fill(mut c, p: raster.Path, rule, s: raster.Source, blend: raster.Blend)
Canvas.stroke(mut c, p: raster.Path, st: raster.Stroke, s: raster.Source, blend)
Canvas.image(mut c, img: raster.Bitmap, src: base.Rect, dst: base.Rect, q: raster.Sampling, alpha: f32, blend)
Canvas.shadow(mut c, shape: raster.Path, sigma: f32, color: base.Color)     // blurred shape
Canvas.push_layer(mut c, alpha: f32, blend, filters: Vec<raster.Filter>)  Canvas.pop_layer(mut c)
raster.mask(p: raster.Path, m: base.Affine) -> raster.Mask   // 8-bit coverage with an origin: glyph caches
Canvas.draw_mask(mut c, m: raster.Mask, x: i32, y: i32, color: base.Color)
Canvas.finish(move c) -> raster.Bitmap

// fonts
fonts.FontDb.new() -> fonts.FontDb
FontDb.add_file(mut db, path: str, move bytes: Vec<u8>)      // system font, from the I/O thread
FontDb.index_file(mut db, path, size, mtime, bytes: [u8])    // names and coverage only; bytes not kept
FontDb.missing(mut db) -> Vec<str>                           // files a chosen face needs: add_file them, lay out again
FontDb.declare_web(mut db, move rule: fonts.WebFace) -> fonts.WebId    // @font-face, before its file is here
FontDb.wanted_web(mut db) -> Vec<fonts.WebId>                // rules whose file text asked for
FontDb.load_web(mut db, id, move bytes) -> bool   FontDb.fail_web(mut db, id)   FontDb.local_web(mut db, id, name) -> bool
FontDb.select(mut db, q: fonts.Query, ch: u32) -> fonts.FaceId     // with fallback for `ch`; ' ' gives the primary font
FontDb.metrics(mut db, f: fonts.FaceId, size: f32) -> fonts.Metrics
FontDb.shape(mut db, text: str, f: fonts.FaceId, o: fonts.ShapeOptions) -> fonts.Run
FontDb.outline(mut db, f: fonts.FaceId, glyph: u32) -> raster.Path  // 1.0 is one em (scale by the font size), y up
fonts.bidi_levels(text: str, base_rtl: Option<bool>) -> Vec<u8>
fonts.line_breaks(text: str) -> Vec<u8>                      // UAX 14, per byte: 0 no, 1 may, 2 must

// layout, paint
layout.run(doc, styles, mut db: fonts.FontDb, replaced: Map<u32, layout.Replaced>, o: layout.Options) -> layout.Tree
paint.render(tree, doc, styles, mut db, images: paint.Images, o: paint.Options) -> raster.Bitmap

// net
net.run(config, cmds, events, boot)                          // the I/O thread's body
net.with_io<R>(config: net.Config, body: (move net.Handle) -> R) -> R     // starts and joins it

// extract
extract.markdown(doc, styles: Option<view css.Styles>, o: extract.Options) -> str
extract.text / links / metadata / select(doc, spec)
```

```blood
// engine, as the CLI and the service see it
web.Page.open(move io: net.Handle, o: web.PageOptions) -> web.Page          // linear
Page.goto(mut p, url: str) -> web.Loaded fails { web.LoadError }
Page.wait(mut p, w: web.Wait, timeout_ms: u64) fails { web.LoadError }
Page.evaluate(mut p, source: str) -> str fails { web.ScriptError }           // JSON
Page.screenshot(mut p, o: web.ShotOptions) -> raster.Bitmap fails { web.LoadError }
Page.html(mut p) -> str
Page.click(mut p, selector: str)  Page.type_text(mut p, selector, text)  Page.press(mut p, key)
Page.close(move p)
```

A package may offer more. Changing one of these signatures needs every caller fixed in the same commit.

## Loading a page

1. The page asks for the document. Bytes are fed to `html.Parser` as they come; the encoding is sniffed as the standard says.
2. A preload scan of the fed bytes requests stylesheets, scripts and images early.
3. `Step.Script` stops the parser. A blocking script waits for its bytes and for earlier stylesheets, runs, and may `document.write`. `defer`, `async` and modules follow the standard.
4. `DOMContentLoaded`, then images, fonts and frames, then `load`.
5. The event loop runs tasks, microtasks, timers and animation frames until the wait condition holds: `load`, `domcontentloaded`, network idle, a selector, a function, or a delay.
6. The output is made: styles, layout and paint only for screenshots or when hidden elements matter.

`web` caches styles and layout with the document version they were computed for. A script that reads geometry gets a fresh layout only when something changed.

**User agent.** The default is `Mozilla/5.0 (…) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36 blood-browser/0.1`. The compatibility part is there because sites choose their scripts by it: with an unknown browser they serve bundles for browsers of ten years ago, or a notice to upgrade. Our own name stays in it, and the client hints name only us. We don't imitate Chrome beyond that (no `window.chrome`, for example). `--user-agent` changes it.

## JavaScript engine (`pkg/engine/js`)

- **Values** are 64-bit: a double, or a 16-bit tag with a 32-bit payload (int32, object, string, symbol, BigInt, special).
- **Parsing** gives the flat tree in `js/ast.blood`, with every name already resolved to a binding. Functions are compiled to bytecode when first called.
- **Bytecode** is for a register machine, 32-bit instructions with wide forms. JavaScript-to-JavaScript calls push a frame on the same value stack; they don't recurse in the interpreter. Generators and async functions copy their registers out when they pause.
- **Objects** have a shape (hidden class) and slots. Property sites have inline caches keyed by shape. Arrays keep dense elements in one `Vec<Value>`. Rare kinds (maps, typed arrays, proxies, dates, DOM wrappers) keep their data in side tables named by an index.
- **Strings** are Latin-1, UTF-16 or a rope, and property names are interned.
- **Natives** are reached through `NativeMod { f: fn(mut Runtime, id: u32, base: u32, argc: u32) -> bool }`: one dispatcher per module with a `match` on `id`. It puts its result in `rt.ret`, or a thrown value in `rt.exc` and answers `false`. Inside a module, natives are ordinary functions, `fn x(mut rt: js.Runtime, this: js.Value, a: js.Args) -> js.Value fails { js.Throw }`. Only scalars go through the pointer: the borrow checker refuses structs there.
- **Garbage collection** is mark and sweep over the arenas. It runs between tasks and at interpreter safepoints, but only while no native that holds bare values is on the stack: `rt.no_gc` counts those. A native that calls back into scripts and wants collections to go on keeps its values on the runtime's stack.
- **Limits**: a deadline checked on loop back-edges and calls, a heap limit, and a native recursion limit. Each ends the script with an error no script can catch.

## Web platform (`pkg/engine/web`)

- `web.Host` is the page state, reachable as `rt.host`. `Host.doc` is the current document and `Host.view` everything else about it: phase, viewport, stylesheets, styles, layout, scroll. A page with frames has several documents; `Host.enter(i)` swaps one in, and 0 is the page itself. Requests, images, fonts and decoded pictures belong to the `Host` and are shared.
- A binding changes the tree through `dom_mutate.blood`: `pre_insert` (checks, then inserts), `insert_node`, `remove_node`, `replace_all`, `set_text_content`, `put_attr`, `change_attribute`, `set_data`. They keep ranges, mutation observers, slots, custom elements, form owners and the loader right. The bare `dom.Document` methods only move links: use them for nodes no script has seen yet. Styles and layout notice `doc.version` by themselves; lists that depend only on where nodes are compare `doc.shape`.
- **Documents made by scripts** (`DOMParser`, `createHTMLDocument`, `new Document`) live in the page's arena under their own document node, with their address and type in `dom.Document.more`. `Node.owner` is `ownerDocument`, so moving a node between documents only changes that. `dom.PAGE` is the page's own document node. The HTML parser and the CSS matcher build and look under `Document.root`, which is lent to another document while they work.
- **Attributes are plain data.** An `Attr` node is made when a script asks for one, and kept in `DomState.attr_nodes` while the attribute is there.
- **Ids** are found through a list of the elements with each id, threaded through the nodes: inserting and removing cost nothing extra, and `getElementById` checks which of the few holders are in the tree.
- A binding calls `h.ensure_style()` before reading `h.view.styles`, and `h.ensure_layout()` before reading `h.view.tree` (`h.box_of(n)`, `h.content_box(n)`). Both are free when nothing changed. They never run scripts.
- `h.fetch(request, api, token)` starts a request for a binding. Its events come back in `h.bound` with the same `api` and `token`, and the event loop hands them on.
- **Fonts**: the I/O thread lists font files; names, weights and coverage come from an index in its cache (`fonts.idx`), rebuilt when a file's size or time changes. Layout says which files it lacked (`FontDb.missing`), the page reads them and lays out again. A web font is requested once text asks for it.
- **Lazy images** load when they're within 1250 px of the viewport, or all of them for a picture of the whole page.
- **`<meta http-equiv=refresh>`** is followed by `wait(.Load)` when its delay is a second or less, at most 10 times.
- **A page that isn't done when time runs out** is still rendered, with a note. A document that never came, or a selector that never matched, is a failure.
- **CSSOM, geometry, observers and animations** keep their state in `Host.cssom` (`css_state.blood`), one for all documents of the page. Handles in it are slots of the realm of the document stored beside them, so whoever reads them compares the document first, and must run with that realm's heap entered. Between tasks `Page.host` has no slots and no listeners at all, so what looks there takes the runtime, not the `Host`.
- **Sheets for scripts** (`css_sheets.blood`): a tree of rules is made from a sheet's text when a script first looks. Changing it marks the affected top-level rule and the sheet dirty. Text is rebuilt on demand. `element.style` and `rule.style` edit `css.Decls`, one entry per longhand; `css_typed.blood` puts Typed OM's objects over the same text.
- **A changed sheet** doesn't start styles again. `sheet_sync.blood` compares stamps to find which sheets and which rules at their top changed, and `pkg/css/splice.blood` edits the rule index in place and notes the elements the rules match: only those are styled again, and with none there is no style pass and no layout. `set_sheets` stays for the first pass, other media, quirks mode and `@property`. The dependency filters (`siblings`, `broad`, `escapes`) only grow meanwhile. Whoever adds a field to the index or to `RuleKey` that holds a rule's number has to renumber it in `renumber`; `splice_tests.blood` and `sheet_sync_tests.blood` compare random edits with styles made from nothing.
- **A frame** (`run_frame` in `observe_frame.blood`) goes in the order of the HTML standard: autofocus, `resize`, `scroll`, media queries, animations and their events, `requestAnimationFrame` callbacks, styles, sizes of inner frames, fonts, then `ResizeObserver` and `IntersectionObserver`. One is only asked for when something waits for it (`frame_due`, `motion_due`): at the end of a task, and when a script of another document leaves this one. A quiet page has none. Ticks come 60 times a second and each has room for one frame of a document. As in Chrome, a parsed page that had none since the last tick gets its frame at once, with the time stamp of that tick (`frame_slot`).
- **Observer scheduling:** record the version and scroll counter after measuring layout and before calling scripts. Otherwise restoring scroll positions during layout dirties the next frame. Visibility tracking pays for paint-order probes, ordinary intersection tracking does not. A delayed change requests a frame at its deadline.
- **Scrolling:** `geom_smooth.blood` groups nested destinations into one promise in the originating heap. DevTools and `PageOptions.observe_wait` enable intermediate frames; static jobs apply destinations directly. Scroll progress timelines use the last layout and scroll events, never an independent periodic clock.
- **Reading geometry** lays out only when the document, its sheets or its fonts changed. `doc.changes` lists what scripts did since styles were made, so most changes restyle a few elements and not the page. Scroll offsets are kept by node and put back after layout. `elementFromPoint` walks the painted order with the inverse of each box's transform (`geom_hit.blood`).
- **Animations** (`anim_model.blood`: timing; `anim_css.blood`: CSS transitions and animations; `anim_api.blood`: objects) give the style engine samples per element, which it adds after the cascade. `ShotOptions.motion` says how a picture shows them: as they are, at their end, or at their start (`--animations run|finish|freeze`).
- **A picture of the whole page** treats all of it as visible for `IntersectionObserver` (`load_lazy`).
- A DOM wrapper is an object of the host class that holds a `NodeId`. A table from node to wrapper keeps identity. The wrappers of a tree live while the tree is the document's, or a script can reach any of them, or something of the page holds one of its nodes (`dom_weak.blood`); the collector drops the others. A platform object that holds a `NodeId` needs a line in `pinned` there.
- **Worlds**: a frame's heap can have several realms over the same page state: the page's own, and isolated ones for DevTools and BiDi sandboxes. Each has its own prototypes, constructors, `window` and wrappers. `rt.realm` says which runs, and `sync_world` puts its bindings in place. Values that go from one world to another through page state are translated on the way (`dom_world.blood`). State that belongs to the page and not to a script goes in the `Host` or a slot, never on a wrapper.
- **Custom element registries**: the page world owns constructors and pending promises, indexed by registry and name. The DOM knows only registry numbers, not script objects. An explicit null association is different from the default registry. Parse fragments with the context's registry, keep the association when an element moves, and initialize a null subtree without crossing nested shadow roots.
- **Documents are never renumbered.** Frames and popups that navigate get a new document number; what a document held is given back some navigations later (`sweep_documents`). `View.gone` marks those: nothing may enter them.
- Each API area is one native module in its own file with its own dispatcher and its own `install` function, so areas can be written in parallel.

## Service (`pkg/app`)

- `serve` listens on `127.0.0.1` unless told otherwise. Any other address needs a token, and then private networks are blocked unless allowed.
- Each request goes to a worker process over a pipe. The service enforces the time limit by killing, watches memory, replaces workers after a number of pages, and queues above the concurrency limit.
- `GET /health`, `GET /metrics`, `POST /v1/screenshot`, `/v1/markdown`, `/v1/html`, `/v1/text`, `/v1/links`, `/v1/metadata`, `/v1/extract`, `/v1/evaluate`, `/v1/pdf`, and a DevTools endpoint.

## Tests

- Unit tests sit beside the code in `*_tests.blood` and run with `blood test`.
- `tests/` holds conformance runners and their expectations: test262, html5lib-tests, web-platform-tests, page comparisons with Chrome, network behaviour, fuzzing and soak. Suites split into shards with `--shard i/n`. External suites are pinned by commit and fetched, not copied in.
- Results go to `docs/CONFORMANCE.md` as measured.
