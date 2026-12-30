# Reading a document

All entry points are pure Blood. Pass a live `dom.Document`, and for rendered
outputs pass `.Some(styles)` from the same document or `.None` to use HTML
defaults, attributes and common hiding conventions. No requests are issued.

- `extract.markdown(doc, styles, extract.Options {})` gives GFM with one final
  newline unless empty. `text` has the same arguments and returns visible text
  without an added final newline. `markdown_at` and `text_at` take a fourth
  argument, a subtree root (including the root element).
- Options: `base_url` overrides the document base, `links` and `images` toggle
  Markdown destinations/images. `main_only` scores visible blocks by prose,
  text per element, linked fraction, paragraph count, position and main/article
  or class/ID hints. Without a convincing candidate the entire input is kept.
  Without styles, closed details include their body for reading. With styles, the cascade decides.
- `extract.links(doc, styles, options)` returns serializable Link records in
  flattened order: url, text, rel, internal (same scheme and host:port as the
  page). First occurrence wins. The URL resolver is not a validator or a network policy.
- `extract.metadata(doc)` returns JSON. Scalars: title, description, canonical,
  language, author, published, modified, robots (empty string when absent).
  open_graph and twitter map names **without** their prefixes to arrays. icons,
  feeds, alternates contain url, rel, mime, lang, title and sizes. json_ld
  contains parsed values, one per valid script. microdata holds top-level
  items with types, id, and properties mapping names to arrays of strings or
  nested items. Item references are followed with depth and visit limits.
- `extract.tables(doc, styles, .Json)` returns an array of tables, each an
  array of rows of strings including headers. Layout tables are skipped.
  A rowspan repeats its value, a colspan pads with empty strings. Expansion
  and rectangular padding are bounded for very sparse tables. `.Csv` uses
  comma, doubled quotes, CRLF and an empty line between tables. CSV values
  are data, not escaped spreadsheet formulas.

## Selector JSON

Pass the following object as a JSON string to `extract.select(doc, spec)` or
`extract.select_styled(doc, styles, spec)`. The result is a JSON string.

```json
{
  "title": "h1",
  "products": {
    "selector": "main .product",
    "all": true,
    "fields": {
      "id": {"attr": "data-id"},
      "name": "h2",
      "url": {"selector": "a", "attr": "href", "absolute": true},
      "price": {"selector": ".price", "regex": "[^0-9.]+", "replace": "", "type": "number"},
      "unit": {"selector": ".price", "regex": "per (.+)", "group": 1},
      "details": {"selector": ".description", "type": "markdown"},
      "markup": {"selector": "footer", "type": "html"}
    }
  }
}
```

A field name maps to a CSS selector string (first match, visible text), or to
an object. Selectors use `css.parse_selector` and `css.query`. Omit selector
in an object or use `:scope` to read the current node. `fields` makes an object
relative to that match. `all: true` (alias `list`) returns an array in DOM order,
empty if unmatched. Missing scalar matches or attributes, invalid selectors,
invalid conversions and failed capture matches yield null. A malformed top
level yields null. Limit: 24 nested field levels and 100,000 field/match visits.

`type` is text (default), html (inner), outer_html, markdown, or number. An
`attr` reads a raw attribute instead of content. `absolute: true` resolves that
value as a URL. HTML and attributes can contain hidden or active content;
do not insert them into another page unsanitized. `regex` runs Blood regex on
the string before numeric conversion. Without `replace` it takes the first
match (group 0 by default); otherwise it replaces all matches, supporting
capture references such as `$1`. Numbers are parsed after trimming; use regex
to remove currency signs or thousands separators.
