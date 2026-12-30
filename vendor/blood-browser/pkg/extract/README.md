# Reading a loaded page

```sh
blood-browser text URL --selector article
blood-browser links URL --selector nav
blood-browser metadata URL
blood-browser extract URL --selector main --spec '{"title":"h1","urls":{"selector":"a","all":true,"attr":"href","absolute":true}}'
blood-browser tables URL --format csv
blood-browser markdown URL --main-only --no-images
```

See [the extraction schema](../../docs/extract.md) for field types, table
span expansion, links and metadata. Tables default to JSON. Markdown also
takes `--no-links` to keep the labels without their destinations.
`--selector` sets the root to the first match; this applies to text,
Markdown, HTML, links, metadata, tables and field extraction. Use `:scope`
in an extraction spec to read the selected root itself. URLs still resolve
against the original document base. A missing root is an error, unlike a
missing field inside the spec, which returns null or an empty array.
