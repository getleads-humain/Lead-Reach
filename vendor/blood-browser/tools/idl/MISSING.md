# Missing web APIs

Written by `tools/idl/gen.py`: members of `tools/idl/*.idl` with no Blood function yet. Pages don't see them (a missing setter stays absent). How to add one: [docs/bindings.md](../../docs/bindings.md).

## cssom

- **CSSCounterStyleRule**: name (setter), system, symbols, additiveSymbols, negative, prefix, suffix, range, pad, speakAs, fallback
- **CSSPageRule**: selectorText (setter), style
- **CSSPageDescriptors**: margin, marginTop, marginRight, marginBottom, marginLeft, margin-top, margin-right, margin-bottom, margin-left, size, pageOrientation, page-orientation, marks, bleed
- **ContentVisibilityAutoStateChangeEvent**: constructor(), skipped
- **FontFace**: features, variations, palettes
- **FontFacePalette**: length, usableWithLightBackground, usableWithDarkBackground, indexed properties
- **FontFacePalettes**: length, indexed properties
- **FontFaceVariationAxis**: name, axisTag, minimumValue, maximumValue, defaultValue
- **FontFaceVariations**: iteration (FontFaceVariations_pair_at)
- **Highlight**: constructor(), priority, type, iteration (Highlight_pair_at)
- **HighlightRegistry**: highlightsFromPoint(), iteration (HighlightRegistry_pair_at)
- **CSS**: highlights

## dom

- **Text**: getBoxQuads(), convertQuadFromNode(), convertRectFromNode(), convertPointFromNode()
- **Document**: xmlVersion (setter), xmlStandalone (setter), getBoxQuads(), convertQuadFromNode(), convertRectFromNode(), convertPointFromNode(), ariaNotify(), named properties
- **HTMLDocument**: named properties
- **XMLDocument**: named properties
- **Element**: getBoxQuads(), convertQuadFromNode(), convertRectFromNode(), convertPointFromNode(), ariaNotify()

## fetch

- **ServiceWorkerRegistration**: cookies
- **FetchLaterResult**: activated

## html

- **ClipboardChangeEvent**: constructor(), types, changeId
- **HTMLElement**: scrollParent
- **Notification**: navigate
- **Window**: fetchLater(), setTimeout(), clearTimeout(), setInterval(), clearInterval()
- **MimeType**: type, description, suffixes, enabledPlugin
- **VisibilityStateEntry**: name, entryType, startTime, duration
- **Plugin**: name, description, filename, length, item(), namedItem(), indexed properties, named properties
- **ViewTransition**: transitionRoot, waitUntil()

## performance

- **LayoutShiftAttribution**: node, previousRect, currentRect
- **LargestContentfulPaint**: toJSON(), presentationTime
- **LayoutShift**: value, hadRecentInput, lastInputTime, sources, toJSON()
- **PerformanceEventTiming**: targetSelector, toJSON()
- **PerformanceLongTaskTiming**: startTime, duration, name, entryType, toJSON()
- **PerformancePaintTiming**: toJSON(), presentationTime, renderTime
- **PerformanceResourceTiming**: workerRouterEvaluationStart, workerCacheLookupStart, workerMatchedSourceType, workerFinalSourceType, renderBlockingStatus, contentType, contentEncoding
- **PerformanceNavigationTiming**: criticalCHRestart, confidence
- **TaskAttributionTiming**: startTime, duration, name, entryType, toJSON()
- **PerformanceTimingConfidence**: randomizedTriggerRate, value, toJSON()
- **WorkletPerformance**: now()

## storage

- **CookieStoreManager**: subscribe(), getSubscriptions(), unsubscribe()

## svg

- **SVGAElement**: referrerPolicy
- **SVGImageElement**: crossOrigin, referrerPolicy
- **SVGSVGElement**: getIntersectionList(), getEnclosureList(), checkIntersection(), checkEnclosure()
- **SVGTextContentElement**: selectSubString()
- **SVGScriptElement**: crossOrigin, referrerPolicy
- **SVGStyleElement**: disabled

## workers

- **WorkerGlobalScope**: setTimeout(), clearTimeout(), setInterval(), clearInterval()
