# 30 tested examples

Use a POSIX shell in a scratch directory with `blood-browser` on PATH. The examples use
local inputs and overwrite the files they name. For a live page substitute a URL for
`--html …` or use the JSON field `url` instead of `html`.

## Command line

### 1. Turn an article into Markdown

```sh
blood-browser markdown --html '<h1>Field notes</h1><p>Take <strong>care</strong>.</p>'
```

### 2. Skip navigation and the footer

```sh
blood-browser text --main-only --html '<nav>Home</nav><article><p>A paper map shows the entire route at once. Fold it along the river and mark the first crossing.</p></article><footer>Subscribe</footer>'
```

### 3. Read just one section

```sh
blood-browser text --selector '#total' --html '<p>Order</p><p id=total>USD 19</p>'
```

### 4. Get rendered markup

```sh
blood-browser html --selector p --html '<p>Draft</p><script>document.querySelector("p").textContent="Final"</script>'
```

### 5. Read without running scripts

```sh
blood-browser text --no-js --html '<p>Draft</p><script>document.querySelector("p").textContent="Final"</script>'
```

### 6. Resolve relative links against a base URL without fetching it

```sh
blood-browser links --html '<a href="/news">Read</a>' http://localhost/
```

### 7. Keep labels but omit link destinations

```sh
blood-browser markdown --no-links --html '<a href="http://localhost/news">Today</a>'
```

### 8. Read UTF-8 data from a URL

```sh
blood-browser text 'data:text/plain;charset=utf-8,Caf%C3%A9%20menu'
```

### 9. Create and read a local file

```sh
printf '%s' '<p>Local</p>' > local.html && blood-browser text "file://$PWD/local.html"
```

### 10. Extract records with numeric IDs

```sh
blood-browser extract --spec '{"items":{"selector":"li","all":true,"fields":{"id":{"attr":"data-id","type":"number"},"name":{}}}}' --html '<ul><li data-id=6>Tea<li data-id=7>Coffee</ul>'
```

### 11. Read a table as JSON

```sh
blood-browser tables --html '<table><tr><th>Item<th>USD<tr><td>Tea<td>4</table>'
```

### 12. Export CSV to a file

```sh
blood-browser tables --format csv -o prices.csv --html '<table><tr><th>Item<th>USD<tr><td>Tea<td>4</table>'
```

### 13. Read a JavaScript value

```sh
blood-browser eval --script 'document.querySelectorAll("li").length' --html '<ul><li data-id=6>Tea<li data-id=7>Coffee</ul>'
```

### 14. Wait for a selector added by a timer

```sh
blood-browser text --wait-for '#ready' --timeout 2000 --html '<body><script>setTimeout(()=>document.body.innerHTML="<p id=ready>Done</p>",20)</script>'
```

### 15. Capture a small viewport

```sh
blood-browser screenshot --viewport 320x180 --html '<body style="margin:0;background:blue">' -o viewport.png
```

### 16. Capture an element at twice the resolution

```sh
blood-browser screenshot --scale 2 --selector '#card' --html '<div id=card style="width:48px;height:24px;background:red"></div>' -o card.png
```

### 17. Include content below the fold

```sh
blood-browser screenshot --viewport 96x48 --full-page --html '<body style="margin:0"><div style="background:red;height:240px"></div>' -o tall.png
```

### 18. Preserve transparency

```sh
blood-browser screenshot --transparent --viewport 64x64 --html '<body style="margin:0"><div id=card style="width:48px;height:24px;background:red"></div>' -o clear.png
```

### 19. Capture a dark theme

```sh
blood-browser screenshot --viewport 96x48 --dark --html '<style>@media(prefers-color-scheme:dark){body{background:black}}</style>' -o dark.png
```

### 20. Return Markdown and HTML from the same document

```sh
blood-browser render --outputs markdown,html --selector h1 --html '<h1>News</h1>'
```

## HTTP service

Start `blood-browser serve` in another terminal. In this shell set
`BB=http://127.0.0.1:9222`. These examples use curl and the default loopback configuration.

### 21. Send HTML and read Markdown

```sh
curl -fsS "$BB/v1/markdown" -H 'Content-Type: application/json' -d '{"html":"<h2>Notes</h2>"}'
```

### 22. Get page metadata including JSON-LD

```sh
curl -fsS "$BB/v1/metadata" -H 'Content-Type: application/json' -d '{"html":"<title>Maps</title><script type=application/ld+json>{\"name\":\"Maps\"}</script>"}'
```

### 23. Extract nested fields

```sh
curl -fsS "$BB/v1/extract" -H 'Content-Type: application/json' -d '{"html":"<ul><li data-id=6>Tea<li data-id=7>Coffee</ul>","spec":{"items":{"selector":"li","all":true,"fields":{"id":{"attr":"data-id","type":"number"},"name":{}}}}}'
```

### 24. Evaluate at a mobile viewport

```sh
curl -fsS "$BB/v1/evaluate" -H 'Content-Type: application/json' -d '{"html":"<body>","viewport":{"width":375,"height":812},"script":"[innerWidth,innerHeight]"}'
```

### 25. Wait for an expression

```sh
curl -fsS "$BB/v1/text" -H 'Content-Type: application/json' -d '{"html":"<p>Pending</p><script>setTimeout(()=>document.querySelector(\"p\").textContent=\"Ready\",20)</script>","wait_function":"document.querySelector(\"p\").textContent===\"Ready\"","timeout_ms":2000}'
```

### 26. Type and click

```sh
curl -fsS "$BB/v1/text" -H 'Content-Type: application/json' -d '{"html":"<input><button onclick=\"this.nextElementSibling.textContent=this.previousElementSibling.value\">Save</button><p id=out></p>","actions":[{"type":"input","text":"Kyoto"},{"click":"button"}],"selector":"p"}'
```

### 27. Choose an option and read its value

```sh
curl -fsS "$BB/v1/evaluate" -H 'Content-Type: application/json' -d '{"html":"<select><option>Tea<option>Coffee</select>","actions":[{"select":"select","value":"Coffee"}],"script":"document.querySelector(\"select\").value"}'
```

### 28. Choose reduced motion

```sh
curl -fsS "$BB/v1/text" -H 'Content-Type: application/json' -d '{"html":"<style>@media(prefers-reduced-motion:reduce){i{display:none}}</style><p>Read<i> more</i></p>","reduced_motion":true}'
```

### 29. Clip a rectangle

```sh
curl -fsS "$BB/v1/screenshot" -H 'Content-Type: application/json' -d '{"html":"<body style=\"margin:0;background:blue\">","clip":{"x":12,"y":16,"width":64,"height":32}}' -o clip.png
```

### 30. Run a script before gathering two outputs

```sh
curl -fsS "$BB/v1/render" -H 'Content-Type: application/json' -d '{"html":"<p>Draft</p>","actions":[{"evaluate":"document.querySelector(\"p\").textContent=\"Final\""}],"selector":"p","outputs":["html","markdown"]}'
```
From a checkout, verify these commands with `tests/usecases/run --match ^examples/`.
