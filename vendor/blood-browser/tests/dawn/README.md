# Two local Shopify page templates

Use a **local** checkout of Shopify's Dawn theme to develop two alternate
page templates: a studio landing page with a slideshow, and a journal
page with rich text and paired actions. Both have a three-column media
section, a mobile carousel and a shared two-message announcement bar.

`pages.mjs` defines the sections, blocks and header group as Shopify JSON
template data. `theme.mjs` renders these through the checkout's actual
Liquid sections, layout style block, main shell, CSS assets and icons.
`compare.mjs` serves the results, Dawn's global.js, Assistant variable
WOFF2 and generated geometric studies on a temporary loopback server.
No storefront, customer data or checkout services are involved.

Use a Dawn checkout subject to its LICENSE.md (Shopify theme development).
No theme code is vendored here. Keep the rendered theme and captures local.
From the browser repo:

```sh
export DAWN_ROOT="$HOME/dawn-public" DAWN_LIB="$HOME/dawn-lib"
git clone https://github.com/Shopify/dawn.git "$DAWN_ROOT"
git -C "$DAWN_ROOT" checkout ff017e5e8e628baecea4dd43fc94b6c1116fee3e
npm install --prefix "$DAWN_LIB" --ignore-scripts --no-audit --no-fund liquidjs@10.31.1 @fontsource-variable/assistant@5.2.8
timeout 90 node tests/dawn/compare.mjs "$BIN" "$OUT"
timeout 90 node tests/dawn/compare.mjs "$BIN" "$OUT" --next
```

The second run clicks each visible Next control using the theme's own
handlers. It sets scroll-behavior to auto in both browsers to compare
settled positions, not animation clocks. The initial run compares 390×844
and 1280×720 full pages. The second compares viewports at the same
widths: CDP full capture can re-snap a carousel even after reporting
the final scroll offsets. Both use the lab AA scorer. Failure means unequal
page size, fewer than 99% matching pixels or a difference over 0.5 CSS
pixels in a measured rectangle, text width or scroll metric. Hidden
controls and offscreen slides are included. The JSON files beside the
paired PNGs give the individual measurements in DOM order.

This is a theme development harness, not a general Shopify emulator.
Local filters stand in for Shopify image and asset URLs, translations,
neutral background contrast and font objects. Geography selectors,
cart drawer, navigation, reveal-on-scroll and automatic rotation are
off. The artwork is a local substitute for the template's shop_images
references. The tests don't measure a live store or platform pass rate.
