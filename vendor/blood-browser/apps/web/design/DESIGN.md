# Design: Context.dev's brand in blood red

The site must look like it came from Context.dev's own design team, with one change: **the brand blue is blood red.** Everything here comes from Context.dev's brand guidelines and live site. Values are exact; use them as they are. Look at every image in `reference/` before you design anything, and compare your work with them side by side.

## The idea

The logomark is a square with a circular hole and the circle that fits it. Everything else is built from that circle.

- **Hollow circle:** the open web, a page nobody has loaded yet.
- **Solid circle:** the page, rendered.

Patterns, illustrations, charts and loading states tell that story with the same circle. If a new element doesn't come from the circle, question it. The blood theme comes from colour and from dotted drawings (a drop filling up, a browser window, a page turning solid), never from gore, splatter, drips or horror type.

## Colour

Three colours: **blood `#DC1F3A`, black `#000000`, white `#FFFFFF`.** Every other tone is one of them at an opacity step. No gradients, no second accent, no cream, no tinted neutrals.

| Step | 100 | 90 | 80 | 70 | 60 | 50 | 40 | 30 | 20 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Blood on white | `#DC1F3A` | `#E0354E` | `#E34C61` | `#E66275` | `#EA7989` | `#EE8F9C` | `#F1A5B0` | `#F4BCC4` | `#F8D2D8` | `#FCE9EB` |
| Blood on black | `#DC1F3A` | `#C61C34` | `#B0192E` | `#9A1629` | `#841323` | `#6E101D` | `#580C17` | `#420911` | `#2C060C` | `#160306` |
| Black on white | `#000000` | `#191919` | `#333333` | `#4D4D4D` | `#666666` | `#808080` | `#999999` | `#B2B2B2` | `#CCCCCC` | `#E6E6E6` |

- Layouts sit on flat **white**, **blood** or **black**. White is the default; blood is for the hero panel and the closing section.
- On white: accents are blood, body text is black at 70% (60% for secondary). On blood: text, marks and outlines are white. Hairlines are `#E5E7EB`, code windows near-black.
- Blood on white has 4.9:1 contrast. On black it has 4.3:1, so small text there uses `#EA7989` or white.
- Red is the brand here, so errors and warnings need an icon and words, not colour alone.
- Dark theme: near-black `#0C0C0D` surfaces, text `#F4F4F5`, links `#EA7989`, and large blood panels drop to `#580C17`. Code windows look the same in both themes.

## Type

| Font | Use |
|---|---|
| **Rethink Sans**, Regular 400 | Everything: headlines, body, buttons, navigation. Hierarchy comes from size and colour, **never from weight.** |
| **Doto** | Large figures only, such as benchmark numbers, and short dotted labels inside illustrations. Never running text. |
| **IBM Plex Mono** | Code |

Files with their licences are in `public/fonts`; host them locally. Sizes in px: 96, 72, **56 (h1), 44 (h2), 32 (h3), 24 (h4), 20 (h5)**, 18, 16, 14, 12. Line height 1.15 for display, 1.2 for headings, 1.3 for short text, and 1.6 for documentation prose. Section headlines: 44 px (32 on phones), line height 1.12, letter spacing -0.035em, balanced wrapping, 672 px wide at most.

**Two-tone headlines:** most of the line in black, the key phrase in blood. "A browser written from scratch *in Blood.*"

## Layout

- Content column 1100 px wide, with 24 px gutters on phones and 48 px on desktop.
- **Section frame:** a 1 px `#E5E7EB` line runs down each edge of the column for the whole page. A full-width line starts every section, and another separates its heading from its content. An 8 px solid `#D1D5DB` dot sits on every crossing, except next to the navigation bar.
- Sections: 48 px padding at the top, 80 px at the bottom (40 and 64 on phones). Headings are left-aligned; only the hero is centred.

## Components

- **Pill button:** fully round, 1 px border, 12 px by 20 px padding, 16 px Regular, sentence case. Primary is filled black with white text. Secondary is white with a blood border and label, `#FCE9EB` on hover. On blood panels: white outline and label.
- **Framed card:** white, 14 px corners, a 1 px ring of black at 8%, and around it an 8 px frame of blood at 10%, which shares the same corner radius. 24 to 32 px padding, 24 px between cards.
- **Hero panel:** a large blood panel with rounded corners and a grid of hollow white dots around its edge, holding one white working card. Context.dev's holds a search box; ours holds the tabbed example (command line, Playwright, Puppeteer, Selenium, MCP).
- **Code window:** near-black, 14 px corners, three window dots, language tabs, a copy button, and a one-line install footer. It sits on a field of hollow dots.
- **Links:** blood, no underline until hover. Keyboard focus is a clear 2 px ring.

## Dots

- **Pattern:** a regular grid of circles whose spacing is twice their diameter. Hollow ones have a 1 px stroke. A few small solid clusters (plus or diamond, 1-3-5-3-1 or 2x2) sit away from the centre. It goes behind or beside content, never behind body text.
- **Illustrations:** a 14 px grid. Solid dot radius 5.2, ring radius 4.6 with a 1.2 stroke, faint rings at 28% opacity around the shape. Solid dots carry the outline, rings carry the middle tones. Keep one or two empty cells between parts. Letters need strokes at least 4 cells thick.
- Scripts that make them are in `dither/`. Ready-made ones are in `public/brand/graphics`, on white, blood and black.
- **Draw at least three new ones for this site** in the same style: a drop filling from hollow to solid dots (the hero or closing image), a browser window made of dots, and one that shows speed or memory against Chromium from the real benchmark data.
- Motion: dots fill in or change once when they come into view, quickly and calmly. No looping decoration. Everything is still with reduced motion.

## Logo

Use the files in `public/brand` as they are. White logomark on blood for the favicon, app icon and social image; the blood and black logo on white; the blood and white logo on dark. Clear space is a third of the mark's width and the minimum height is 16 px. Don't stretch, rotate, outline or add effects. The owner asked for the red version for this project. Write "Context.dev" in full, and name the product "Blood Browser by Context.dev". Don't use the Blood language's own logo as ours.

## Docs

Same fonts, colours and dots, but calmer: white page, black text, blood for links and the current page, framed code windows, hairline tables. Theme Fumadocs completely, including its sidebar, search, tabs, callouts and code blocks, so nothing looks like the default theme. Prose is 16 px, 720 px wide at most.

## Before you call it done

1. Put screenshots of the site next to `reference/` at 1440, 768 and 390 px wide, in both themes. If a stranger couldn't tell it was the same company, keep going.
2. Check for anything that doesn't belong: bold headings, gradients, shadows, emoji, icon grids, purple, generic feature cards, filler copy.
3. Copy is short and concrete, in sentence case. No invented numbers, logos or quotes.
4. No layout shift, no horizontal scrolling, readable contrast, and full keyboard use.
5. Review it as a design critic at least three times, and fix what you find each time. Keep the before and after screenshots in the worker's report.

`reference/` and this file are for building the site. Don't ship them with it.
