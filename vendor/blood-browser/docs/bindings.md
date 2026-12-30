# Adding a web API

Edit `tools/idl/<area>.idl` (standards extracts from WPT; one module per file).
Implement in **namespace web** in a non-generated, non-test file in
`pkg/engine/web/`. From the root run:

    python3 tools/idl/gen.py
    blood check pkg/engine && blood test pkg/engine/web
    python3 tools/idl/gen.py --check

Commit the changed `gen_*.blood` and `tools/idl/MISSING.md` too. Regenerate after
rebasing. The three shared outputs are `gen_table.blood`, `gen_convert.blood`
and `MISSING.md`; regenerate instead of merging those by hand. Python is only an offline source tool;
the browser ships Blood. Missing members stay off the prototype. A signature
mismatch reports the source location. Numbers of natives and classes are **not**
persistent. Page startup calls `web.install_bindings(mut rt, false)` after JS
intrinsics (true in a worker); it registers the dispatchers and lazy globals.

## Complete example

Add to an IDL file:

```webidl
[Exposed=Window] interface Gauge {
  constructor(optional long initial = 1);
  readonly attribute long reading;
  long add(long amount);
};
```

Add `gauge.blood`:

```blood
namespace web

pub struct Gauge { pub n: i32 = 0 }

pub fn Gauge_new(mut rt: js.Runtime, initial: i32) -> Handle {
    add_gauge(mut rt, Gauge { n: initial })
}

pub fn Gauge_reading(rt: js.Runtime, this: Handle) -> i32 {
    rt.host.slots.gauge.at[this.ix].n
}

pub fn Gauge_add(mut rt: js.Runtime, this: Handle, amount: i32) -> i32 {
    let n = Gauge_reading(rt, this).wrapping_add(amount)
    rt.host.slots.gauge.at[this.ix].n = n
    n
}
```

Regenerate. `new Gauge(4).add(3)` returns 7. Run `python3 tools/idl/test.py`
for a larger example, release tests and timings in a temporary workspace.
See `tools/idl/test/sample.blood` for more signatures.

## Conventions

- Use `pub fn Interface_snake_case` for operations and getters,
  `Interface_set_snake_case` for setters, `Interface_new` for constructors.
  Second overload ends in `_2`, third in `_3`, etc., in declaration order.
  Mixins may use the mixin name instead. Namespace functions and static members
  have no receiver. Optional leading parameter: `mut rt: js.Runtime`, read-only
  `rt`, or `d: dom.Document` (also mutable). Then **name the receiver
  `this`**. Omit it if unused. The binding still brand-checks. Fail with
  `fails { js.Throw }` and `fail rt.type_error("...")`.
- Nodes use `base.NodeId`, including for results (`base.NO_NODE` for null).
  `wrap_node(mut rt, n)` interns the wrapper. Other objects use `Handle` /
  `NO_HANDLE` when a struct of the interface name exists, including derived
  classes sharing it. Use `Ref { cls, ix }` / `NO_REF` across arenas (EventTarget).
  `unwrap(rt, v)` returns a Ref. Use `wrap_gauge(mut rt, h)` or `wrap(mut rt, r)`
  for JS. Never hold a borrow across calls into JS.
- State must have field defaults so a freed slot can drop its contents.
  Define `pub fn Gauge.trace(g: Gauge, mut m: Trace) { m.value(g.callback) }`
  for **each** retained JS value. A handle alone doesn't root a wrapper;
  keep the wrapped value live via a property, trace or `rt.root`/`unroot`.
- Strings → `str` (or `base.Atom`), boolean → `bool`, long → `i32`,
  unsigned long → `u32`, double → `f64`. Nullable and optional without
  default → `Option<T>`, except objects with sentinels. With default take
  the value directly. Variadic and sequence → `Vec<T>`, record →
  `Vec<(str, T)>`. Use `move` to take ownership. Dictionary fields are snake
  case; inherited fields are in `.base`. Enums and unions use UpperCamel
  variants. Name unions with typedefs. Check `gen_convert.blood`.
  Callbacks, promises and any use `js.Value`. For a single-operation callback
  interface use `invoke_callback(mut rt, listener, owner, "handleEvent", [ev])?`. Taking raw `js.Value` in
  place of another type or `js.Args` for the whole argument list opts out
  of conversion; the implementation then owns those checks.
- Indexed getters need `Interface_length` and named getters need
  `Interface_named_keys(...) -> Vec<str>`. Use the operation name (e.g.
  `Storage_get_item`) or `_indexed_get`, `_named_set`, `_named_delete` etc.
  Return None / the null sentinel / js.EMPTY for an absent property.
  Pair iteration, maplike and setlike need `Interface_pair_at(this: Handle,
  i: u32) -> Option<(K, V)>` (repeat the value for sets); implement size,
  has, get, etc. like ordinary members.
- `[Reflect]` infers the kind and lowercase content name; override with
  `Reflect="class"`, `ReflectURL`, `ReflectEnum=("a","b",":a")` (empty
  maps to a), `ReflectMissing`, `ReflectInvalid`, `ReflectDefault`,
  `ReflectRange=(1,1000)`, `ReflectNonNegative`, `ReflectPositive` or
  `ReflectPositiveWithFallback`. Explicit functions win. For shared
  behavior implement the **unprefixed** hooks listed at the end of
  `gen_table.blood`, with exactly those signatures: e.g. `change_attribute`,
  `ce_run`, `html_construct` (registered subclass construction), both
  `event_handler_get/set`, `target_trace/free`. Rerun the generator.

- `[Trusted="Html|Script|Url:Sink name"]` on a string type runs the value past
  the page's trusted types policy (`web.trusted`), naming the sink in the error.
- `LegacyWindowAlias` gives an interface further global names. `SecureContext`
  hides an interface, or only the members of the partial or mixin that carries
  it, from pages on plain http.
- `[Store=Other]` keeps an interface's state in the struct of another one.
  `[Attr="name"]` names the attribute an `SVGAnimated*` member reads, when it
  isn't the member's own name.
- `[InterfaceObjectOnly]` exposes a class scripts name (`instanceof`, `typeof`)
  while nothing makes one. **Not** for a feature pages choose a path by.

### Left out on purpose

Pages test for these and then rely on them, so they stay away until they work:
WebGPU, WebRTC, WebTransport, MediaSource, WebCodecs, XR, USB, Bluetooth, file
pickers, push, view transitions, AudioContext. Also `Highlight` and
`CSS.highlights`: the registry is easy, but `::highlight()` isn't painted, and
editors and search boxes that find it no longer mark anything themselves.

### Comparing with Chrome

`tests/apis/gaps.mjs BIN` counts the globals and members Chrome has and we
don't; `tests/apis/compare.mjs BIN AREA` runs the expressions of
`tests/apis/cases/AREA.txt` against Chrome's recorded answers. `BB_WPT_EXTRA`
adds directories to one run of `tests/lab/wpt.mjs`.

### XPath subset

`bind_xpath.blood` implements location paths on the light DOM, including
compiled expressions, iterators and snapshots. It supports `.`, `/`, `//`,
child/descendant steps, wildcard, text, comment and node tests, and attribute
existence, equality, starts-with and contains predicates. An attribute
predicate can test its name or value against alternatives. No namespace
resolution, positional predicates, full function library or arbitrary axes;
unsupported expressions raise SyntaxError. Input limits: 16 KiB, 63 steps.

### Presence of nullable dictionary members

- On a nullable optional dictionary member of a sentinel type,
  `[PreserveNull]` keeps absence distinct from explicit null. For example
  `[PreserveNull] AbortSignal? signal;` maps to `Option<Handle>`, with
  `.None` for omission and `.Some(NO_HANDLE)` for null.

### Range geometry

`bind_range.blood` reads the live start/end boundaries in `dom_range.blood`
and projects text fragments through the same matrices as Element. It uses
glyph advances at cluster boundaries, not a fraction of the parent box.
UTF-16 offsets are converted against the DOM text. There's no offset map
yet for whitespace collapsing or length-changing text transforms; partial
clusters and those offsets are approximate.
