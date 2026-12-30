"""The CSS property tables: one line per longhand, `name | flags | initial | grammar`.

Flags: `i` inherited, `L` list of comma-separated layers. The initial value is the text
getComputedStyle gives. The grammar is the CSS value definition syntax with these types:
  len lp num int pct np (number or percentage)   with a `0` suffix for "not negative", int1 for >= 1, num01 for 0 to 1
  angle time time0 color image url str ident dashed pos family res ratio any
Order matters: the first block is what later values depend on, so it is computed first.
"""
AL = "[ stretch | [ first | last ]? baseline | [ unsafe | safe ]? [ normal | center | start | end | flex-start | flex-end | flow-start | flow-end | self-start | self-end ] ]"
CP = "[ center | start | end | flex-start | flex-end | flow-start | flow-end ]"
TR = "[ <lp0> | <flex> | min-content | max-content | auto | minmax( <any>+ ) | fit-content( <lp0> ) ]"
BS = "none | hidden | dotted | dashed | solid | double | groove | ridge | inset | outset"
BW = "<len0> | thin | medium | thick"
DIM = "auto | <lp0> | min-content | max-content | fit-content | stretch | -webkit-fill-available | -webkit-fit-content | -webkit-min-content | -webkit-max-content"
MAXD = DIM.replace("auto |", "none |", 1)
BOX = "border-box | padding-box | content-box"
MBOX = BOX + " | fill-box | stroke-box | view-box"
GL = "auto | <any>+"
EASE = "ease | linear | ease-in | ease-out | ease-in-out | step-start | step-end | cubic-bezier( <num01> , <num> , <num01> , <num> ) | steps( <int1> [ , [ jump-start | jump-end | jump-none | jump-both | start | end ] ]? ) | linear( <any>+ )"
SPAN = "normal | <lp> | [ cover | contain | entry | exit | entry-crossing | exit-crossing | scroll ] <lp>?"
TFN = "matrix( <num>#{6} ) | matrix3d( <num>#{16} ) | translate( <lp>#{1,2} ) | translatex( <lp> ) | translatey( <lp> ) | translatez( <len> ) | translate3d( <lp> , <lp> , <len> ) | scale( <np>#{1,2} ) | scalex( <np> ) | scaley( <np> ) | scalez( <np> ) | scale3d( <np>#{3} ) | rotate( <angle0> ) | rotatex( <angle0> ) | rotatey( <angle0> ) | rotatez( <angle0> ) | rotate3d( <num> , <num> , <num> , <angle0> ) | skew( <angle0>#{1,2} ) | skewx( <angle0> ) | skewy( <angle0> ) | perspective( [ none | <len0> ] )"
SHADOW = "[ <color>? && [ <len>{2} <len0>? ] ]"
FFN = "<url> | blur( <len0>? ) | brightness( <np0>? ) | contrast( <np0>? ) | grayscale( <np0>? ) | hue-rotate( <angle0>? ) | invert( <np0>? ) | opacity( <np0>? ) | saturate( <np0>? ) | sepia( <np0>? ) | drop-shadow( <color>? && <len>{2,3} )"
SHAPE = "inset( <any>+ ) | xywh( <any>+ ) | rect( <any>+ ) | circle( <any>* ) | ellipse( <any>* ) | polygon( <any>+ ) | path( <any>+ ) | shape( <any>+ )"
BLEND = "normal | multiply | screen | overlay | darken | lighten | color-dodge | color-burn | hard-light | soft-light | difference | exclusion | hue | saturation | color | luminosity"
SNAP = "none | start | end | center"
AREA = "none | [ left | center | right | span-left | span-right | x-start | x-end | span-x-start | span-x-end | self-x-start | self-x-end | span-self-x-start | span-self-x-end | span-all | top | bottom | span-top | span-bottom | y-start | y-end | span-y-start | span-y-end | self-y-start | self-y-end | block-start | block-end | span-block-start | span-block-end | inline-start | inline-end | span-inline-start | span-inline-end | start | end | span-start | span-end | self-start | self-end ]{1,2}"
CORNER = "round | scoop | bevel | notch | square | squircle | superellipse( [ <num> | infinity | -infinity ] )"
CHAIN = "none | <dashed>#"
RVI = "normal | all | between | around"
RBR = "normal | none | intersection | spanning-item"
CUR = "auto | default | none | context-menu | help | pointer | progress | wait | cell | crosshair | text | vertical-text | alias | copy | move | no-drop | not-allowed | e-resize | n-resize | ne-resize | nw-resize | s-resize | se-resize | sw-resize | w-resize | ew-resize | ns-resize | nesw-resize | nwse-resize | col-resize | row-resize | all-scroll | zoom-in | zoom-out | grab | grabbing | -webkit-zoom-in | -webkit-zoom-out | -webkit-grab | -webkit-grabbing"
LIST = "disc | circle | square | decimal | decimal-leading-zero | lower-roman | upper-roman | lower-greek | lower-latin | upper-latin | lower-alpha | upper-alpha | disclosure-open | disclosure-closed | none | <str> | <ident>"

FIRST = f"""
direction |i| ltr | ltr | rtl
writing-mode |i| horizontal-tb | horizontal-tb | vertical-rl | vertical-lr | sideways-rl | sideways-lr | lr | lr-tb | rl | rl-tb | tb | tb-rl
color-scheme |i| normal | normal | [ light | dark | only | <ident> ]+
font-family |i| "Times New Roman" | <family>
math-depth |i| 0 | auto-add | add( <int> ) | <int>
font-size |i| 16px | <lp0> | xx-small | x-small | small | medium | large | x-large | xx-large | xxx-large | -webkit-xxx-large | larger | smaller | math
font-weight |i| 400 | normal | bold | bolder | lighter | <numw>
font-stretch |i| 100% | normal | ultra-condensed | extra-condensed | condensed | semi-condensed | semi-expanded | expanded | extra-expanded | ultra-expanded | <pct0>
font-style |i| normal | normal | italic | oblique <angle>?
font-size-adjust |i| none | none | [ ex-height | cap-height | ch-width | ic-width | ic-height ]? [ from-font | <num0> ]
zoom || 1 | normal | <np0>
line-height |i| normal | normal | <num0> | <lp0>
color |i| rgb(0, 0, 0) | <color>
"""

TYPED = f"""
display || inline | none | contents | block | inline | inline-block | flow-root | flex | inline-flex | grid | inline-grid | list-item | table | inline-table | table-row-group | table-header-group | table-footer-group | table-row | table-cell | table-column-group | table-column | table-caption | ruby | ruby-text | math | -webkit-box | -webkit-inline-box | -webkit-flex | -webkit-inline-flex | [ [ block | inline ] || [ flow | flow-root | table | flex | grid | ruby | math ] || list-item ]
position || static | static | relative | absolute | fixed | sticky
float || none | none | left | right | inline-start | inline-end
clear || none | none | left | right | both | inline-start | inline-end
overflow-x || visible | visible | hidden | clip | scroll | auto | overlay
overflow-y || visible | visible | hidden | clip | scroll | auto | overlay
box-sizing || content-box | content-box | border-box
width || auto | {DIM}
height || auto | {DIM}
min-width || auto | {DIM}
min-height || auto | {DIM}
max-width || none | {MAXD}
max-height || none | {MAXD}
aspect-ratio || auto | auto || <ratio>
margin-top || 0px | auto | <lp>
margin-right || 0px | auto | <lp>
margin-bottom || 0px | auto | <lp>
margin-left || 0px | auto | <lp>
padding-top || 0px | <lp0>
padding-right || 0px | <lp0>
padding-bottom || 0px | <lp0>
padding-left || 0px | <lp0>
top || auto | auto | <lp>
right || auto | auto | <lp>
bottom || auto | auto | <lp>
left || auto | auto | <lp>
border-top-style || none | {BS}
border-right-style || none | {BS}
border-bottom-style || none | {BS}
border-left-style || none | {BS}
border-top-width || 0px | {BW}
border-right-width || 0px | {BW}
border-bottom-width || 0px | {BW}
border-left-width || 0px | {BW}
border-top-color || rgb(0, 0, 0) | <color>
border-right-color || rgb(0, 0, 0) | <color>
border-bottom-color || rgb(0, 0, 0) | <color>
border-left-color || rgb(0, 0, 0) | <color>
border-top-left-radius || 0px | <lp0>{{1,2}}
border-top-right-radius || 0px | <lp0>{{1,2}}
border-bottom-right-radius || 0px | <lp0>{{1,2}}
border-bottom-left-radius || 0px | <lp0>{{1,2}}
outline-style || none | auto | none | dotted | dashed | solid | double | groove | ridge | inset | outset
outline-width || 3px | {BW}
outline-color || rgb(0, 0, 0) | auto | <color>
outline-offset || 0px | <len>
background-color || rgba(0, 0, 0, 0) | <color>
background-image |L| none | [ none | <image> ]#
background-position-x |L| 0% | [ center | left | right | x-start | x-end | [ [ left | right ] <lp> ] | <lp> ]#
background-position-y |L| 0% | [ center | top | bottom | y-start | y-end | [ [ top | bottom ] <lp> ] | <lp> ]#
background-size |L| auto | [ cover | contain | [ auto | <lp0> ]{{1,2}} ]#
background-repeat |L| repeat | [ repeat-x | repeat-y | [ repeat | no-repeat | space | round ]{{1,2}} ]#
background-attachment |L| scroll | [ scroll | fixed | local ]#
background-origin |L| padding-box | [ {BOX} ]#
background-clip |L| border-box | [ {BOX} | text | border-area ]#
mask-image |L| none | [ none | <image> ]#
-webkit-mask-position-x |L| 0% | [ center | left | right | [ [ left | right ] <lp> ] | <lp> ]#
-webkit-mask-position-y |L| 0% | [ center | top | bottom | [ [ top | bottom ] <lp> ] | <lp> ]#
mask-size |L| auto | [ cover | contain | [ auto | <lp0> ]{{1,2}} ]#
mask-repeat |L| repeat | [ repeat-x | repeat-y | [ repeat | no-repeat | space | round ]{{1,2}} ]#
mask-origin |L| border-box | [ {MBOX} ]#
mask-clip |L| border-box | [ {MBOX} | no-clip | text ]#
box-shadow || none | none | [ inset? && [ <len>{{2}} <len0>? <len>? ] && <color>? ]#
opacity || 1 | <np>
z-index || auto | auto | <int>
vertical-align || baseline | baseline | sub | super | top | text-top | middle | bottom | text-bottom | -webkit-baseline-middle | <lp>
text-decoration-line || none | none | spelling-error | grammar-error | [ underline || overline || line-through || blink ]
text-decoration-style || solid | solid | double | dotted | dashed | wavy
text-decoration-color || rgb(0, 0, 0) | <color>
text-decoration-thickness || auto | auto | from-font | <lp>
text-overflow || clip | [ clip | ellipsis | <str> ]{{1,2}}
-webkit-line-clamp || none | none | <int1>
unicode-bidi || normal | normal | embed | isolate | bidi-override | isolate-override | plaintext | -webkit-isolate | -webkit-plaintext | -webkit-isolate-override
transform || none | none | [ {TFN} ]+
translate || none | none | <lp> [ <lp> <len>? ]?
rotate || none | none | [ x | y | z | <num>{{3}} ]? && <angle>
scale || none | none | <np>{{1,3}}
transform-origin || 50% 50% | <pos2> <len>?
filter || none | none | [ {FFN} ]+
backdrop-filter || none | none | [ {FFN} ]+
mix-blend-mode || normal | {BLEND} | plus-lighter
isolation || auto | auto | isolate
will-change || auto | auto | <ident>#
clip-path || none | none | <url> | [ {SHAPE} ] || [ {BOX} | margin-box | fill-box | stroke-box | view-box ]
object-fit || fill | fill | contain | cover | none | scale-down
object-position || 50% 50% | <pos>
table-layout || auto | auto | fixed
flex-direction || row | row | row-reverse | column | column-reverse
flex-wrap || nowrap | nowrap | wrap | wrap-reverse
flex-grow || 0 | <num0>
flex-shrink || 1 | <num0>
flex-basis || auto | content | {DIM}
order || 0 | <int>
justify-content || normal | normal | stretch | space-between | space-around | space-evenly | [ unsafe | safe ]? [ left | right | {CP} ]
align-content || normal | normal | stretch | space-between | space-around | space-evenly | [ first | last ]? baseline | [ unsafe | safe ]? {CP}
align-items || normal | {AL}
align-self || auto | auto | [ unsafe | safe ]? anchor-center | {AL}
justify-items || normal | [ legacy && [ left | right | center ]? ] | left | right | [ unsafe | safe ] [ left | right ] | {AL}
justify-self || auto | auto | left | right | [ unsafe | safe ] [ left | right ] | [ unsafe | safe ]? anchor-center | {AL}
row-gap || normal | normal | <lp0>
column-gap || normal | normal | <lp0>
grid-template-columns || none | none | <tracks>
grid-template-rows || none | none | <tracks>
grid-template-areas || none | none | <str>+
grid-auto-columns || auto | {TR}+
grid-auto-rows || auto | {TR}+
grid-auto-flow || row | [ row | column ] || dense
grid-row-start || auto | <gline>
grid-row-end || auto | <gline>
grid-column-start || auto | <gline>
grid-column-end || auto | <gline>
column-count || auto | auto | <int1>
column-width || auto | auto | <len0>
column-rule-style || none | {BS}
column-rule-width || 3px | {BW}
column-rule-color || rgb(0, 0, 0) | <color>
column-span || none | none | all
content || normal | normal | none | [ [ <str> | <image> | counter( <ident> [ , [ {LIST} ] ]? ) | counters( <ident> , <str> [ , [ {LIST} ] ]? ) | attr( <any>+ ) | open-quote | close-quote | no-open-quote | no-close-quote ]+ [ / [ <str> | counter( <any>+ ) | attr( <any>+ ) ]+ ]? ]
counter-reset || none | none | [ <ident> <int>? | reversed( <ident> ) <int>? ]+
counter-increment || none | none | [ <ident> <int>? ]+
counter-set || none | none | [ <ident> <int>? ]+
appearance || none | none | auto | button | textfield | searchfield | menulist | menulist-button | listbox | checkbox | radio | push-button | square-button | slider-horizontal | sliderthumb-horizontal | sliderthumb-vertical | slider-vertical | searchfield-cancel-button | textarea | progress-bar | meter | media-slider | media-sliderthumb | media-volume-slider | media-volume-sliderthumb | inner-spin-button | base-select | base
contain || none | none | strict | content | [ [ size | inline-size ] || layout || style || paint ]
content-visibility || visible | visible | auto | hidden
container-type || normal | normal | size | inline-size | [ [ size | inline-size ] || scroll-state ]
container-name || none | none | <ident>+
text-align |i| start | start | end | left | right | center | justify | -webkit-center | -webkit-left | -webkit-right | -webkit-auto | -webkit-match-parent
text-align-last |i| auto | auto | start | end | left | right | center | justify
text-indent |i| 0px | <lp> && hanging? && each-line?
text-transform |i| none | none | math-auto | [ capitalize | uppercase | lowercase ] || full-width || full-size-kana
white-space-collapse |i| collapse | collapse | preserve | preserve-breaks | preserve-spaces | break-spaces
text-wrap-mode |i| wrap | wrap | nowrap
word-break |i| normal | normal | break-all | keep-all | break-word | auto-phrase
overflow-wrap |i| normal | normal | break-word | anywhere
hyphens |i| manual | none | manual | auto
tab-size |i| 8 | <num0> | <len0>
letter-spacing |i| normal | normal | <lp>
word-spacing |i| 0px | normal | <lp>
visibility |i| visible | visible | hidden | collapse
list-style-type |i| disc | {LIST}
list-style-image |i| none | none | <image>
list-style-position |i| outside | inside | outside
border-collapse |i| separate | separate | collapse
-webkit-border-horizontal-spacing |i| 0px | <len0>
-webkit-border-vertical-spacing |i| 0px | <len0>
caption-side |i| top | top | bottom
empty-cells |i| show | show | hide
font-variant-caps |i| normal | normal | small-caps | all-small-caps | petite-caps | all-petite-caps | unicase | titling-caps
font-kerning |i| auto | auto | normal | none
font-variant-ligatures |i| normal | normal | none | [ [ common-ligatures | no-common-ligatures ] || [ discretionary-ligatures | no-discretionary-ligatures ] || [ historical-ligatures | no-historical-ligatures ] || [ contextual | no-contextual ] ]
font-feature-settings |i| normal | normal | [ <str> [ <int0> | on | off ]? ]#
text-shadow |i| none | none | {SHADOW}#
-webkit-text-fill-color |i| rgb(0, 0, 0) | <color>
-webkit-locale |i| auto | auto | <str>
pointer-events |i| auto | auto | none | visiblepainted | visiblefill | visiblestroke | visible | painted | fill | stroke | all | bounding-box
cursor |i| auto | [ [ [ <url> | image-set( <any>+ ) | -webkit-image-set( <any>+ ) ] <num>{{0,2}} , ]* [ {CUR} ] ]
fill |i| rgb(0, 0, 0) | none | context-fill | context-stroke | <url> [ none | <color> ]? | <color>
fill-opacity |i| 1 | <np>
fill-rule |i| nonzero | nonzero | evenodd
stroke |i| none | none | context-fill | context-stroke | <url> [ none | <color> ]? | <color>
stroke-opacity |i| 1 | <np>
stroke-width |i| 1px | <lpn0>
stroke-linecap |i| butt | butt | round | square
stroke-linejoin |i| miter | miter | bevel | round | miter-clip | arcs
stroke-miterlimit |i| 4 | <num0>
stroke-dasharray |i| none | none | <lpn0>+ | <lpn0>#
stroke-dashoffset |i| 0px | <lpn>
stop-color || rgb(0, 0, 0) | <color>
stop-opacity || 1 | <np>
"""

OTHER = f"""
accent-color |i| auto | auto | <color>
alignment-baseline || auto | auto | baseline | before-edge | text-before-edge | middle | central | after-edge | text-after-edge | ideographic | alphabetic | hanging | mathematical
anchor-name || none | {CHAIN}
anchor-scope || none | none | all | <dashed>#
animation-composition || replace | [ replace | add | accumulate ]#
animation-delay || 0s | <time>#
animation-direction || normal | [ normal | reverse | alternate | alternate-reverse ]#
animation-duration || 0s | [ auto | <time0> ]#
animation-fill-mode || none | [ none | forwards | backwards | both ]#
animation-iteration-count || 1 | [ infinite | <num0> ]#
animation-name || none | [ none | <ident> | <str> ]#
animation-play-state || running | [ running | paused ]#
animation-range-end || normal | [ {SPAN} ]#
animation-range-start || normal | [ {SPAN} ]#
animation-timeline || auto | [ auto | none | <dashed> | scroll( <any>* ) | view( <any>* ) ]#
animation-timing-function || ease | [ {EASE} ]#
animation-trigger || none | none | <any>+
app-region || none | none | drag | no-drag
backface-visibility || visible | visible | hidden
background-blend-mode || normal | [ {BLEND} ]#
baseline-shift || 0px | baseline | sub | super | <lpn>
baseline-source || auto | auto | first | last
border-image-outset || 0 | [ <len0> | <num0> ]{{1,4}}
border-image-repeat || stretch | [ stretch | repeat | round | space ]{{1,2}}
border-image-slice || 100% | [ <num0> | <pct0> ]{{1,4}} && fill?
border-image-source || none | none | <image>
border-image-width || 1 | [ <lp0> | <num0> | auto ]{{1,4}}
border-shape || none | none | <any>+
box-decoration-break || slice | slice | clone
break-after || auto | auto | avoid | always | all | avoid-page | page | left | right | recto | verso | avoid-column | column
break-before || auto | auto | avoid | always | all | avoid-page | page | left | right | recto | verso | avoid-column | column
break-inside || auto | auto | avoid | avoid-page | avoid-column
buffered-rendering || auto | auto | dynamic | static
caret-animation |i| auto | auto | manual
caret-color |i| rgb(0, 0, 0) | auto | <color>
caret-shape |i| auto | auto | bar | block | underscore
clip || auto | auto | rect( [ [ auto | <len> ] ,? ]{{4}} )
clip-rule |i| nonzero | nonzero | evenodd
color-interpolation |i| srgb | auto | srgb | linearrgb
color-interpolation-filters |i| linearrgb | auto | srgb | linearrgb
color-rendering |i| auto | auto | optimizespeed | optimizequality
column-fill || balance | balance | auto
column-height || auto | auto | <len0>
column-rule-break || normal | {RBR}
column-rule-inset-cap-end || 0px | overlap-join | <lp>
column-rule-inset-cap-start || 0px | overlap-join | <lp>
column-rule-inset-junction-end || 0px | overlap-join | <lp>
column-rule-inset-junction-start || 0px | overlap-join | <lp>
column-rule-visibility-items || normal | {RVI}
column-wrap || auto | auto | wrap | nowrap
contain-intrinsic-height || none | [ auto? [ none | <len0> ] ]
contain-intrinsic-width || none | [ auto? [ none | <len0> ] ]
corner-bottom-left-shape || round | {CORNER}
corner-bottom-right-shape || round | {CORNER}
corner-top-left-shape || round | {CORNER}
corner-top-right-shape || round | {CORNER}
cx || 0px | <lpn>
cy || 0px | <lpn>
d || none | none | path( <str> )
dominant-baseline |i| auto | auto | use-script | no-change | reset-size | ideographic | alphabetic | hanging | mathematical | central | middle | text-after-edge | text-before-edge
dynamic-range-limit |i| no-limit | standard | no-limit | constrained | dynamic-range-limit-mix( <any>+ )
field-sizing || fixed | fixed | content
flex-line-count || 1 | auto | <int1>
flood-color || rgb(0, 0, 0) | <color>
flood-opacity || 1 | <np>
font-language-override |i| normal | normal | <str>
font-optical-sizing |i| auto | auto | none
font-palette |i| normal | normal | light | dark | <dashed> | palette-mix( <any>+ )
font-synthesis-small-caps |i| auto | auto | none
font-synthesis-style |i| auto | auto | none
font-synthesis-weight |i| auto | auto | none
font-variant-alternates |i| normal | normal | [ historical-forms || stylistic( <ident> ) || styleset( <ident># ) || character-variant( <ident># ) || swash( <ident> ) || ornaments( <ident> ) || annotation( <ident> ) ]
font-variant-east-asian |i| normal | normal | [ [ jis78 | jis83 | jis90 | jis04 | simplified | traditional ] || [ full-width | proportional-width ] || ruby ]
font-variant-emoji |i| normal | normal | text | emoji | unicode
font-variant-numeric |i| normal | normal | [ [ lining-nums | oldstyle-nums ] || [ proportional-nums | tabular-nums ] || [ diagonal-fractions | stacked-fractions ] || ordinal || slashed-zero ]
font-variant-position |i| normal | normal | sub | super
font-variation-settings |i| normal | normal | [ <str> <num> ]#
forced-color-adjust |i| auto | auto | none | preserve-parent-color
hyphenate-character |i| auto | auto | <str>
hyphenate-limit-chars |i| auto | [ auto | <int1> ]{{1,3}}
image-orientation |i| from-image | from-image | none
image-rendering |i| auto | auto | pixelated | crisp-edges | -webkit-optimize-contrast
initial-letter || normal | normal | <num0> [ <int1> | drop | raise ]?
interactivity |i| auto | auto | inert
interest-delay-end || normal | normal | <time0>
interest-delay-start || normal | normal | <time0>
interpolate-size |i| numeric-only | numeric-only | allow-keywords
lighting-color || rgb(255, 255, 255) | <color>
line-break |i| auto | auto | loose | normal | strict | anywhere | after-white-space
marker-end |i| none | none | <url>
marker-mid |i| none | none | <url>
marker-start |i| none | none | <url>
mask-composite || add | [ add | subtract | intersect | exclude ]#
mask-mode || match-source | [ match-source | alpha | luminance ]#
mask-type || luminance | luminance | alpha
math-shift |i| normal | normal | compact
math-style |i| normal | normal | compact
object-view-box || none | none | {SHAPE}
offset-anchor || auto | auto | <pos>
offset-distance || 0px | <lp>
offset-path || none | none | [ [ <url> | ray( <any>+ ) | {SHAPE} ] || [ {BOX} | margin-box | fill-box | stroke-box | view-box ] ]
offset-position || normal | normal | auto | <pos>
offset-rotate || auto 0deg | [ auto | reverse ] || <angle>
orphans |i| 2 | <int1>
overflow-anchor || auto | auto | none | visible
overflow-clip-margin || 0px | [ border-box | padding-box | content-box ] || <len0>
overlay || none | none | auto
overscroll-behavior-x || auto | auto | contain | none
overscroll-behavior-y || auto | auto | contain | none
page || auto | auto | <ident>
paint-order |i| normal | normal | [ fill || stroke || markers ]
perspective || none | none | <len0>
perspective-origin || 50% 50% | <pos>
position-anchor || normal | auto | normal | none | <dashed>
position-area || none | {AREA}
position-try-fallbacks || none | none | [ <dashed> || [ flip-block || flip-inline || flip-start || flip-x || flip-y ] | {AREA[7:]} ]#
position-try-order || normal | normal | most-width | most-height | most-block-size | most-inline-size
position-visibility || anchors-visible | always | anchors-visible | no-overflow
print-color-adjust |i| economy | economy | exact
quotes |i| auto | auto | none | [ <str> <str> ]+
r || 0px | <lpn0>
reading-flow || normal | normal | source-order | flex-visual | flex-flow | grid-rows | grid-columns | grid-order
reading-order || 0 | <int>
resize || none | none | both | horizontal | vertical | block | inline | auto
row-rule-break || normal | {RBR}
row-rule-color || rgb(0, 0, 0) | <color>
row-rule-inset-cap-end || 0px | overlap-join | <lp>
row-rule-inset-cap-start || 0px | overlap-join | <lp>
row-rule-inset-junction-end || 0px | overlap-join | <lp>
row-rule-inset-junction-start || 0px | overlap-join | <lp>
row-rule-style || none | {BS}
row-rule-visibility-items || normal | {RVI}
row-rule-width || 3px | {BW}
ruby-align |i| space-around | start | center | space-between | space-around
ruby-overhang |i| auto | auto | none | spaces
ruby-position |i| over | over | under
rule-overlap || row-over-column | row-over-column | column-over-row
rx || auto | auto | <lpn0>
ry || auto | auto | <lpn0>
scroll-behavior || auto | auto | smooth
scroll-initial-target || none | none | nearest
scroll-margin-bottom || 0px | <len>
scroll-margin-left || 0px | <len>
scroll-margin-right || 0px | <len>
scroll-margin-top || 0px | <len>
scroll-marker-group || none | none | [ before | after ] || [ links | tabs ]
scroll-padding-bottom || auto | auto | <lp0>
scroll-padding-left || auto | auto | <lp0>
scroll-padding-right || auto | auto | <lp0>
scroll-padding-top || auto | auto | <lp0>
scroll-snap-align || none | [ {SNAP} ]{{1,2}}
scroll-snap-stop || normal | normal | always
scroll-snap-type || none | none | [ x | y | block | inline | both ] [ mandatory | proximity ]?
scroll-target-group || none | none | auto
scroll-timeline-axis || block | [ block | inline | x | y ]#
scroll-timeline-name || none | [ none | <dashed> ]#
scrollbar-color |i| auto | auto | <color>{{2}}
scrollbar-gutter || auto | auto | stable && both-edges?
scrollbar-width || auto | auto | thin | none
shape-image-threshold || 0 | <np>
shape-margin || 0px | <lp0>
shape-outside || none | none | [ [ {SHAPE} ] || [ {BOX} | margin-box | half-border-box ] ] | <image>
shape-rendering |i| auto | auto | optimizespeed | crispedges | geometricprecision
speak |i| normal | none | normal | spell-out | digits | literal-punctuation | no-punctuation
text-anchor |i| start | start | middle | end
text-autospace |i| no-autospace | normal | no-autospace | auto
text-box-edge |i| auto | auto | [ text | cap | ex ] [ text | alphabetic ] | text
text-box-trim || none | none | trim-start | trim-end | trim-both
text-combine-upright |i| none | none | all
text-decoration-skip-ink |i| auto | auto | none | all
text-emphasis-color |i| rgb(0, 0, 0) | <color>
text-emphasis-position |i| over | [ over | under ] && [ right | left ]?
text-emphasis-style |i| none | none | [ [ filled | open ] || [ dot | circle | double-circle | triangle | sesame ] ] | <str>
text-fit || none | none | <any>+
text-justify |i| auto | auto | none | inter-word | inter-character | distribute
text-orientation |i| mixed | mixed | upright | sideways | sideways-right
text-rendering |i| auto | auto | optimizespeed | optimizelegibility | geometricprecision
text-size-adjust |i| auto | auto | none | <pct0>
text-spacing-trim |i| normal | normal | space-all | space-first | trim-start | trim-both | trim-all | auto
text-underline-offset |i| auto | auto | <lp>
text-underline-position |i| auto | auto | from-font | [ [ under | from-font ] || [ left | right ] ]
text-wrap-style |i| auto | auto | balance | pretty | stable | avoid-orphans
timeline-scope || none | none | all | <dashed>#
timeline-trigger-activation-range-end || normal | [ {SPAN} ]#
timeline-trigger-activation-range-start || normal | [ {SPAN} ]#
timeline-trigger-active-range-end || auto | [ auto | {SPAN} ]#
timeline-trigger-active-range-start || auto | [ auto | {SPAN} ]#
timeline-trigger-name || none | {CHAIN}
timeline-trigger-source || auto | [ auto | none | <dashed> | scroll( <any>* ) | view( <any>* ) ]#
touch-action || auto | auto | none | manipulation | [ [ pan-x | pan-left | pan-right ] || [ pan-y | pan-up | pan-down ] || pinch-zoom ]
transform-box || view-box | content-box | border-box | fill-box | stroke-box | view-box
transform-style || flat | flat | preserve-3d
transition-behavior || normal | [ normal | allow-discrete ]#
transition-delay || 0s | <time>#
transition-duration || 0s | <time0>#
transition-property || all | none | [ all | <ident> ]#
transition-timing-function || ease | [ {EASE} ]#
trigger-scope || none | none | all | <dashed>#
user-select |i| auto | auto | text | none | all
vector-effect || none | none | non-scaling-stroke
view-timeline-axis || block | [ block | inline | x | y ]#
view-timeline-inset || auto | [ [ auto | <lp> ]{{1,2}} ]#
view-timeline-name || none | [ none | <dashed> ]#
view-transition-class || none | none | <ident>+
view-transition-group || normal | normal | nearest | contain | <ident>
view-transition-name || none | none | auto | match-element | <ident>
view-transition-scope || none | none | all
widows |i| 2 | <int1>
x || 0px | <lpn>
y || 0px | <lpn>
-webkit-box-align || stretch | stretch | start | center | end | baseline
-webkit-box-decoration-break || slice | slice | clone
-webkit-box-direction |i| normal | normal | reverse
-webkit-box-flex || 0 | <num>
-webkit-box-ordinal-group || 1 | <int1>
-webkit-box-orient || horizontal | horizontal | vertical | inline-axis | block-axis
-webkit-box-pack || start | start | center | end | justify
-webkit-box-reflect || none | none | [ above | below | right | left ] <lp>? <any>*
-webkit-font-smoothing |i| auto | auto | none | antialiased | subpixel-antialiased
-webkit-line-break |i| auto | auto | loose | normal | strict | after-white-space
-webkit-mask-box-image-outset || 0 | [ <len0> | <num0> ]{{1,4}}
-webkit-mask-box-image-repeat || stretch | [ stretch | repeat | round | space ]{{1,2}}
-webkit-mask-box-image-slice || 0 fill | [ <num0> | <pct0> ]{{1,4}} && fill?
-webkit-mask-box-image-source || none | none | <image>
-webkit-mask-box-image-width || auto | [ <lp0> | <num0> | auto ]{{1,4}}
-webkit-rtl-ordering |i| logical | logical | visual
-webkit-ruby-position |i| before | before | after
-webkit-tap-highlight-color |i| rgba(0, 0, 0, 0.18) | <color>
-webkit-text-combine |i| none | none | horizontal
-webkit-text-orientation |i| vertical-right | sideways | sideways-right | vertical-right | upright | mixed
-webkit-text-security |i| none | none | disc | circle | square
-webkit-text-stroke-color |i| rgb(0, 0, 0) | <color>
-webkit-text-stroke-width |i| 0px | {BW}
-webkit-user-drag || auto | auto | none | element
-webkit-user-modify |i| read-only | read-only | read-write | read-write-plaintext-only
-webkit-text-decorations-in-effect |i| none | none | underline || overline || line-through
-webkit-writing-mode |i| horizontal-tb | horizontal-tb | vertical-rl | vertical-lr
"""

# Logical longhand -> (kind, axis/side). Kinds: side families map start/end to a physical side.
PHYS = {
    "margin": ["margin-top", "margin-right", "margin-bottom", "margin-left"],
    "padding": ["padding-top", "padding-right", "padding-bottom", "padding-left"],
    "inset": ["top", "right", "bottom", "left"],
    "border-width": ["border-top-width", "border-right-width", "border-bottom-width", "border-left-width"],
    "border-style": ["border-top-style", "border-right-style", "border-bottom-style", "border-left-style"],
    "border-color": ["border-top-color", "border-right-color", "border-bottom-color", "border-left-color"],
    "scroll-margin": ["scroll-margin-top", "scroll-margin-right", "scroll-margin-bottom", "scroll-margin-left"],
    "scroll-padding": ["scroll-padding-top", "scroll-padding-right", "scroll-padding-bottom", "scroll-padding-left"],
    "radius": ["border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius"],
    "corner": ["corner-top-left-shape", "corner-top-right-shape", "corner-bottom-right-shape", "corner-bottom-left-shape"],
    "size": ["width", "height"],
    "min-size": ["min-width", "min-height"],
    "max-size": ["max-width", "max-height"],
    "intrinsic": ["contain-intrinsic-width", "contain-intrinsic-height"],
    "overflow": ["overflow-x", "overflow-y"],
    "overscroll": ["overscroll-behavior-x", "overscroll-behavior-y"],
}
LOGICAL = []  # (name, family, slot): slot for sides 0 block-start 1 inline-end 2 block-end 3 inline-start;
#               corners 0 start-start 1 start-end 2 end-end 3 end-start; axes 0 inline 1 block
SIDES = [("block-start", 0), ("inline-end", 1), ("block-end", 2), ("inline-start", 3)]
for fam, pre, suf in [("margin", "margin-", ""), ("padding", "padding-", ""), ("inset", "inset-", ""),
                      ("border-width", "border-", "-width"), ("border-style", "border-", "-style"),
                      ("border-color", "border-", "-color"), ("scroll-margin", "scroll-margin-", ""),
                      ("scroll-padding", "scroll-padding-", "")]:
    for s, i in SIDES:
        LOGICAL.append((pre + s + suf, fam, i))
for s, i in [("start-start", 0), ("start-end", 1), ("end-end", 2), ("end-start", 3)]:
    LOGICAL.append((f"border-{s}-radius", "radius", i))
    LOGICAL.append((f"corner-{s}-shape", "corner", i))
for a, i in [("inline", 0), ("block", 1)]:
    LOGICAL += [(f"{a}-size", "size", i), (f"min-{a}-size", "min-size", i), (f"max-{a}-size", "max-size", i),
                (f"contain-intrinsic-{a}-size", "intrinsic", i), (f"overflow-{a}", "overflow", i),
                (f"overscroll-behavior-{a}", "overscroll", i)]

def side4(a, b=""): return [f"{a}{s}{b}" for s in ("-top", "-right", "-bottom", "-left")]
def wsc(p): return [p + "-width", p + "-style", p + "-color"]
CORNERS = PHYS["radius"]
CS = PHYS["corner"]
def sh4(*n): return ("Box4", list(n))
# name -> (kind, longhands). Kinds the parser knows: Box4 (1 to 4 values), Pair (1 or 2 values),
# Any (each longhand at most once, in any order), Both (one value for all), and one per special case.
SHORT = {
    "margin": sh4(*side4("margin")), "padding": sh4(*side4("padding")), "inset": sh4("top", "right", "bottom", "left"),
    "border-width": sh4(*PHYS["border-width"]), "border-style": sh4(*PHYS["border-style"]), "border-color": sh4(*PHYS["border-color"]),
    "scroll-margin": sh4(*side4("scroll-margin")), "scroll-padding": sh4(*side4("scroll-padding")),
    "corner-shape": sh4(*CS),
    "border-radius": ("Radius", CORNERS),
    "border-top": ("Any", wsc("border-top")), "border-right": ("Any", wsc("border-right")),
    "border-bottom": ("Any", wsc("border-bottom")), "border-left": ("Any", wsc("border-left")),
    "border-block-start": ("Any", wsc("border-block-start")), "border-block-end": ("Any", wsc("border-block-end")),
    "border-inline-start": ("Any", wsc("border-inline-start")), "border-inline-end": ("Any", wsc("border-inline-end")),
    "outline": ("Any", ["outline-color", "outline-style", "outline-width"]),
    "column-rule": ("Any", wsc("column-rule")), "row-rule": ("Any", wsc("row-rule")),
    "-webkit-text-stroke": ("Any", ["-webkit-text-stroke-width", "-webkit-text-stroke-color"]),
    "flex-flow": ("Any", ["flex-direction", "flex-wrap"]),
    "text-emphasis": ("Any", ["text-emphasis-style", "text-emphasis-color"]),
    "text-decoration": ("Any", ["text-decoration-line", "text-decoration-thickness", "text-decoration-style", "text-decoration-color"]),
    "border": ("Border", [f"border-{s}-{k}" for s in ("top", "right", "bottom", "left") for k in ("width", "style", "color")]
               + ["border-image-source", "border-image-slice", "border-image-width", "border-image-outset", "border-image-repeat"]),
    "border-block": ("BorderPair", wsc("border-block-start") + wsc("border-block-end")),
    "border-inline": ("BorderPair", wsc("border-inline-start") + wsc("border-inline-end")),
    "rule": ("BorderPair", wsc("column-rule") + wsc("row-rule")),
    "border-image": ("BorderImage", ["border-image-source", "border-image-slice", "border-image-width", "border-image-outset", "border-image-repeat"]),
    "-webkit-border-image": ("BorderImage", ["border-image-source", "border-image-slice", "border-image-width", "border-image-outset", "border-image-repeat"]),
    "-webkit-mask-box-image": ("BorderImage", ["-webkit-mask-box-image-source", "-webkit-mask-box-image-slice", "-webkit-mask-box-image-width", "-webkit-mask-box-image-outset", "-webkit-mask-box-image-repeat"]),
    "background": ("Background", ["background-image", "background-position-x", "background-position-y", "background-size", "background-repeat", "background-attachment", "background-origin", "background-clip", "background-color"]),
    "background-position": ("Position", ["background-position-x", "background-position-y"]),
    "mask": ("Mask", ["mask-image", "-webkit-mask-position-x", "-webkit-mask-position-y", "mask-size", "mask-repeat", "mask-origin", "mask-clip", "mask-composite", "mask-mode"]),
    "mask-position": ("Position", ["-webkit-mask-position-x", "-webkit-mask-position-y"]),
    "font": ("Font", ["font-style", "font-variant-caps", "font-weight", "font-stretch", "font-size", "line-height", "font-family",
                      "font-variant-ligatures", "font-variant-numeric", "font-variant-east-asian", "font-variant-alternates",
                      "font-variant-position", "font-variant-emoji", "font-optical-sizing", "font-size-adjust", "font-kerning",
                      "font-feature-settings", "font-variation-settings", "font-language-override"]),
    "font-variant": ("FontVariant", ["font-variant-ligatures", "font-variant-caps", "font-variant-alternates", "font-variant-numeric", "font-variant-east-asian", "font-variant-position", "font-variant-emoji"]),
    "font-synthesis": ("FontSynthesis", ["font-synthesis-weight", "font-synthesis-style", "font-synthesis-small-caps"]),
    "flex": ("Flex", ["flex-grow", "flex-shrink", "flex-basis"]),
    "gap": ("Pair", ["row-gap", "column-gap"]),
    "place-content": ("Pair", ["align-content", "justify-content"]), "place-items": ("Pair", ["align-items", "justify-items"]),
    "place-self": ("Pair", ["align-self", "justify-self"]),
    "overflow": ("Pair", ["overflow-x", "overflow-y"]), "overscroll-behavior": ("Pair", ["overscroll-behavior-x", "overscroll-behavior-y"]),
    "contain-intrinsic-size": ("Pair", ["contain-intrinsic-width", "contain-intrinsic-height"]),
    "border-spacing": ("Pair", ["-webkit-border-horizontal-spacing", "-webkit-border-vertical-spacing"]),
    "interest-delay": ("Pair", ["interest-delay-start", "interest-delay-end"]),
    "grid-row": ("GridLines", ["grid-row-start", "grid-row-end"]), "grid-column": ("GridLines", ["grid-column-start", "grid-column-end"]),
    "grid-area": ("GridLines", ["grid-row-start", "grid-column-start", "grid-row-end", "grid-column-end"]),
    "grid-template": ("GridTemplate", ["grid-template-rows", "grid-template-columns", "grid-template-areas"]),
    "grid": ("Grid", ["grid-template-rows", "grid-template-columns", "grid-template-areas", "grid-auto-flow", "grid-auto-rows", "grid-auto-columns"]),
    "columns": ("Columns", ["column-width", "column-count", "column-height", "column-wrap"]),
    "list-style": ("ListStyle", ["list-style-position", "list-style-image", "list-style-type"]),
    "animation": ("Animation", ["animation-duration", "animation-timing-function", "animation-delay", "animation-iteration-count", "animation-direction", "animation-fill-mode", "animation-play-state", "animation-name", "animation-timeline", "animation-range-start", "animation-range-end"]),
    "animation-range": ("Range", ["animation-range-start", "animation-range-end"]),
    "timeline-trigger-activation-range": ("Range", ["timeline-trigger-activation-range-start", "timeline-trigger-activation-range-end"]),
    "timeline-trigger-active-range": ("Range", ["timeline-trigger-active-range-start", "timeline-trigger-active-range-end"]),
    "transition": ("Transition", ["transition-property", "transition-duration", "transition-timing-function", "transition-delay", "transition-behavior"]),
    "all": ("All", []),
    "white-space": ("WhiteSpace", ["white-space-collapse", "text-wrap-mode"]),
    "text-wrap": ("Any", ["text-wrap-mode", "text-wrap-style"]),
    "text-box": ("TextBox", ["text-box-trim", "text-box-edge"]),
    "container": ("SlashPair", ["container-name", "container-type"]),
    "marker": ("Both", ["marker-start", "marker-mid", "marker-end"]),
    "offset": ("Offset", ["offset-position", "offset-path", "offset-distance", "offset-rotate", "offset-anchor"]),
    "position-try": ("Any", ["position-try-order", "position-try-fallbacks"]),
    "scroll-timeline": ("Layers", ["scroll-timeline-name", "scroll-timeline-axis"]),
    "view-timeline": ("Layers", ["view-timeline-name", "view-timeline-axis", "view-timeline-inset"]),
    "rule-break": ("Pair", ["row-rule-break", "column-rule-break"]),
}
for a in ("block", "inline"):
    for p in ("margin", "padding", "inset", "scroll-margin", "scroll-padding"):
        SHORT[f"{p}-{a}"] = ("Pair", [f"{p}-{a}-start", f"{p}-{a}-end"])
    for k in ("width", "style", "color"):
        SHORT[f"border-{a}-{k}"] = ("Pair", [f"border-{a}-start-{k}", f"border-{a}-end-{k}"])
for k in ("width", "style", "color"):
    SHORT[f"rule-{k}"] = ("Both", [f"column-rule-{k}", f"row-rule-{k}"])
SHORT["rule-visibility-items"] = ("Both", ["column-rule-visibility-items", "row-rule-visibility-items"])
def ins(ax, *parts): return [f"{ax}-rule-inset-{p}" for p in parts]
for ax in ("column", "row"):
    SHORT[f"{ax}-rule-inset"] = ("SlashPairs", ins(ax, "cap-start", "cap-end", "junction-start", "junction-end"))
    SHORT[f"{ax}-rule-inset-cap"] = ("Pair", ins(ax, "cap-start", "cap-end"))
    SHORT[f"{ax}-rule-inset-junction"] = ("Pair", ins(ax, "junction-start", "junction-end"))
    SHORT[f"{ax}-rule-inset-start"] = ("Both", ins(ax, "cap-start", "junction-start"))
    SHORT[f"{ax}-rule-inset-end"] = ("Both", ins(ax, "cap-end", "junction-end"))
for s, i, j in [("top", 0, 1), ("right", 1, 2), ("bottom", 3, 2), ("left", 0, 3)]:
    SHORT[f"corner-{s}-shape"] = ("Pair", [CS[i], CS[j]])
SHORT["corner-block-start-shape"] = ("Pair", ["corner-start-start-shape", "corner-start-end-shape"])
SHORT["corner-block-end-shape"] = ("Pair", ["corner-end-start-shape", "corner-end-end-shape"])
SHORT["corner-inline-start-shape"] = ("Pair", ["corner-start-start-shape", "corner-end-start-shape"])
SHORT["corner-inline-end-shape"] = ("Pair", ["corner-start-end-shape", "corner-end-end-shape"])

ALIAS = {"word-wrap": "overflow-wrap", "grid-gap": "gap", "grid-row-gap": "row-gap", "grid-column-gap": "column-gap",
         "page-break-after": "break-after", "page-break-before": "break-before", "page-break-inside": "break-inside",
         "-webkit-box-shadow": "box-shadow", "-webkit-logical-width": "inline-size", "-webkit-logical-height": "block-size",
         "-webkit-min-logical-width": "min-inline-size", "-webkit-min-logical-height": "min-block-size",
         "-webkit-max-logical-width": "max-inline-size", "-webkit-max-logical-height": "max-block-size",
         "-webkit-column-break-after": "break-after", "-webkit-column-break-before": "break-before", "-webkit-column-break-inside": "break-inside",
         "-webkit-app-region": "app-region", "font-width": "font-stretch", "-epub-text-transform": "text-transform",
         "-epub-word-break": "word-break", "-epub-writing-mode": "writing-mode", "-epub-caption-side": "caption-side"}
for a, b in [("before", "block-start"), ("after", "block-end"), ("start", "inline-start"), ("end", "inline-end")]:
    ALIAS[f"-webkit-margin-{a}"] = f"margin-{b}"
    ALIAS[f"-webkit-padding-{a}"] = f"padding-{b}"
    ALIAS[f"-webkit-border-{a}"] = f"border-{b}"
    for k in ("width", "style", "color"):
        ALIAS[f"-webkit-border-{a}-{k}"] = f"border-{b}-{k}"
for n in """align-content align-items align-self animation animation-delay animation-direction animation-duration
animation-fill-mode animation-iteration-count animation-name animation-play-state animation-timing-function appearance
backface-visibility background-clip background-origin background-size border-bottom-left-radius
border-bottom-right-radius border-radius border-top-left-radius border-top-right-radius box-sizing clip-path
column-count column-gap column-rule column-rule-color column-rule-style column-rule-width column-span column-width
columns filter flex flex-basis flex-direction flex-flow flex-grow flex-shrink flex-wrap font-feature-settings
hyphenate-character justify-content mask mask-clip mask-composite mask-image mask-origin mask-position mask-repeat
mask-size opacity order perspective perspective-origin print-color-adjust shape-image-threshold shape-margin
shape-outside text-emphasis text-emphasis-color text-emphasis-position text-emphasis-style text-size-adjust
transform transform-origin transform-style transition transition-delay transition-duration transition-property
transition-timing-function user-select""".split():
    ALIAS["-webkit-" + n] = n
